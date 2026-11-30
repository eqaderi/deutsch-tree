import { stat } from 'node:fs/promises'
import { listen } from './listening.ts'
import { keptForOffline } from './service-worker.ts'
import { expect, test } from './test.ts'

/**
 * The app with no connection: after a first visit, the service worker has
 * kept the whole site, so every page, recording and search works offline.
 * The other journeys block the worker (playwright.config.ts); these need it.
 */
test.use({ serviceWorkers: 'allow' })

/** The audio of "Ich wohne in Berlin.", the first example of the fixture node grammar-001 (see audio.spec.ts). */
const ICH_WOHNE_IN_BERLIN = 'audio/7610892bd4157192.mp3'

test('after a first visit, with no connection, another topic opens, its German plays and search finds topics', async ({
  page,
  context,
}) => {
  const heard = await listen(page)
  await page.goto('./')
  await expect(page.getByRole('main').getByRole('link', { name: /Fixture verbs/ })).toBeVisible()
  await keptForOffline(page)

  await context.setOffline(true)
  // The page itself comes from what the worker kept.
  await page.reload()
  await expect(page.getByRole('main').getByRole('link', { name: /Fixture verbs/ })).toBeVisible()

  await page
    .getByRole('main')
    .getByRole('link', { name: /Fixture verbs/ })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
  await page.getByRole('region', { name: 'Examples' }).getByRole('button', { name: 'Listen' }).first().click()
  await expect.poll(async () => (await heard()).played).toEqual([ICH_WOHNE_IN_BERLIN])

  await page.getByRole('link', { name: 'Search' }).click()
  await page.getByRole('searchbox', { name: 'Search all topics' }).fill('fixture verbs')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
})

test('with no connection, a mock exam opens', async ({ page, context }) => {
  await page.goto('./')
  await keptForOffline(page)

  await context.setOffline(true)
  await page.goto('./#/mock-exams/mock-exam-1/lesen')
  await expect(page.getByRole('heading', { level: 1, name: /Reading/ })).toBeVisible()
  await page.getByRole('checkbox', { name: /Use the time limit/ }).uncheck()
  await page.getByRole('button', { name: 'Start the module' }).click()
  await expect(page.getByRole('navigation', { name: 'Parts' })).toBeVisible()
})

test('with no connection, a recording is given in parts when asked for a part, as iOS Safari asks', async ({
  page,
  context,
}) => {
  const { size } = await stat(`.browser-test/site/content/${ICH_WOHNE_IN_BERLIN}`)
  await page.goto('./')
  await keptForOffline(page)

  await context.setOffline(true)
  const answer = await page.evaluate(async (file) => {
    const response = await fetch(`content/${file}`, { headers: { Range: 'bytes=0-1' } })
    return {
      status: response.status,
      range: response.headers.get('content-range'),
      bytes: (await response.arrayBuffer()).byteLength,
    }
  }, ICH_WOHNE_IN_BERLIN)

  expect(answer).toEqual({ status: 206, range: `bytes 0-1/${size}`, bytes: 2 })
})
