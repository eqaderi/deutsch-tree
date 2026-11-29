import type { Page } from '@playwright/test'
import { readsLeftToRight } from './direction.ts'
import { expect, test } from './test.ts'

/** The fixture's negation topic: it has two sentence patterns. */
const NEGATION = './#/node/grammar-103'

/** Each slot of the pattern panel as its German and its label in the page's language, pattern by pattern. */
async function slotsOn(page: Page, language: 'en' | 'fa'): Promise<string[][]> {
  const panel = page.getByRole('region', { name: /pattern|الگو/i })
  await expect(panel.getByRole('list')).toHaveCount(2)
  const patterns = await panel.getByRole('list').all()
  return Promise.all(
    patterns.map(async (pattern) =>
      Promise.all(
        (await pattern.getByRole('listitem').all()).map(async (slot) => {
          const german = await slot.locator('[lang="de"]').textContent()
          const label = await slot.locator(`[lang="${language}"]`).textContent()
          return `${german} · ${label}`
        }),
      ),
    ),
  )
}

test('the sentence pattern comes right after the rule, each slot with its German and its label', async ({ page }) => {
  await page.goto(NEGATION)

  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Rule',
    'Sentence pattern',
    'Table',
    'Examples',
    'Common mistakes',
    'Test',
  ])
  expect(await slotsOn(page, 'en')).toEqual([
    ['Ich · subject', 'habe · verb', 'kein · negation', 'Auto · noun'],
    ['Er · subject', 'ist · verb', 'nicht · negation', 'müde · adjective'],
  ])
})

test('in Persian the labels are Persian, and the German of a pattern still reads left to right', async ({ page }) => {
  await page.goto(NEGATION)
  await page.getByRole('button', { name: 'فارسی' }).click()

  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'قاعده',
    'الگوی جمله',
    'جدول',
    'مثال‌ها',
    'اشتباه‌های رایج',
    'آزمون',
  ])
  expect(await slotsOn(page, 'fa')).toEqual([
    ['Ich · فاعل', 'habe · فعل', 'kein · نفی', 'Auto · اسم'],
    ['Er · فاعل', 'ist · فعل', 'nicht · نفی', 'müde · صفت'],
  ])

  // The slots follow the German sentence: "Ich" stands to the left of "habe", on a right-to-left page.
  const panel = page.getByRole('region', { name: 'الگوی جمله' })
  const german = (text: string) => panel.getByText(text, { exact: true })
  const first = await german('Ich').boundingBox()
  const second = await german('habe').boundingBox()
  expect(first?.x).toBeLessThan(second?.x ?? 0)
  expect(await readsLeftToRight(german('nicht'))).toBe(true)
})

test('each role has its own colour, and none of them is the orange accent', async ({ page }) => {
  await page.goto(NEGATION)

  const panel = page.getByRole('region', { name: 'Sentence pattern' })
  await expect(panel).toBeVisible()
  const colours = await panel
    .getByRole('list')
    .first()
    .getByRole('listitem')
    .evaluateAll((slots) => slots.map((slot) => getComputedStyle(slot).backgroundColor))
  const accents = await page.evaluate(() =>
    ['--accent', '--accent-soft'].map((token) => {
      const probe = document.createElement('span')
      probe.style.backgroundColor = `var(${token})`
      document.body.append(probe)
      const colour = getComputedStyle(probe).backgroundColor
      probe.remove()
      return colour
    }),
  )

  // Subject, verb, other (the negation) and object: four roles, four colours.
  expect(new Set(colours).size).toBe(4)
  for (const accent of accents) expect(colours).not.toContain(accent)
})
