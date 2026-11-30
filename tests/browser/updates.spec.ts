import type { Page } from '@playwright/test'
import { keptForOffline, type OwnSite, serveOwnSite } from './service-worker.ts'
import { takeTest } from './taking-a-test.ts'
import { test as base, expect } from './test.ts'

/**
 * A new version of the site: the service worker downloads it, the page says
 * so in one line at the bottom, and only Reload switches to it. Each test
 * serves its own copy of the site, so that it can publish a change to it.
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

const STORAGE_KEY = 'deutsch-tree:progress'

const tree = (page: Page) => page.getByRole('main')
const updateLine = (page: Page) => page.getByRole('status').filter({ hasText: 'A new version is ready' })

test('a new version shows the update line; Reload switches to it, and progress is unchanged', async ({
  page,
  site,
}) => {
  await page.goto('./#/node/grammar-001/test')
  await keptForOffline(page)
  await takeTest(page, () => 'right')
  await page.getByRole('link', { name: 'All topics' }).click()
  await expect(tree(page)).toContainText('Fixture verbs')
  const progress = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)
  expect(progress).toContain('grammar-001')
  await expect(updateLine(page)).toHaveCount(0)

  await site.publish('content/index.json', (text) =>
    text.replace('"en":["Fixture verbs"]', '"en":["Fixture verbs, revised"]'),
  )
  // Opening the app again makes the browser look for a new version.
  await page.reload()

  await expect(updateLine(page)).toBeVisible()
  // Nothing switches on its own: the page still shows the version it opened with.
  await expect(tree(page)).toContainText('Fixture verbs')
  await expect(tree(page)).not.toContainText('Fixture verbs, revised')

  await updateLine(page).getByRole('button', { name: 'Reload' }).click()

  await expect(tree(page)).toContainText('Fixture verbs, revised')
  await expect(updateLine(page)).toHaveCount(0)
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(progress)
})

test('the first download of the site is no new version: no update line', async ({ page }) => {
  await page.goto('./')
  await keptForOffline(page)
  await page.reload()
  await keptForOffline(page)

  await expect(tree(page)).toContainText('Fixture verbs')
  await expect(updateLine(page)).toHaveCount(0)
})
