import type { Locator, Page } from '@playwright/test'
import { dayOf } from '../../src/app/today.ts'
import { emptyProgress, type Progress } from '../../src/learning-engine/index.ts'
import { readsLeftToRight, startsOnTheRight } from './direction.ts'
import { startWithProgress } from './saved-progress.ts'
import { answerItems, conversationResult } from './taking-a-conversation.ts'
import { ENGLISH, takeTest } from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * Progress shown as what the learner can do: the "you can now" line of a
 * chapter when its last topic is done, and the progress page, which shows
 * the words known, the sentences understood by ear, the last days and the
 * lines of the finished chapters.
 *
 * The fixture chapter "Fixture set phrases" has one topic, `phrases-greeting`,
 * so one round finishes it. "Fixture basics" has two (`grammar-001` and
 * `grammar-010`).
 */
const PHRASES_NODE = 'phrases-greeting'
const PHRASES_CHAPTER = 'Fixture set phrases'
const PHRASES_LINE = 'You can now say hello with Guten Tag! and say goodbye.'
const BASICS_CHAPTER = 'Fixture basics'
const BASICS_LINE = 'You can now use the fixture verbs with ich and du.'
/** The conversation that ends "Fixture basics". The one of "Fixture set phrases" is coming soon. */
const BASICS_CONVERSATION = 'Fixture conversation with a new neighbour'
/** What stands before the title of a conversation that a finished chapter offers. */
const OFFER = 'Now hear it in a conversation:'

/** Nine in the morning on the day of the journeys, on the learner's own clock. */
const TODAY = new Date(2026, 11, 5, 9, 0)

/** The words of an app that asks for the learner's attention ("Weak points" is the name of a link on every page). */
const ATTENTION_SEEKING = /streak|(?<!weak )points?\b|reminder|daily|goal|badge|\bxp\b/i

const result = (page: Page): Locator => page.getByRole('region', { name: 'Round finished' })
const part = (page: Page, name: string): Locator => page.getByRole('main').getByRole('region', { name, exact: true })

/** Opens the progress page by its link, which every page has beside the links to its other pages. */
async function openProgress(page: Page, link = 'Progress', title = 'Your progress'): Promise<void> {
  await page.getByRole('banner').getByRole('link', { name: link, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
}

/**
 * A learner who has done the one topic of "Fixture set phrases", one of the
 * two of "Fixture basics", and the vocabulary topic: two of its words were
 * right in a review after 7 days or more, one after 3 days, one was missed.
 * Three sentences were understood by ear, and there was work on three days.
 */
function earlierProgress(): Progress {
  const day = dayOf(TODAY)
  const done = { done: true, attempts: 1 }
  return {
    ...emptyProgress(),
    nodes: { [PHRASES_NODE]: done, 'grammar-001': done, 'vocabulary-fixture-home': done },
    review: {
      'vocabulary-fixture-home': {
        words: {
          Tisch: { step: 3, due: day + 20, last: 'right', lastOn: day - 1 },
          Lampe: { step: 4, due: day + 50, last: 'right', lastOn: day - 10 },
          Bett: { step: 2, due: day + 6, last: 'right', lastOn: day - 1 },
          Stuhl: { step: 0, due: day + 1, last: 'miss', lastOn: day },
          Fenster: { step: 1, due: day + 2 },
        },
        roundOn: day - 40,
      },
    },
    heard: ['s0000001', 's0000002', 's0000003'],
    days: [
      { day: day - 3, questions: 12, nodes: 1 },
      { day: day - 1, questions: 30, nodes: 0 },
      { day, questions: 4, nodes: 2 },
    ],
  }
}

test('finishing the last topic of a chapter shows the chapter’s "you can now" line, and the progress page lists it', async ({
  page,
}) => {
  await page.clock.setFixedTime(TODAY)
  await page.goto(`./#/node/${PHRASES_NODE}/test`)

  const asked = await takeTest(page, () => 'right', { node: PHRASES_NODE })

  // The round made the topic done, and with it the whole chapter: the result says what the learner can do now.
  await expect(result(page)).toContainText('This topic is now done.')
  const finished = result(page).getByRole('group', { name: 'Chapter finished' })
  await expect(finished).toContainText(PHRASES_CHAPTER)
  await expect(finished).toContainText(PHRASES_LINE)
  // The chapter's conversation is coming soon. The chapter is finished all the same, and offers no conversation.
  await expect(finished).not.toContainText(OFFER)
  await expect(finished.getByRole('link')).toHaveCount(0)

  // A second round of the topic finishes nothing: the chapter was finished already.
  await page.getByRole('button', { name: ENGLISH.newRound }).click()
  const again = await takeTest(page, () => 'right', { node: PHRASES_NODE })
  await expect(result(page)).toContainText('It stays done.')
  await expect(result(page).getByRole('group', { name: 'Chapter finished' })).toHaveCount(0)
  await expect(result(page)).not.toContainText(PHRASES_LINE)

  // The progress page lists the line with the finished chapters, and the day with what was done on it.
  await openProgress(page)
  const lines = part(page, 'What you can do now').getByRole('listitem')
  await expect(lines).toHaveCount(1)
  await expect(lines).toContainText(PHRASES_CHAPTER)
  await expect(lines).toContainText(PHRASES_LINE)
  await expect(lines.getByRole('link')).toHaveCount(0)
  const days = part(page, 'The last days').getByRole('listitem')
  await expect(days).toHaveCount(1)
  await expect(days).toContainText('5 December 2026')
  await expect(days).toContainText(`${asked.length + again.length} questions`)
  await expect(days).toContainText('1 topic done')
})

test('the test that finishes a chapter offers the chapter’s conversation under its "you can now" line, and so does the progress page until it is done', async ({
  page,
}) => {
  // The learner has done one of the two grammar topics of "Fixture basics". Its conversation is published.
  await startWithProgress(page, {
    ...emptyProgress(),
    nodes: { 'grammar-010': { done: true, attempts: 1 } },
  })
  await page.goto('./#/node/grammar-001/test')

  await takeTest(page, () => 'right')

  // The chapter is finished without its conversation, and its line offers the conversation.
  const finished = result(page).getByRole('group', { name: 'Chapter finished' })
  await expect(finished).toContainText(BASICS_CHAPTER)
  await expect(finished).toContainText(BASICS_LINE)
  await expect(finished).toContainText(OFFER)
  const offered = finished.getByRole('link', { name: BASICS_CONVERSATION })
  await expect(offered).toBeVisible()
  // A quiet link with the room of a touch target, never the accent.
  expect((await offered.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await expect(page.locator('body')).not.toContainText(ATTENTION_SEEKING)

  // The progress page offers it under the same line.
  await openProgress(page)
  const line = part(page, 'What you can do now').getByRole('listitem').filter({ hasText: BASICS_CHAPTER })
  await expect(line).toContainText(BASICS_LINE)
  await expect(line).toContainText(OFFER)
  await line.getByRole('link', { name: BASICS_CONVERSATION }).click()

  // The link leads to the conversation. Its result shows the line of its chapter once more, and offers nothing.
  await expect(page.getByRole('heading', { level: 1, name: BASICS_CONVERSATION })).toBeVisible()
  await page.getByRole('button', { name: 'Go to the questions' }).click()
  await answerItems(page, () => 'right')
  const chapter = conversationResult(page).getByRole('group', { name: 'Chapter finished' })
  await expect(chapter).toContainText(BASICS_CHAPTER)
  await expect(chapter).toContainText(BASICS_LINE)
  await expect(chapter.getByRole('link')).toHaveCount(0)

  // Done, it is not offered any more: the line stands as the line of any finished chapter.
  await openProgress(page)
  await expect(line).toContainText(BASICS_LINE)
  await expect(line).not.toContainText(OFFER)
  await expect(line.getByRole('link')).toHaveCount(0)
})

test('the result of a conversation taken before the rest of its chapter shows the chapter’s line without calling the chapter finished', async ({
  page,
}) => {
  await page.goto('./#/node/conversation-fixture-basics')
  await page.getByRole('button', { name: 'Go to the questions' }).click()

  await answerItems(page, () => 'right')

  await expect(conversationResult(page).getByRole('group', { name: 'Chapter finished' })).toHaveCount(0)
  const chapter = conversationResult(page).getByRole('group', { name: 'Chapter', exact: true })
  await expect(chapter).toContainText(BASICS_CHAPTER)
  await expect(chapter).toContainText(BASICS_LINE)
  // A conversation finishes no chapter: the progress page lists none.
  await openProgress(page)
  await expect(part(page, 'What you can do now').getByRole('listitem')).toHaveCount(0)
})

test('a round that leaves a topic of its chapter to do shows no "you can now" line', async ({ page }) => {
  await page.goto('./#/node/grammar-001/test')

  await takeTest(page, () => 'right')

  await expect(result(page)).toContainText('This topic is now done.')
  await expect(result(page).getByRole('group', { name: 'Chapter finished' })).toHaveCount(0)
  await expect(result(page)).not.toContainText('You can now')
})

test('the progress page shows the words known, the sentences understood by ear, the last days and the lines of the finished chapters', async ({
  page,
}) => {
  await page.clock.setFixedTime(TODAY)
  await startWithProgress(page, earlierProgress())

  // It is reached from where the tree links its other pages. The tree itself gets no panel for it.
  await expect(page.getByRole('main')).not.toContainText(/words known|understood by ear|you can now/i)
  await openProgress(page)

  // Two words were right in a review after 7 days or more. The fixture has 17 words in scope.
  const words = part(page, 'Words known')
  await expect(words.locator('.big-number')).toHaveText('2')
  await expect(words).toContainText('of 17 words')
  const sentences = part(page, 'Sentences understood by ear')
  await expect(sentences.locator('.big-number')).toHaveText('3')

  // The last days, the newest first: what was done on each, and no day in between.
  const days = part(page, 'The last days').getByRole('listitem')
  await expect(days).toHaveCount(3)
  await expect(days.nth(0)).toContainText('5 December 2026')
  await expect(days.nth(0)).toContainText('4 questions')
  await expect(days.nth(0)).toContainText('2 topics done')
  await expect(days.nth(1)).toContainText('4 December 2026')
  await expect(days.nth(1)).toContainText('30 questions')
  await expect(days.nth(1)).not.toContainText('done')
  await expect(days.nth(2)).toContainText('2 December 2026')
  await expect(days.nth(2)).toContainText('12 questions')
  await expect(days.nth(2)).toContainText('1 topic done')

  // The line of the finished chapter is there. "Fixture basics" still has a topic to do, so its line is not.
  const lines = part(page, 'What you can do now').getByRole('listitem')
  await expect(lines).toHaveCount(1)
  await expect(lines).toContainText(PHRASES_CHAPTER)
  await expect(lines).toContainText(PHRASES_LINE)
  await expect(page.getByRole('main')).not.toContainText(BASICS_LINE)

  // It looks back at work that was done. It shows no streak, no points and no goal.
  await expect(page.locator('body')).not.toContainText(ATTENTION_SEEKING)
})

test('a learner who has done nothing yet sees a progress page that says so, without a list of empty days', async ({
  page,
}) => {
  await page.goto('./')

  await openProgress(page)

  await expect(part(page, 'Words known').locator('.big-number')).toHaveText('0')
  await expect(part(page, 'Words known')).toContainText('of 17 words')
  await expect(part(page, 'Sentences understood by ear').locator('.big-number')).toHaveText('0')
  await expect(part(page, 'The last days').getByRole('listitem')).toHaveCount(0)
  await expect(part(page, 'The last days')).toContainText('The days on which you answer questions will be listed here.')
  await expect(part(page, 'What you can do now').getByRole('listitem')).toHaveCount(0)
  await expect(part(page, 'What you can do now')).toContainText(
    'When you have done every topic of a chapter, this page says what you can do with it.',
  )
})

test('the tree still has no streak, points, reminder or goal with the link to the progress page on it, and keeps its counts', async ({
  page,
}) => {
  await page.clock.setFixedTime(TODAY)
  await startWithProgress(page, earlierProgress())

  await expect(page.getByRole('banner').getByRole('link', { name: 'Progress', exact: true })).toBeVisible()
  await expect(page.locator('body')).not.toContainText(ATTENTION_SEEKING)
  // The counts of done and remaining topics are where they were: on the strip of levels.
  await expect(page.getByRole('main')).toContainText(/\d+ done/)
  await expect(page.getByRole('main')).toContainText(/\d+ left/)
})

test.describe('in Persian', () => {
  test.use({ firstLanguage: 'fa' })

  test('the progress page reads right to left, with the German left to right', async ({ page }) => {
    await page.clock.setFixedTime(TODAY)
    await startWithProgress(page, earlierProgress())

    await openProgress(page, 'پیشرفت', 'پیشرفت شما')

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    const title = page.getByRole('heading', { level: 1 })
    expect(await title.evaluate((element) => getComputedStyle(element).direction)).toBe('rtl')
    expect(await readsLeftToRight(title)).toBe(false)

    // The numbers are in Persian digits, and the first of them stands on the right, under its Persian heading.
    const words = part(page, 'کلمه‌هایی که بلدید')
    await expect(words.locator('.big-number')).toHaveText('۲')
    await expect(words).toContainText('از ۱۷ کلمه')
    expect(await startsOnTheRight(words.locator('.big-number'))).toBe(true)
    expect(await readsLeftToRight(words.getByRole('heading'))).toBe(false)
    await expect(part(page, 'جمله‌هایی که با شنیدن فهمیده‌اید').locator('.big-number')).toHaveText('۳')

    const days = part(page, 'روزهای اخیر').getByRole('listitem')
    await expect(days).toHaveCount(3)
    await expect(days.nth(0)).toContainText('۵ دسامبر ۲۰۲۶')
    await expect(days.nth(0)).toContainText('۴ سؤال')
    await expect(days.nth(0)).toContainText('۲ موضوع تمام‌شده')

    // The line of the finished chapter is Persian, and the German in it still reads left to right.
    const line = part(page, 'کارهایی که حالا می‌توانید انجام بدهید').getByRole('listitem')
    await expect(line).toContainText('حالا می‌توانید با Guten Tag! سلام کنید و خداحافظی کنید.')
    expect(await readsLeftToRight(line.getByText('عبارت‌های ثابت آزمایشی'))).toBe(false)
    const german = line.locator('[lang="de"]')
    await expect(german).toHaveText('Guten Tag!')
    await expect(german).toHaveAttribute('dir', 'ltr')
    expect(await readsLeftToRight(german)).toBe(true)
  })
})
