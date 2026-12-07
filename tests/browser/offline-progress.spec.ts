import { readFile } from 'node:fs/promises'
import type { Locator, Page } from '@playwright/test'
import { keptForOffline, type OwnSite, serveOwnSite } from './service-worker.ts'
import { test as base, expect } from './test.ts'

/**
 * The line at the bottom of every page while the service worker downloads
 * the site: "Saving for offline use: 42%", with the app's mark. Each test
 * serves its own copy of the site and holds some of its files back, so that
 * the download stands still in the middle, where the journey can look at it.
 */
const test = base.extend<{ site: OwnSite }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the fixtures a fixture needs from this pattern.
  site: async ({}, use) => {
    const site = await serveOwnSite()
    await use(site)
    await site.stop()
  },
  baseURL: async ({ site }, use) => use(site.url),
})

test.use({ serviceWorkers: 'allow' })

/** The recordings: most files of the site, and no page needs one before the learner presses play. */
const RECORDINGS = 'content/audio/'

const savingLine = (page: Page) => page.locator('.update-line').filter({ hasText: 'Saving for offline use' })
const readyLine = (page: Page) => page.locator('.update-line').filter({ hasText: 'Ready for offline use' })
const updateLine = (page: Page) => page.getByRole('status').filter({ hasText: 'A new version is ready' })
const mark = (line: Locator) => line.locator('img')

/** How many files the service worker's list has, as the build wrote it into `sw.js`. */
async function filesOfTheSite(): Promise<number> {
  const worker = await readFile('.browser-test/site/sw.js', 'utf8')
  return [...worker.matchAll(/"url":"([^"]+)"/g)].length
}

/** How many files the browser keeps for the site by now. */
function filesKept(page: Page): Promise<number> {
  return page.evaluate(async () => {
    let kept = 0
    for (const name of await caches.keys()) kept += (await (await caches.open(name)).keys()).length
    return kept
  })
}

/** The share of the site that the browser keeps by now, in whole percent, counted in the browser's own cache. */
async function percentKept(page: Page): Promise<number> {
  return Math.floor(((await filesKept(page)) * 100) / (await filesOfTheSite()))
}

test('on a first open the line shows how much is saved, with the app’s mark; the app is usable meanwhile, a page opened in the middle shows the same, and at the end it says once that the app is ready', async ({
  page,
  context,
  site,
}) => {
  await site.hold(RECORDINGS)
  await page.goto('./')

  // The download stands still at the recordings: the line says what the browser keeps by then.
  await expect(savingLine(page)).toBeVisible()
  let said = ''
  await expect(async () => {
    const percent = await percentKept(page)
    expect(percent).toBeGreaterThan(0)
    expect(percent).toBeLessThan(100)
    said = `Saving for offline use: ${percent}%`
    await expect(savingLine(page)).toHaveText(said, { timeout: 1000 })
  }).toPass({ timeout: 15_000 })

  // The app's own icon, drawn, small, and not read out: the words say it.
  await expect(mark(savingLine(page))).toHaveAttribute('src', /icons\/icon\.svg$/)
  await expect(mark(savingLine(page))).toHaveAttribute('alt', '')
  expect(await mark(savingLine(page)).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  const markBox = await mark(savingLine(page)).boundingBox()
  expect(markBox?.width).toBeLessThanOrEqual(24)
  // A screen reader hears the start, and not every percent: the percentage stands outside what it announces.
  await expect(savingLine(page).getByRole('status')).toHaveText('Saving for offline use')
  // Quiet: no button, and nothing moves.
  await expect(savingLine(page).getByRole('button')).toHaveCount(0)
  await expect(updateLine(page)).toHaveCount(0)

  // The app is usable meanwhile, and the line is on every page.
  await page
    .getByRole('main')
    .getByRole('link', { name: /Fixture verbs/ })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Examples' })).toBeVisible()
  await expect(savingLine(page)).toHaveText(said)

  // A page opened in the middle of the download shows the state as it is, with no file kept since.
  const second = await context.newPage()
  await second.goto('./#/search')
  await expect(savingLine(second)).toHaveText(said)

  await site.release()

  await expect(readyLine(page)).toHaveText('Ready for offline use')
  await expect(readyLine(page).getByRole('status')).toHaveText('Ready for offline use')
  await expect(mark(readyLine(page))).toBeVisible()
  await expect(savingLine(page)).toHaveCount(0)
  // Every page that is open at the end says it.
  await expect(readyLine(second)).toBeVisible()
  await keptForOffline(page)
  expect(await filesKept(page)).toBe(await filesOfTheSite())

  // It is gone at the next page, and is not said again when the app opens the next time.
  await page.getByRole('link', { name: 'Search' }).click()
  await expect(page.getByRole('searchbox', { name: 'Search all topics' })).toBeVisible()
  await expect(readyLine(page)).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('searchbox', { name: 'Search all topics' })).toBeVisible()
  await expect(page.locator('.update-line')).toHaveCount(0)
})

test.describe('in Persian', () => {
  test.use({ firstLanguage: 'fa' })

  test('the line reads right to left, with the mark at its start and the percentage in Persian digits', async ({
    page,
    site,
  }) => {
    await site.hold(RECORDINGS)
    await page.goto('./')

    const line = page.locator('.update-line')
    await expect(line).toHaveText(/^برنامه برای استفادهٔ بدون اینترنت ذخیره می‌شود: [۰-۹]+٪$/)
    await expect(line).toHaveCSS('direction', 'rtl')
    const markBox = await mark(line).boundingBox()
    const wordsBox = await line.getByRole('status').boundingBox()
    if (!markBox || !wordsBox) throw new Error('the line is not on the page')
    // The mark stands before the words, which is to their right.
    expect(markBox.x).toBeGreaterThanOrEqual(wordsBox.x + wordsBox.width)

    await site.release()

    await expect(line).toHaveText('برنامه حالا بدون اینترنت هم کار می‌کند')
  })
})

test('a new version shows the line while it is downloaded, from where the download stands, and then “A new version is ready” takes its place', async ({
  page,
  site,
}) => {
  await page.goto('./')
  await expect(readyLine(page)).toBeVisible()
  await keptForOffline(page)
  await page.reload()
  await expect(page.locator('.update-line')).toHaveCount(0)

  await site.publish('content/index.json', (text) =>
    text.replace('"en":["Fixture verbs"]', '"en":["Fixture verbs, revised"]'),
  )
  await site.hold('content/index.json')
  // Opening the app again makes the browser look for a new version.
  await page.reload()

  // One file of the list changed: every other file is kept already, and counts.
  await expect(savingLine(page)).toHaveText('Saving for offline use: 99%')
  await expect(updateLine(page)).toHaveCount(0)

  await site.release()

  await expect(updateLine(page)).toBeVisible()
  await expect(page.locator('.update-line')).toHaveCount(1)
  await expect(savingLine(page)).toHaveCount(0)
  // That the app works offline was said after the first download, and is not said for a version.
  await expect(readyLine(page)).toHaveCount(0)
})

test('when the connection is lost the line goes away, and it comes back, where it stood, when the download goes on', async ({
  page,
  site,
}) => {
  await site.hold(RECORDINGS)
  await page.goto('./')
  await expect(savingLine(page)).toBeVisible()
  let before = 0
  await expect(async () => {
    before = await percentKept(page)
    expect(before).toBeGreaterThan(0)
    await expect(savingLine(page)).toHaveText(`Saving for offline use: ${before}%`, { timeout: 1000 })
  }).toPass({ timeout: 15_000 })

  await site.cut()

  await expect(page.locator('.update-line')).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('link', { name: /Fixture verbs/ })).toBeVisible()

  // The next open of the app goes on with the download.
  await site.hold(RECORDINGS)
  await page.reload()

  await expect(savingLine(page)).toBeVisible()
  await expect(async () => {
    const percent = await percentKept(page)
    expect(percent).toBeGreaterThanOrEqual(before)
    await expect(savingLine(page)).toHaveText(`Saving for offline use: ${percent}%`, { timeout: 1000 })
  }).toPass({ timeout: 15_000 })

  await site.release()

  await expect(readyLine(page)).toBeVisible()
})
