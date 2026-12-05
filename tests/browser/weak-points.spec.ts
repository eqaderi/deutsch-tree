import type { Locator, Page } from '@playwright/test'
import { readsLeftToRight, startsOnTheRight } from './direction.ts'
import { morningOf, progressWithMisses, startPractice, startWithProgress } from './saved-progress.ts'
import {
  answerAndGoOn,
  checkAnswer,
  checkButton,
  ENGLISH,
  type FixtureQuestion,
  feedback,
  germanShown,
  giveAnswer,
  goOn,
  PERSIAN,
  questionOnScreen,
  type TestWords,
  takeTest,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * Saved misses and the weak-points page: a question missed in a round is
 * listed under its topic, can be practised, and leaves the list once it was
 * answered right on two later days.
 *
 * The journeys set the clock themselves, since the rule counts days.
 */
const VOCABULARY_NODE = 'vocabulary-fixture-home'

/** The words of the weak-points page, as far as the journeys need them. */
const WORDS = {
  link: 'Weak points',
  title: 'Your weak points',
  none: 'You have no weak points now.',
  practise: 'Practise your weak points',
  finished: 'Practice finished',
  back: 'Back to your weak points',
  rightOnOneDay: 'Right on 1 day so far',
}

/**
 * Takes the round of a fixture topic and misses one question of it at the
 * first try: the first one that shows German to recognise it by. Ends on the
 * round's result. Returns that question.
 */
async function missOneQuestion(page: Page, node = 'grammar-001', words: TestWords = ENGLISH): Promise<FixtureQuestion> {
  let missed: FixtureQuestion | undefined
  await page.goto(`./#/node/${node}/test`)
  await takeTest(
    page,
    (_place, question) => {
      if (missed !== undefined || germanShown(question).length !== 1) return 'right'
      missed = question
      return 'wrong'
    },
    { node, words },
  )
  if (!missed) throw new Error('the round asked no question that could be missed')
  return missed
}

/** Opens the weak-points page by its link, which every page has. */
async function openWeakPoints(page: Page, link = WORDS.link, title = WORDS.title): Promise<void> {
  await page.getByRole('banner').getByRole('link', { name: link, exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
}

/** The weak points of one topic on the page: the group under the topic's name. */
const weakPointsOf = (page: Page, topic: string): Locator => page.getByRole('region', { name: topic })

/** Practises the one weak point on the list, answering it `how`, and comes back to the list. */
async function practiseTheOne(page: Page, question: FixtureQuestion, how: 'right' | 'wrong' = 'right'): Promise<void> {
  await page.getByRole('button', { name: WORDS.practise }).click()
  await expect(checkButton(page)).toBeVisible()
  expect(await questionOnScreen(page)).toEqual(question)
  let came = await answerAndGoOn(page, question, how)
  // A miss is asked once more: this time it is answered right.
  if (came === 'question') came = await answerAndGoOn(page, question, 'right')
  expect(came).toBe('result')
  await expect(page.getByRole('heading', { name: WORDS.finished })).toBeVisible()
  await page.getByRole('button', { name: WORDS.back }).click()
  await expect(page.getByRole('heading', { level: 1, name: WORDS.title })).toBeVisible()
}

test('a learner misses a question, finishes the round, finds it under its topic among the weak points, and practises it', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(0))
  const missed = await missOneQuestion(page)

  await openWeakPoints(page)

  // The question stands under its topic, and the topic's name leads to its page.
  const group = weakPointsOf(page, 'Fixture verbs')
  await expect(group.getByRole('listitem')).toHaveCount(1)
  await expect(group.getByRole('listitem')).toContainText(germanShown(missed)[0] ?? '')
  await expect(group.getByRole('link', { name: 'Fixture verbs' })).toHaveAttribute('href', '#/node/grammar-001')

  // Practice asks as a round asks: the answer is checked at once, with its reason.
  await page.getByRole('button', { name: WORDS.practise }).click()
  await expect(page.getByText(ENGLISH.questionOf(1, 1))).toBeVisible()
  expect(await questionOnScreen(page)).toEqual(missed)
  await giveAnswer(page, missed, 'wrong')
  await checkAnswer(page)
  await expect(feedback(page)).toContainText(ENGLISH.answerIsWrong)

  // A miss is asked once more, and not a third time.
  expect(await goOn(page)).toBe('question')
  await expect(page.getByText(ENGLISH.askedAgain)).toBeVisible()
  expect(await questionOnScreen(page)).toEqual(missed)
  await giveAnswer(page, missed, 'wrong')
  await checkAnswer(page)
  expect(await goOn(page)).toBe('result')
  await expect(page.getByRole('heading', { name: WORDS.finished })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('0 of 1 right at the first try')

  // It is still a weak point, also after a reload.
  await page.getByRole('button', { name: WORDS.back }).click()
  await expect(weakPointsOf(page, 'Fixture verbs').getByRole('listitem')).toHaveCount(1)
  await page.reload()
  await expect(weakPointsOf(page, 'Fixture verbs').getByRole('listitem')).toContainText(germanShown(missed)[0] ?? '')
})

test('a question missed in a round that is left is saved at once: it is a weak point, due the next day, and the topic is not done', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(0))
  await page.goto('./#/node/grammar-001/test')
  // The first question that shows German is missed. The learner reads the feedback and leaves the round.
  let missed: FixtureQuestion | undefined
  while (!missed) {
    await expect(checkButton(page)).toBeVisible()
    const question = await questionOnScreen(page)
    if (germanShown(question).length === 1) missed = question
    await giveAnswer(page, question, missed ? 'wrong' : 'right')
    await checkAnswer(page)
    if (!missed) await goOn(page)
  }

  await openWeakPoints(page)

  const group = weakPointsOf(page, 'Fixture verbs')
  await expect(group.getByRole('listitem')).toHaveCount(1)
  await expect(group.getByRole('listitem')).toContainText(germanShown(missed)[0] ?? '')
  // The round has not ended: the topic is not done.
  await page.getByRole('link', { name: 'All topics' }).click()
  const topic = page.getByRole('main').getByRole('link', { name: /Fixture verbs/ })
  await expect(topic).toContainText('Start')
  await expect(topic).not.toContainText('Done')

  // A new round in place of the one that was left loses nothing: the miss comes back the next day.
  await page.goto('./#/node/grammar-001/test')
  await page.getByRole('button', { name: ENGLISH.newRound }).click()
  await expect(page.getByText(ENGLISH.questionOf(1, 10))).toBeVisible()
  await page.clock.setFixedTime(morningOf(1))
  await page.goto('./')
  await page.reload()
  await expect(page.getByRole('region', { name: 'Your next topic' })).toContainText('1 question to repeat')
  await openWeakPoints(page)
  await expect(weakPointsOf(page, 'Fixture verbs').getByRole('listitem')).toHaveCount(1)
})

test('a round left with a miss and finished two days later keeps the right answer that review got in between', async ({
  page,
}) => {
  // Day 1: the first question that shows German is missed, and the round is left.
  await page.clock.setFixedTime(morningOf(0))
  await page.goto('./#/node/grammar-001/test')
  let missed: FixtureQuestion | undefined
  while (!missed) {
    await expect(checkButton(page)).toBeVisible()
    const question = await questionOnScreen(page)
    if (germanShown(question).length === 1) missed = question
    await giveAnswer(page, question, missed ? 'wrong' : 'right')
    await checkAnswer(page)
    if (!missed) await goOn(page)
  }

  // Day 2: today's practice asks the missed question, and the answer is right.
  await page.clock.setFixedTime(morningOf(1))
  await page.goto('./')
  await page.reload()
  await startPractice(page).click()
  await expect(checkButton(page)).toBeVisible()
  expect(await questionOnScreen(page)).toEqual(missed)
  expect(await answerAndGoOn(page, missed, 'right')).toBe('result')

  // Day 3: the learner goes on with the round that was kept, and finishes it.
  await page.clock.setFixedTime(morningOf(2))
  await page.goto('./#/node/grammar-001/test')
  await page.reload()
  await expect(page.getByText('You are going on with a round you began earlier.')).toBeVisible()
  await takeTest(page, () => 'right')
  await expect(page.getByText('This topic is now done.')).toBeVisible()

  // The end of the round has not made a new miss of it: the right day of review stands.
  await openWeakPoints(page)
  const item = weakPointsOf(page, 'Fixture verbs').getByRole('listitem')
  await expect(item).toHaveCount(1)
  await expect(item).toContainText(germanShown(missed)[0] ?? '')
  await expect(item).toContainText(WORDS.rightOnOneDay)
  await page.reload()
  await expect(weakPointsOf(page, 'Fixture verbs').getByRole('listitem')).toContainText(WORDS.rightOnOneDay)
})

test('the name of a topic among the weak points is a link with room for a finger', async ({ page }) => {
  await page.clock.setFixedTime(morningOf(1))
  await startWithProgress(page, await progressWithMisses(morningOf(0), { 'grammar-001': 1 }))
  await openWeakPoints(page)

  const link = weakPointsOf(page, 'Fixture verbs').getByRole('link', { name: 'Fixture verbs' })
  await expect(link).toBeVisible()
  expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  // The heading with the link in it is no taller than the link.
  const heading = weakPointsOf(page, 'Fixture verbs').getByRole('heading', { level: 2 })
  expect((await heading.boundingBox())?.height).toBe((await link.boundingBox())?.height)
})

test('with the clock moved on by a day, twice, and the question answered right each day, the weak points are empty and the page says so', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(0))
  const missed = await missOneQuestion(page)
  await openWeakPoints(page)

  // Right on the day of the miss does not count.
  await practiseTheOne(page, missed)
  await expect(weakPointsOf(page, 'Fixture verbs').getByRole('listitem')).toHaveCount(1)
  await expect(page.getByText(WORDS.rightOnOneDay)).toHaveCount(0)

  // The next day: right once, and right a second time on the same day, is one right day.
  await page.clock.setFixedTime(morningOf(1))
  await practiseTheOne(page, missed)
  await expect(weakPointsOf(page, 'Fixture verbs').getByRole('listitem')).toContainText(WORDS.rightOnOneDay)
  await practiseTheOne(page, missed)
  await expect(weakPointsOf(page, 'Fixture verbs').getByRole('listitem')).toHaveCount(1)

  // The day after: right again, and it is no weak point any more.
  await page.clock.setFixedTime(morningOf(2))
  await page.getByRole('button', { name: WORDS.practise }).click()
  await answerAndGoOn(page, missed, 'right')
  await page.getByRole('button', { name: WORDS.back }).click()

  await expect(page.getByRole('main')).toContainText(WORDS.none)
  await expect(weakPointsOf(page, 'Fixture verbs')).toHaveCount(0)
  await expect(page.getByRole('button', { name: WORDS.practise })).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('main')).toContainText(WORDS.none)
})

test('a wrong answer on a later day starts the count again', async ({ page }) => {
  await page.clock.setFixedTime(morningOf(0))
  const missed = await missOneQuestion(page)
  await openWeakPoints(page)
  await page.clock.setFixedTime(morningOf(1))
  await practiseTheOne(page, missed)
  await expect(page.getByText(WORDS.rightOnOneDay)).toBeVisible()

  await page.clock.setFixedTime(morningOf(2))
  await practiseTheOne(page, missed, 'wrong')

  await expect(weakPointsOf(page, 'Fixture verbs').getByRole('listitem')).toHaveCount(1)
  await expect(page.getByText(WORDS.rightOnOneDay)).toHaveCount(0)
})

test('a learner with no weak point reads so, and has nothing to practise', async ({ page }) => {
  await page.goto('./')

  await openWeakPoints(page)

  await expect(page.getByRole('main')).toContainText(WORDS.none)
  await expect(page.getByRole('button', { name: WORDS.practise })).toHaveCount(0)
})

test('a missed word of a vocabulary topic is listed with its meaning, and practice asks for that word', async ({
  page,
}) => {
  let missed: FixtureQuestion | undefined
  await page.goto(`./#/node/${VOCABULARY_NODE}/test`)
  await takeTest(
    page,
    (_place, question) => {
      if (missed !== undefined) return 'right'
      missed = question
      return 'wrong'
    },
    { node: VOCABULARY_NODE },
  )
  // The word was read or heard: a miss either way is a miss of the word.
  if (!missed || !('word' in missed)) throw new Error('no word was asked')
  const word = missed.word

  await openWeakPoints(page)

  const item = weakPointsOf(page, 'Fixture home words').getByRole('listitem')
  await expect(item).toHaveCount(1)
  await expect(item.locator('[lang="de"]')).toContainText(word)

  // Practice asks about the same word, from German or into German.
  await page.getByRole('button', { name: WORDS.practise }).click()
  await expect(checkButton(page)).toBeVisible()
  const asked = await questionOnScreen(page)
  expect(asked).toMatchObject({ node: VOCABULARY_NODE, word })
})

test('un-marking a topic takes its misses off the weak points', async ({ page }) => {
  await missOneQuestion(page)
  await openWeakPoints(page)
  await weakPointsOf(page, 'Fixture verbs').getByRole('link', { name: 'Fixture verbs' }).click()

  await page.getByRole('button', { name: 'Mark as not done' }).click()
  await page.getByRole('button', { name: 'Yes, mark as not done' }).click()
  await openWeakPoints(page)

  await expect(page.getByRole('main')).toContainText(WORDS.none)
})

test('the tree with weak points still has its one panel above the way, and no streak, points, reminder or goal', async ({
  page,
}) => {
  await missOneQuestion(page)
  await page.getByRole('link', { name: 'All topics' }).click()
  await expect(page.getByRole('region', { name: 'Your next topic' })).toHaveCount(1)

  // The page is reached by a link beside the links to the other pages. The tree itself says nothing of it.
  await expect(page.getByRole('banner').getByRole('link', { name: WORDS.link, exact: true })).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText(/weak/i)
  // "Weak points" is the name of that link; points to collect are another thing.
  await expect(page.locator('body')).not.toContainText(/streak|(?<!weak )points?\b|reminder|daily|goal|badge|\bxp\b/i)
})

test.describe('in Persian', () => {
  test.use({ firstLanguage: 'fa' })

  test('the weak-points page reads right to left, with the German left to right', async ({ page }) => {
    const missed = await missOneQuestion(page, 'grammar-001', PERSIAN)

    await openWeakPoints(page, 'نقطه‌ضعف‌ها', 'نقطه‌ضعف‌های شما')

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    const title = page.getByRole('heading', { level: 1 })
    expect(await title.evaluate((element) => getComputedStyle(element).direction)).toBe('rtl')
    expect(await readsLeftToRight(title)).toBe(false)
    // The topic's name is Persian, laid out from the right; the missed question under it is German.
    const group = weakPointsOf(page, 'فعل‌های آزمایشی')
    expect(await startsOnTheRight(group.getByRole('link'))).toBe(true)
    expect(await readsLeftToRight(group.getByRole('link'))).toBe(false)
    const german = group.getByRole('listitem').locator('[lang="de"]').first()
    await expect(german).toContainText(germanShown(missed)[0] ?? '')
    await expect(german).toHaveAttribute('dir', 'ltr')
    expect(await readsLeftToRight(german)).toBe(true)

    // Practice and its result are in Persian too.
    await page.getByRole('button', { name: 'تمرین نقطه‌ضعف‌ها' }).click()
    await expect(page.getByText(PERSIAN.questionOf(1, 1))).toBeVisible()
    expect(await answerAndGoOn(page, missed, 'right', PERSIAN)).toBe('result')
    const finished = page.getByRole('heading', { name: 'تمرین تمام شد' })
    await expect(finished).toBeVisible()
    expect(await readsLeftToRight(finished)).toBe(false)
    await expect(page.getByRole('main')).toContainText('۱ از ۱ سؤال در بار اول درست')
  })
})
