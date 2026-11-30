import type { ContentIndex } from '../../src/content-model/index.ts'
import { readsLeftToRight, roomAroundGerman, startsOnTheRight } from './direction.ts'
import { expect, test } from './test.ts'

test('a learner switches to Persian: the page reads right to left, the German inside it left to right', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-001')
  const title = page.getByRole('heading', { level: 1 })
  const german = page.locator('[lang="de"]')
  await expect(title).toHaveText('Fixture verbs')
  expect(await startsOnTheRight(page.getByRole('link', { name: 'All topics' }))).toBe(false)

  await page.getByRole('button', { name: 'فارسی' }).click()

  // The interface and the explanation are Persian.
  await expect(title).toHaveText('فعل‌های آزمایشی')
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'قاعده',
    'جدول',
    'مثال‌ها',
    'اشتباه‌های رایج',
    'آزمون',
  ])
  const rule = page.getByText('فعل آزمایشی پایانهٔ شخص خود را می‌گیرد.')
  await expect(rule).toBeVisible()
  await expect(page.getByText('من در برلین زندگی می‌کنم.')).toBeVisible()

  // The page is laid out right to left.
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa')
  expect(await readsLeftToRight(title)).toBe(false)
  expect(await startsOnTheRight(page.getByRole('link', { name: 'همهٔ موضوع‌ها' }))).toBe(true)

  // German still reads left to right: a sentence, a table cell, and an ending
  // quoted inside a Persian sentence ("-e" must not turn into "e-").
  expect(await readsLeftToRight(german.filter({ hasText: 'Ich wohne in Berlin.' }))).toBe(true)
  expect(await readsLeftToRight(page.getByRole('cell', { name: 'wohnst' }).locator('[lang="de"]'))).toBe(true)
  expect(await readsLeftToRight(rule.locator('[lang="de"]').filter({ hasText: '-e' }))).toBe(true)
  expect(await readsLeftToRight(page.getByText('پایانه -st است.').locator('[lang="de"]').last())).toBe(true)

  // A table row is German too: "ich" stands to the left of "wohne".
  const person = await page.getByRole('cell', { name: 'ich', exact: true }).boundingBox()
  const form = await page.getByRole('cell', { name: 'wohne', exact: true }).boundingBox()
  expect(person?.x).toBeLessThan(form?.x ?? 0)

  // An example sentence starts at the same edge as its Persian translation.
  expect(await startsOnTheRight(german.filter({ hasText: 'Ich wohne in Berlin.' }))).toBe(true)
})

test('in Persian, German keeps its room from the Persian around it: before a plural ending, and in a link', async ({
  page,
}) => {
  // Titles as the real content writes them: a German name with the Persian plural ending after a
  // half-space (content/persian-style.md, §3), and German between Persian words.
  await page.route('**/content/index.json', async (route) => {
    const index: ContentIndex = await (await route.fetch()).json()
    for (const node of index.nodes) {
      if (node.id === 'grammar-001') {
        node.title.fa = [{ de: 'Modalverb' }, '\u200Cهای آزمایشی']
        node.prerequisites = ['grammar-010']
      }
      if (node.id === 'grammar-010') node.title.fa = ['تمرین با ', { de: 'du' }, ' و ', { de: 'Sie' }]
    }
    await route.fulfill({ json: index })
  })
  await page.goto('./#/node/grammar-001')
  await page.getByRole('button', { name: 'فارسی' }).click()

  // The ending stands apart from the German name, as a half-space shows it between Persian letters.
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toHaveText('Modalverb\u200Cهای آزمایشی')
  expect((await roomAroundGerman(title.locator('[lang="de"]'))).after).toBeGreaterThanOrEqual(2)

  // A title in a link keeps the spaces between its German and its Persian words, here and in the overview.
  const link = page.getByRole('region', { name: 'پیش‌نیازها' }).getByRole('link')
  const room = await roomAroundGerman(link.locator('[lang="de"]', { hasText: 'du' }))
  expect(room.before).toBeGreaterThanOrEqual(2)
  expect(room.after).toBeGreaterThanOrEqual(2)
  await page.goto('./#/overview')
  const inOverview = page.getByRole('heading', { level: 4 }).filter({ hasText: 'تمرین با' })
  expect((await roomAroundGerman(inOverview.locator('[lang="de"]', { hasText: 'du' }))).before).toBeGreaterThanOrEqual(
    2,
  )
  await page.goto('./#/node/grammar-001')

  // The same ending after a marked term in an explanation.
  await link.click()
  const point = page.getByRole('region', { name: 'قاعده' }).getByRole('listitem').nth(1)
  await expect(point).toContainText('Umlaut\u200Cها روی آن نمی‌آیند')
  expect((await roomAroundGerman(point.locator('[lang="de"]', { hasText: 'Umlaut' }))).after).toBeGreaterThanOrEqual(2)
})

test('the language choice is remembered after a reload', async ({ page }) => {
  await page.goto('./#/node/grammar-001')
  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('فعل‌های آزمایشی')

  await page.reload()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('فعل‌های آزمایشی')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('button', { name: 'فارسی' })).toHaveAttribute('aria-pressed', 'true')

  // And on the next page the learner opens.
  await page.getByRole('link', { name: 'همهٔ موضوع‌ها' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('آلمانی از صفر تا \u2066B1\u2069')
})

test('in simple German the explanation is German and the examples need no translation', async ({ page }) => {
  await page.goto('./#/node/grammar-001')

  await page.getByRole('button', { name: 'Deutsch' }).click()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test-Verben')
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Regel',
    'Tabelle',
    'Beispiele',
    'Häufige Fehler',
    'Test',
  ])
  await expect(page.getByText('Ein Test-Verb bekommt die Endung der Person.')).toBeVisible()
  await expect(page.getByText('Ich wohne in Berlin.')).toBeVisible()
  await expect(page.getByText('I live in Berlin.')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
})

test('the German on a topic page is the same in all three languages', async ({ page }) => {
  await page.goto('./#/node/grammar-001')
  const german = page.getByRole('main').locator('[lang="de"]')
  const sameEverywhere = [
    'ich',
    '-e',
    'ich',
    'wohne',
    'du',
    'wohnst',
    'Ich wohne in Berlin.',
    'Wohnst du hier?',
    'Du wohne hier.',
    'Du wohnst hier.',
    'du',
    '-st',
  ]

  for (const language of ['English', 'فارسی', 'Deutsch']) {
    await page.getByRole('button', { name: language }).click()
    await expect(page.getByRole('button', { name: language })).toHaveAttribute('aria-pressed', 'true')
    await expect(german).toHaveText(sameEverywhere)
  }
})

test('switching language keeps the learner in the same place', async ({ page }) => {
  // On the tree, with a level chosen.
  await page.goto('./#/?level=A1')
  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('آلمانی از صفر تا \u2066B1\u2069')
  expect(new URL(page.url()).hash).toBe('#/?level=A1')

  // On a topic's test. The page is the very same one, only in another
  // language: it is not opened again, so nothing the learner did on it is lost.
  await page.goto('./#/node/grammar-001/test')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('آزمون: فعل‌های آزمایشی')
  const pageBefore = await page.getByRole('main').elementHandle()

  await page.getByRole('button', { name: 'English' }).click()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Test: Fixture verbs')
  expect(new URL(page.url()).hash).toBe('#/node/grammar-001/test')
  expect(await pageBefore?.evaluate((main) => main.isConnected)).toBe(true)
})

test('a Persian page fits the screen it is opened on', async ({ page }) => {
  for (const address of ['./', './#/node/grammar-001', './#/node/grammar-001/test']) {
    await page.goto(address)
    await page.getByRole('button', { name: 'فارسی' }).click()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const sidewaysScroll = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(sidewaysScroll, address).toBe(0)
  }
})

test('the description of the page is in the learner’s language', async ({ page }) => {
  await page.goto('./')
  const description = page.locator('meta[name="description"]')
  await expect(description).toHaveAttribute(
    'content',
    'Everything from zero to the Goethe B1 exam as a tree of small topics, each with an explanation and a test.',
  )

  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(description).toHaveAttribute(
    'content',
    'آلمانی از صفر تا امتحان \u2066B1\u2069 گوته، در درختی از موضوع‌های کوچک که هر کدام یک توضیح و یک آزمون دارد.',
  )

  await page.getByRole('button', { name: 'Deutsch' }).click()
  await expect(description).toHaveAttribute(
    'content',
    'Deutsch von null bis zur Prüfung Goethe B1: ein Baum aus kleinen Themen, jedes mit einer Erklärung und einem Test.',
  )
})

test.describe('on a first visit', () => {
  test.use({ firstLanguage: null })

  test('the site opens in Persian, whatever language the browser is in', async ({ page }) => {
    await page.goto('./')

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('آلمانی از صفر تا \u2066B1\u2069')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  })

  test('a learner who chose English gets English after a reload', async ({ page }) => {
    await page.goto('./')
    await page.getByRole('button', { name: 'English' }).click()
    await page.reload()

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('German from zero to B1')
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  })
})
