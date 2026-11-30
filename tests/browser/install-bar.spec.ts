import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, test } from './test.ts'

/**
 * The bar at the top of a browser tab that recommends installing the app.
 * Only Chromium runs here, so each device is the browser's user agent (and,
 * for an iPad, a touch screen behind a Mac's user agent).
 */

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
// An iPad's Safari says it is a Mac; only its touch screen tells them apart.
const MAC_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
const MAC_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36'
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0.0.0 Mobile/15E148 Safari/604.1'
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0'

const installBar = (page: Page) => page.getByRole('complementary', { name: 'Install Deutsch Tree' })

/**
 * Fires the event with which Chrome offers to install the site, as it does on
 * a real device. Its prompt counts how often it is opened, in
 * `window.installPrompts`.
 */
async function offerInstall(page: Page): Promise<void> {
  await page.evaluate(() => {
    const counted = window as unknown as { installPrompts: number }
    counted.installPrompts = 0
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {
        counted.installPrompts += 1
        return { outcome: 'accepted' }
      },
    })
    window.dispatchEvent(offer)
  })
}

test.describe('Safari on an iPhone', () => {
  test.use({ userAgent: IPHONE_SAFARI })

  test('the bar recommends installing and says how', async ({ page }) => {
    await page.goto('./')
    await expect(installBar(page)).toContainText(
      'Installing Deutsch Tree is recommended: it opens like an app, works offline and keeps your progress safe.',
    )
    await expect(installBar(page)).toContainText('Tap Share, then Add to Home Screen.')
    await expect(installBar(page).getByRole('button', { name: 'Install' })).toHaveCount(0)
  })

  test('"Not now" hides the bar for 7 days', async ({ page }) => {
    // The clock runs on from each time it is set, so the times below keep minutes away from the 7 days.
    await page.clock.install({ time: new Date('2026-12-01T09:00:00') })
    await page.goto('./')
    await installBar(page).getByRole('button', { name: 'Not now' }).click()
    await expect(installBar(page)).toHaveCount(0)

    // Not on another page, nor after a reload, nor a few minutes before the 7 days are over.
    await page.goto('./#/search')
    await expect(page.getByRole('searchbox')).toBeVisible()
    await expect(installBar(page)).toHaveCount(0)
    await page.clock.setSystemTime(new Date('2026-12-08T08:55:00'))
    await page.reload()
    await expect(page.getByRole('searchbox')).toBeVisible()
    await expect(installBar(page)).toHaveCount(0)

    // Seven days after "Not now", it is back.
    await page.clock.setSystemTime(new Date('2026-12-08T09:05:00'))
    await page.reload()
    await expect(installBar(page)).toContainText('Tap Share, then Add to Home Screen.')
  })

  test('the installed app never shows the bar', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(installBar(page)).toHaveCount(0)
  })

  test('the bar is in the interface language', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('button', { name: 'فارسی' }).click()
    // The name keeps its German left to right inside the Persian.
    const bar = page.getByRole('complementary', { name: /^نصب\s*\S?Deutsch Tree/ })
    await expect(bar).toContainText('بهتر است')
    await expect(bar).toContainText('Add to Home Screen')
    await expect(bar.getByRole('button', { name: 'حالا نه' })).toBeVisible()

    await page.getByRole('button', { name: 'Deutsch' }).click()
    await expect(page.getByRole('complementary', { name: 'Deutsch Tree installieren' })).toContainText(
      'Tippe auf „Teilen“ und dann auf „Zum Home-Bildschirm“.',
    )
  })
})

test.describe('Safari on an iPad, which says it is a Mac', () => {
  test.use({ userAgent: MAC_SAFARI, hasTouch: true })

  test('the bar gives the iPhone and iPad steps', async ({ page }) => {
    await page.goto('./')
    await expect(installBar(page)).toContainText('Tap Share, then Add to Home Screen.')
  })
})

test.describe('Safari on a Mac', () => {
  test.use({ userAgent: MAC_SAFARI, hasTouch: false })

  test('the bar gives the steps to add it to the Dock', async ({ page }) => {
    await page.goto('./')
    await expect(installBar(page)).toContainText('Installing Deutsch Tree is recommended')
    await expect(installBar(page)).toContainText('In the menu bar, choose File, then Add to Dock.')
    await expect(installBar(page)).not.toContainText('Add to Home Screen')
  })
})

test.describe('Chrome, on Android or on a computer', () => {
  test('Install opens the browser’s own install', async ({ page }) => {
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    // Chrome offers to install only on a real device: the test gives the page that offer.
    await expect(installBar(page)).toHaveCount(0)
    await offerInstall(page)

    await expect(installBar(page)).toContainText('Installing Deutsch Tree is recommended')
    await installBar(page).getByRole('button', { name: 'Install' }).click()
    expect(await page.evaluate(() => (window as unknown as { installPrompts: number }).installPrompts)).toBe(1)
    // The browser's prompt opens once; after it, the bar has nothing left to offer.
    await expect(installBar(page)).toHaveCount(0)
  })

  test('the app opened from its own window never shows the bar', async ({ page }) => {
    await page.addInitScript(() => {
      const matchMedia = window.matchMedia.bind(window)
      window.matchMedia = (query) =>
        query === '(display-mode: standalone)'
          ? { ...matchMedia(query), matches: true, media: query }
          : matchMedia(query)
    })
    await page.goto('./')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await offerInstall(page)
    await expect(page.getByRole('banner')).toBeVisible()
    await expect(installBar(page)).toHaveCount(0)
  })

  test('the "Not now" date is not in the exported progress', async ({ page }, testInfo) => {
    await page.goto('./')
    await offerInstall(page)
    await installBar(page).getByRole('button', { name: 'Not now' }).click()
    await expect(installBar(page)).toHaveCount(0)
    const saved = await page.evaluate(() => Object.keys(localStorage))
    const setting = saved.find((key) => key.includes('install'))
    expect(setting, 'the date is kept on this device').toBeDefined()

    await page.getByRole('contentinfo').getByRole('link', { name: 'Back up progress' }).click()
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export progress' }).click()
    const path = testInfo.outputPath('progress.json')
    await (await downloading).saveAs(path)
    const file = await readFile(path, 'utf8')
    const date = await page.evaluate((key) => localStorage.getItem(key) ?? '', setting ?? '')
    expect(file).not.toContain('install')
    expect(file).not.toContain(date)
  })
})

for (const [browser, userAgent] of [
  ['Firefox', FIREFOX],
  ['Chrome on an iPhone', IPHONE_CHROME],
  ['Chrome on a Mac before it offers to install', MAC_CHROME],
] as const) {
  test.describe(browser, () => {
    test.use({ userAgent, hasTouch: false })

    test('shows no bar', async ({ page }) => {
      await page.goto('./')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(installBar(page)).toHaveCount(0)
    })
  })
}
