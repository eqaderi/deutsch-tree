import type { Page } from '@playwright/test'
import { readsLeftToRight } from './direction.ts'
import { expect, test } from './test.ts'

/** The fixture's negation topic: it has two sentence patterns. */
const NEGATION = './#/node/grammar-103'
/** The fixture's plurals topic: it has one sentence pattern, with roles the negation topic has too. */
const PLURALS = './#/node/grammar-102'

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

test('the sentence pattern comes right after the rule, each slot with its German and the label of its role', async ({
  page,
}) => {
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
    ['Ich · subject', 'kann · conjugated verb', 'kein Auto · object', 'kaufen · verb at the end'],
    ['Er · subject', 'ist · conjugated verb', 'nicht müde · rest of the sentence'],
  ])
})

test('one short key above the slots says what the colour and the label show', async ({ page }) => {
  await page.goto(NEGATION)

  const panel = page.getByRole('region', { name: 'Sentence pattern' })
  const key = panel.getByText('The colour and the word under each part show its job in the sentence.')
  await expect(key).toBeVisible()
  await expect(key).toHaveCount(1)
  const keyBox = await key.boundingBox()
  const slotsBox = await panel.getByRole('list').first().boundingBox()
  expect(keyBox?.y ?? 0).toBeLessThan(slotsBox?.y ?? 0)

  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(
    page
      .getByRole('region', { name: 'الگوی جمله' })
      .getByText('رنگ هر بخش و کلمهٔ زیرش نشان می‌دهد آن بخش در جمله چه نقشی دارد.'),
  ).toBeVisible()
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
    ['Ich · فاعل', 'kann · فعل صرف‌شده', 'kein Auto · مفعول', 'kaufen · فعل آخر جمله'],
    ['Er · فاعل', 'ist · فعل صرف‌شده', 'nicht müde · بقیهٔ جمله'],
  ])

  // The slots follow the German sentence: "Ich" stands to the left of "kann", on a right-to-left page.
  const panel = page.getByRole('region', { name: 'الگوی جمله' })
  const german = (text: string) => panel.getByText(text, { exact: true })
  const first = await german('Ich').boundingBox()
  const second = await german('kann').boundingBox()
  expect(first?.x).toBeLessThan(second?.x ?? 0)
  expect(await readsLeftToRight(german('nicht müde'))).toBe(true)
})

/** Each slot on a page as its label and its background colour. */
async function labelsAndColoursOn(page: Page, address: string): Promise<[string, string][]> {
  await page.goto(address)
  const panel = page.getByRole('region', { name: 'Sentence pattern' })
  await expect(panel.getByRole('listitem').first()).toBeVisible()
  return panel
    .getByRole('listitem')
    .evaluateAll((slots) =>
      slots.map((slot): [string, string] => [
        slot.querySelector('[lang="en"]')?.textContent ?? '',
        getComputedStyle(slot).backgroundColor,
      ]),
    )
}

test('the same role has the same label and the same colour on every page', async ({ page }) => {
  const negation = await labelsAndColoursOn(page, NEGATION)
  const plurals = await labelsAndColoursOn(page, PLURALS)

  // The plurals topic shares three roles with the negation topic.
  expect(plurals.map(([label]) => label)).toEqual(['subject', 'conjugated verb', 'rest of the sentence'])
  const coloursOf = new Map<string, Set<string>>()
  for (const [label, colour] of [...negation, ...plurals]) {
    coloursOf.set(label, (coloursOf.get(label) ?? new Set()).add(colour))
  }
  expect(Object.fromEntries([...coloursOf].map(([label, colours]) => [label, colours.size]))).toEqual({
    subject: 1,
    'conjugated verb': 1,
    object: 1,
    'verb at the end': 1,
    'rest of the sentence': 1,
  })
  // And no two roles share a colour.
  expect(new Set([...coloursOf.values()].map((colours) => [...colours][0])).size).toBe(5)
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

  // Subject, verb, object and the verb at the end: four roles, four colours.
  expect(new Set(colours).size).toBe(4)
  for (const accent of accents) expect(colours).not.toContain(accent)
})
