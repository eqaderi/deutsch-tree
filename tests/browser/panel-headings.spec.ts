import type { Locator, Page } from '@playwright/test'
import { answerTask, itemsOnScreen } from './taking-a-task.ts'
import {
  asShown,
  checkAnswer,
  feedback,
  giveAnswer,
  goOn,
  PERSIAN,
  questionOnScreen,
  takeTest,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

/** How a heading is drawn: its case, its letter spacing and its colour. */
async function lookOf(heading: Locator) {
  return heading.evaluate((element) => {
    const style = getComputedStyle(element)
    return { case: style.textTransform, letterSpacing: style.letterSpacing, color: style.color }
  })
}

async function bodyColour(page: Page) {
  return page.locator('body').evaluate((body) => getComputedStyle(body).color)
}

/** The line height of a text as a multiple of its font size. */
async function lineHeightOf(text: Locator) {
  return text.evaluate((element) => {
    const style = getComputedStyle(element)
    return Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize)
  })
}

const pages = [
  { kind: 'grammar', id: 'grammar-001', first: 'Rule' },
  { kind: 'vocabulary', id: 'vocabulary-fixture-home', first: 'Words' },
  { kind: 'phrases', id: 'phrases-greeting', first: 'What these phrases are for' },
  { kind: 'exam part (reading)', id: 'exam-lesen-1', first: 'What this part asks' },
  { kind: 'exam part (writing)', id: 'exam-schreiben-1', first: 'What this part asks' },
]

for (const { kind, id, first } of pages) {
  test(`the panel headings of a ${kind} page are in normal case and the body colour`, async ({ page }) => {
    await page.goto(`./#/node/${id}`)
    const headings = page.getByRole('main').getByRole('heading', { level: 2 })
    await expect(headings.first()).toHaveText(first)

    const body = await bodyColour(page)
    for (const heading of await headings.all()) {
      expect(await lookOf(heading)).toEqual({ case: 'none', letterSpacing: 'normal', color: body })
    }

    await page.getByRole('button', { name: 'فارسی' }).click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa')
    for (const heading of await headings.all()) {
      expect(await lookOf(heading)).toEqual({ case: 'none', letterSpacing: 'normal', color: body })
    }
  })
}

test('Persian explanation text has more line height than English', async ({ page }) => {
  await page.goto('./#/node/grammar-001')
  const rule = page.getByText('A fixture verb takes the ending of its person.')
  const reason = page.getByText('With du the ending is -st.')
  // English stays as it was.
  expect(await lineHeightOf(rule)).toBeCloseTo(1.55)
  expect(await lineHeightOf(reason)).toBeCloseTo(1.5)

  await page.getByRole('button', { name: 'فارسی' }).click()

  expect(await lineHeightOf(page.getByText('فعل آزمایشی پایانهٔ شخص خود را می‌گیرد.'))).toBeGreaterThan(1.55)
  expect(await lineHeightOf(page.getByText('پایانه -st است.'))).toBeGreaterThan(1.55)
})

// In the fixture, grammar-102 writes its rule as a main point plus points.
test('the points of a Persian rule have more line height than English', async ({ page }) => {
  await page.goto('./#/node/grammar-102')
  const points = page.getByRole('region', { name: 'Rule' }).getByRole('listitem')
  await expect(points.first()).toBeVisible()
  for (const point of await points.all()) {
    expect(await lineHeightOf(point)).toBeCloseTo(1.5)
  }

  await page.getByRole('button', { name: 'فارسی' }).click()

  const rule = page.getByRole('region', { name: 'قاعده' })
  expect(await lineHeightOf(rule.getByText('هر اسم آزمایشی صورت جمع خودش را دارد.'))).toBeGreaterThan(1.55)
  const persianPoints = rule.getByRole('listitem')
  // Three points, and the three lines under the last one.
  await expect(persianPoints).toHaveCount(6)
  for (const point of await persianPoints.all()) {
    expect(await lineHeightOf(point)).toBeGreaterThan(1.55)
  }
})

test('Persian exam-part explanations have more line height than English', async ({ page }) => {
  await page.goto('./#/node/exam-lesen-1')
  expect(await lineHeightOf(page.getByText('Each right answer is one fixture point.'))).toBeCloseTo(1.5)

  await page.getByRole('button', { name: 'فارسی' }).click()

  for (const panel of ['آنچه این بخش می‌خواهد', 'نمره‌دهی', 'روش حل این بخش']) {
    const region = page.getByRole('region', { name: panel })
    const texts = region.locator('p').or(region.getByRole('listitem'))
    await expect(texts.first()).toBeVisible()
    for (const text of await texts.all()) {
      expect(await lineHeightOf(text)).toBeGreaterThan(1.55)
    }
  }
})

test('the Persian reason after a wrong test answer has more line height than English, in the feedback and in the result', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-001/test')
  await page.getByRole('button', { name: 'فارسی' }).click()

  // In the feedback, right after the answer.
  const asked = await questionOnScreen(page)
  await giveAnswer(page, asked, 'wrong', PERSIAN)
  await checkAnswer(page, PERSIAN)
  expect(await lineHeightOf(feedback(page).getByText(asShown(asked.explanation.fa)))).toBeGreaterThan(1.55)
  await page.getByRole('button', { name: 'English' }).click()
  expect(await lineHeightOf(feedback(page).getByText(asShown(asked.explanation.en)))).toBeCloseTo(1.5)
  await page.getByRole('button', { name: 'فارسی' }).click()
  await goOn(page, PERSIAN)

  // And in the result, among the questions missed at the first try.
  await takeTest(page, () => 'wrong', { from: 2, words: PERSIAN })
  const first = page.getByRole('list', { name: 'سؤال‌هایی که بار اول غلط بود' }).getByRole('listitem').first()

  const reason = first.getByText(asShown(asked.explanation.fa))
  expect(await lineHeightOf(reason)).toBeGreaterThan(1.55)

  await page.getByRole('button', { name: 'English' }).click()
  const english = page.getByRole('list', { name: 'Missed at the first try' }).getByRole('listitem').first()
  expect(await lineHeightOf(english.getByText(asShown(asked.explanation.en)))).toBeCloseTo(1.5)
})

test('the Persian reason of a practice item has more line height than English', async ({ page }) => {
  await page.goto('./#/node/exam-lesen-1/test')
  await page.getByRole('button', { name: 'فارسی' }).click()
  const task = await answerTask(page, () => 'right', 'سؤال‌ها')
  await page.getByRole('button', { name: 'بررسی جواب‌ها' }).click()
  const first = itemsOnScreen(page, 'جواب‌های شما').first()

  expect(await lineHeightOf(first.getByText(asShown(task.items[0]?.explanation.fa ?? '')))).toBeGreaterThan(1.55)

  await page.getByRole('button', { name: 'English' }).click()
  const english = itemsOnScreen(page, 'Your answers').first()
  expect(await lineHeightOf(english.getByText(asShown(task.items[0]?.explanation.en ?? '')))).toBeCloseTo(1.5)
})
