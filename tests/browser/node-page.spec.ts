import { readsLeftToRight } from './direction.ts'
import { expect, test } from './test.ts'

test('a topic opens from the tree', async ({ page }) => {
  await page.goto('./')

  const tree = page.getByRole('main')
  await expect(tree.getByRole('link', { name: /Fixture verbs/ })).toBeVisible()

  await tree.getByRole('link', { name: /Fixture verbs/ }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
})

test('a topic page opens from a direct link, in the fixed section order, and survives a reload', async ({ page }) => {
  await page.goto('./#/node/grammar-001')

  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Rule',
    'Table',
    'Examples',
    'Common mistakes',
    'Test',
  ])
  await expect(page.getByText('A fixture verb takes the ending of its person.')).toBeVisible()
  await expect(page.locator('[lang="de"]').filter({ hasText: 'Ich wohne in Berlin.' })).toBeVisible()
  await expect(page.getByText('I live in Berlin.')).toBeVisible()

  await page.reload()

  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
})

test('a topic page fits the screen it is opened on', async ({ page }) => {
  await page.goto('./#/node/grammar-001')

  await expect(page.getByRole('link', { name: 'Take the test' })).toBeInViewport()
  const sidewaysScroll = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(sidewaysScroll).toBe(0)
})

test('the test button on a topic page leads to that topic’s test', async ({ page }) => {
  await page.goto('./#/node/grammar-001')

  await page.getByRole('link', { name: 'Take the test' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Test: Fixture verbs' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to the topic' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
})

test('a marked term shows as its glossary name, or as the text its mark gives, in English and in Persian', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-010')

  const rule = page.locator('.rule')
  await expect(rule).toContainText('Many plurals take an umlaut: der Apfel, die Äpfel.')
  const mistake = page.locator('.mistake').filter({ hasText: 'Die Äpfel sind schön.' })
  await expect(mistake).toContainText('The plural of der Apfel takes an umlaut.')
  await expect(page.getByText('[[')).toHaveCount(0)

  await page.getByRole('button', { name: 'فارسی' }).click()

  await expect(rule).toContainText('بسیاری از جمع‌ها Umlaut می‌گیرند')
  // The Persian name of the term is German, and reads as German.
  await expect(rule.locator('[lang="de"]').filter({ hasText: 'Umlaut' })).toBeVisible()
  await expect(mistake).toContainText('جمعِ der Apfel Umlaut می‌گیرد.')
  await expect(page.getByText('[[')).toHaveCount(0)
})

// In the fixture, grammar-102 "Fixture plurals" writes its rule as a main point plus points:
// three in English, two in Persian.
test('a rule shows its main point as a lead, then its points as a list, in English and in Persian', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-102')
  const rule = page.getByRole('region', { name: 'Rule' })

  const lead = rule.getByText('A fixture noun has its own plural form.')
  await expect(lead).toBeVisible()
  await expect(rule.getByRole('listitem')).toHaveText([
    'Learn each noun together with its plural, as in der Tisch, die Tische.',
    'Some plurals also take an umlaut: Buch becomes Bücher.',
    'Many words from other languages end in -s, as in Autos.',
  ])
  // The lead comes first, and stands out: its letters are larger than those of a point.
  const leadBox = await lead.boundingBox()
  const listBox = await rule.getByRole('list').boundingBox()
  expect(leadBox?.y).toBeLessThan(listBox?.y ?? 0)
  const fontSize = (text: typeof lead) =>
    text.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))
  expect(await fontSize(lead)).toBeGreaterThan(await fontSize(rule.getByRole('listitem').first()))

  await page.getByRole('button', { name: 'فارسی' }).click()

  const persianRule = page.getByRole('region', { name: 'قاعده' })
  await expect(persianRule.getByText('هر اسم آزمایشی صورت جمع خودش را دارد.')).toBeVisible()
  const points = persianRule.getByRole('listitem')
  await expect(points).toHaveText([
    'هر اسم را همراه با جمعش یاد بگیرید، مثل der Tisch, die Tische.',
    'بعضی جمع‌ها دو نقطه (Umlaut) هم می‌گیرند: Buch می‌شود Bücher.',
  ])
  // A point reads right to left, and its marker stands on the right, where the point begins.
  // Its German still reads left to right.
  expect(await readsLeftToRight(points.first())).toBe(false)
  const list = await persianRule.getByRole('list').boundingBox()
  const point = await points.first().boundingBox()
  expect((point?.x ?? 0) + (point?.width ?? 0)).toBeLessThan((list?.x ?? 0) + (list?.width ?? 0))
  expect(await readsLeftToRight(points.first().locator('[lang="de"]'))).toBe(true)
})
