/**
 * Draws the app's PNG icons from its one SVG source, public/icons/icon.svg.
 * Run it after changing the SVG, and commit the PNGs it writes:
 *
 *   pnpm icons
 *
 * It renders the SVG in the Chromium that the browser tests use, so it needs
 * no other tool. The site's build does not run it; GitHub Pages publishes the
 * committed PNGs.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const ICONS = fileURLToPath(new URL('../../public/icons/', import.meta.url))

/**
 * Every PNG the site names. A "rounded" one has transparent corners, for
 * where the icon is shown as it is (laptop Chrome, a tab). The others fill
 * their square: a maskable icon is cut to a circle or another shape by the
 * phone, and iOS rounds its icons itself and shows transparency as black.
 */
const PNGS = [
  { file: 'icon-192.png', size: 192, rounded: true },
  { file: 'icon-512.png', size: 512, rounded: true },
  { file: 'icon-maskable-512.png', size: 512, rounded: false },
  { file: 'apple-touch-icon.png', size: 180, rounded: false },
]

/** The corner radius of a rounded icon, as a share of its side. */
const CORNER = 0.1875

const svg = await readFile(path.join(ICONS, 'icon.svg'))
const source = `data:image/svg+xml;base64,${svg.toString('base64')}`

const browser = await chromium.launch()
try {
  for (const { file, size, rounded } of PNGS) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
    const radius = rounded ? `${Math.round(size * CORNER)}px` : '0'
    await page.setContent(
      `<body style="margin:0"><img src="${source}" style="display:block;width:${size}px;height:${size}px;border-radius:${radius}"></body>`,
    )
    await page.locator('img').evaluate((image: HTMLImageElement) => image.decode())
    await page.screenshot({ path: path.join(ICONS, file), omitBackground: true })
    await page.close()
    console.log(`public/icons/${file} (${size}×${size})`)
  }
} finally {
  await browser.close()
}
