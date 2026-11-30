import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, expect, test } from 'vitest'
import { buildSite } from './built-site.ts'

let site: string

beforeAll(async () => {
  site = await buildSite()
}, 60_000)

/** Every file of the built site, as its path from the top of the site with forward slashes. */
async function siteFiles(): Promise<string[]> {
  const entries = await readdir(site, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(site, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
}

/**
 * The addresses the service worker downloads when it is installed, relative to
 * the site, as the build wrote them into `sw.js`.
 */
async function precacheList(): Promise<string[]> {
  const worker = await readFile(path.join(site, 'sw.js'), 'utf8')
  return [...worker.matchAll(/"url":"([^"]+)"/g)].map(([, url = '']) => url)
}

test('the service worker downloads the whole built site: page, code, content bundle, recordings, PDF.js and icons', async () => {
  const files = await siteFiles()
  const precached = await precacheList()

  // The worker itself is the one file it does not keep.
  const expected = files.filter((file) => file !== 'sw.js')
  expect(precached.toSorted()).toEqual(expected.toSorted())

  // So that a gap in the build could not make the test above pass on its own.
  expect(precached).toEqual(
    expect.arrayContaining([
      'index.html',
      'manifest.webmanifest',
      'content/index.json',
      'content/search/en.json',
      'content/mock-exams.json',
    ]),
  )
  expect(precached.filter((url) => /^content\/audio\/[0-9a-f]+\.mp3$/.test(url)).length).toBeGreaterThan(100)
  expect(precached.filter((url) => url.startsWith('content/nodes/')).length).toBeGreaterThan(5)
  expect(precached.filter((url) => url.startsWith('pdfjs/cmaps/')).length).toBeGreaterThan(10)
  expect(precached.filter((url) => url.startsWith('pdfjs/standard_fonts/')).length).toBeGreaterThan(5)
  expect(precached.some((url) => url.startsWith('pdfjs/wasm/'))).toBe(true)
  expect(precached.some((url) => /^assets\/pdf\.worker.*\.mjs$/.test(url))).toBe(true)
})

test('nothing from a private folder is in the list the service worker downloads', async () => {
  const precached = await precacheList()

  expect(precached.filter((url) => url.split('/').includes('private'))).toEqual([])
})
