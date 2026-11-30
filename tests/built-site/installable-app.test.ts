import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, expect, test } from 'vitest'
import { buildSite } from './built-site.ts'

const repository = fileURLToPath(new URL('../..', import.meta.url))

let site: string

beforeAll(async () => {
  site = await buildSite()
}, 60_000)

const readManifest = async () => JSON.parse(await readFile(path.join(site, 'manifest.webmanifest'), 'utf8'))

test('the manifest names the app Deutsch Tree and opens it standalone from where the site lies', async () => {
  const manifest = await readManifest()

  expect(manifest).toMatchObject({
    name: 'Deutsch Tree',
    short_name: 'Deutsch Tree',
    display: 'standalone',
    // Relative, so the app installs from the site under /deutsch-tree/ on GitHub Pages.
    start_url: './',
    scope: './',
    // The page background of docs/design-direction.md.
    background_color: '#ece6dd',
    theme_color: '#ece6dd',
  })
})

test("the manifest's colours are the page background of the design tokens", async () => {
  const manifest = await readManifest()
  const styles = await readFile(path.join(repository, 'src/app/styles.css'), 'utf8')
  const pageBackground = styles.match(/--bg:\s*(#[0-9a-f]+);/i)?.[1]

  expect(pageBackground).toBeDefined()
  expect(manifest.background_color).toBe(pageBackground)
  expect(manifest.theme_color).toBe(pageBackground)
})

/** The width and height of a PNG, from its header. */
async function pngSize(file: string): Promise<{ width: number; height: number }> {
  const bytes = await readFile(file)
  expect(bytes.subarray(1, 4).toString('latin1'), `${file} is a PNG`).toBe('PNG')
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

test('the manifest names icons at 192 and 512, and a maskable one at 512', async () => {
  const manifest = await readManifest()
  const icons: { src: string; sizes: string; type: string; purpose?: string }[] = manifest.icons

  const kinds = icons.map((icon) => `${icon.sizes} ${icon.purpose ?? 'any'}`)
  expect(kinds).toEqual(expect.arrayContaining(['192x192 any', '512x512 any', '512x512 maskable']))
  for (const icon of icons) expect(icon.type).toBe('image/png')
})

test('every icon the manifest names is in the site, at the size it gives', async () => {
  const manifest = await readManifest()

  for (const icon of manifest.icons as { src: string; sizes: string }[]) {
    // An icon's address is relative to the manifest, which lies at the top of the site.
    const file = path.join(site, decodeURIComponent(new URL(icon.src, 'https://site.test/').pathname))
    const { width, height } = await pngSize(file)
    expect(`${width}x${height}`, icon.src).toBe(icon.sizes)
  }
})

/** The attributes of every `<meta>` and `<link>` tag of the built page. */
async function pageTags(): Promise<Record<string, string>[]> {
  const html = await readFile(path.join(site, 'index.html'), 'utf8')
  return [...html.matchAll(/<(?:meta|link)\b([^>]*)>/g)].map(([, attributes = '']) =>
    Object.fromEntries([...attributes.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value])),
  )
}

/** The file of the built site that an address on the page stands for. Fails on an address from the server's root. */
function fileOnPage(href: string): string {
  const published = '/deutsch-tree/'
  const { pathname } = new URL(href, `https://site.test${published}`)
  expect(pathname, `${href} works on the site under ${published}`).toMatch(new RegExp(`^${published}`))
  return path.join(site, decodeURIComponent(pathname.slice(published.length)))
}

test('the page links the manifest', async () => {
  const link = (await pageTags()).find((tag) => tag.rel === 'manifest')

  expect(link?.href).toBeDefined()
  expect(fileOnPage(link?.href ?? '')).toBe(path.join(site, 'manifest.webmanifest'))
})

test('the page has the tags that make it a home-screen app on iOS', async () => {
  const tags = await pageTags()
  const meta = (name: string) => tags.find((tag) => tag.name === name)?.content

  expect(meta('apple-mobile-web-app-capable')).toBe('yes')
  expect(meta('mobile-web-app-capable')).toBe('yes')
  expect(meta('apple-mobile-web-app-title')).toBe('Deutsch Tree')
  // Dark text on the light page background, under the clock and battery.
  expect(meta('apple-mobile-web-app-status-bar-style')).toBe('default')
  expect(meta('theme-color')).toBe('#ece6dd')

  const touchIcon = tags.find((tag) => tag.rel === 'apple-touch-icon')
  expect(touchIcon?.href).toBeDefined()
  expect(await pngSize(fileOnPage(touchIcon?.href ?? ''))).toEqual({ width: 180, height: 180 })
})
