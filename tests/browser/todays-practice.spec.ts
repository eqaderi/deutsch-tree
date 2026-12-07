import type { Page } from '@playwright/test'
import { dayOf } from '../../src/app/today.ts'
import { REVIEW_SETTINGS } from '../../src/learning-engine/index.ts'
import { readsLeftToRight } from './direction.ts'
import {
  backToTree,
  morningOf,
  nextTopic,
  progressWithMisses,
  sessionResult,
  startPractice,
  startWithProgress,
  startWithSaved,
} from './saved-progress.ts'
import {
  answerAndGoOn,
  checkAnswer,
  checkButton,
  ENGLISH,
  type FixtureQuestion,
  feedback,
  giveAnswer,
  goOn,
  PERSIAN,
  questionOnScreen,
  type TestWords,
  takeTest,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * Word review and today's practice: the words of a done vocabulary topic
 * come back on later days, and the tree's panel of the next topic offers one
 * short session of what is due.
 *
 * The journeys set the clock themselves, since review counts days.
 */
const VOCABULARY_NODE = 'vocabulary-fixture-home'

/** The words of today's practice, as far as the journeys need them. */
const WORDS = {
  title: 'Today’s practice',
  start: 'Start today’s practice',
  due: (count: number) => (count === 1 ? '1 question to repeat' : `${count} questions to repeat`),
  nothing: 'There is nothing to repeat today.',
  finished: 'Session finished',
  another: 'Another session',
  stillDue: (count: number) => `${count} more questions are there to repeat.`,
}

/**
 * Takes the round of the vocabulary topic and misses its first `count`
 * questions once each. Ends on the round's result. Returns the missed words.
 */
async function finishVocabularyMissing(page: Page, count: number, words: TestWords = ENGLISH): Promise<string[]> {
  const missed: string[] = []
  await page.goto(`./#/node/${VOCABULARY_NODE}/test`)
  await takeTest(
    page,
    (place, question) => {
      if (place > count) return 'right'
      // A word is asked in writing or by ear; a miss either way is a miss of the word.
      if (!('word' in question)) throw new Error('no word asked')
      missed.push(question.word)
      return 'wrong'
    },
    { node: VOCABULARY_NODE, words },
  )
  return missed
}

/** The word that the question on screen asks about. */
async function wordOnScreen(page: Page): Promise<FixtureQuestion & { word: string }> {
  const question = await questionOnScreen(page)
  if (!('word' in question)) throw new Error('no word is asked')
  return question
}

/** Comes back to the tree as on a later visit: the page is loaded again. */
async function openTree(page: Page): Promise<void> {
  await page.goto('./')
  await page.reload()
  await expect(nextTopic(page)).toBeVisible()
}

test('a learner finishes a vocabulary topic with one word missed; the next day the tree’s panel has one question, the session asks that word, and then nothing is due', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(0))
  const [missed] = await finishVocabularyMissing(page, 1)

  // On the day of the round nothing is due: the panel shows only the next topic.
  await page.getByRole('link', { name: 'All topics' }).click()
  await expect(nextTopic(page)).toContainText('Fixture verbs')
  await expect(nextTopic(page)).not.toContainText(WORDS.title)
  await expect(startPractice(page)).toHaveCount(0)

  // The next day the missed word is due. The other words, also those the round did not ask, come later.
  await page.clock.setFixedTime(morningOf(1))
  await openTree(page)
  await expect(nextTopic(page).getByRole('heading', { name: WORDS.title })).toBeVisible()
  await expect(nextTopic(page)).toContainText(WORDS.due(1))
  await expect(nextTopic(page)).toContainText('Fixture verbs')

  // The session asks as a round asks. A missed word comes back into German, with its article.
  await startPractice(page).click()
  await expect(page.getByRole('heading', { level: 1, name: WORDS.title })).toBeVisible()
  await expect(page.getByText(ENGLISH.questionOf(1, 1))).toBeVisible()
  const asked = await wordOnScreen(page)
  expect(asked).toMatchObject({ node: VOCABULARY_NODE, word: missed, type: 'word-for-meaning' })
  await giveAnswer(page, asked, 'right')
  await checkAnswer(page)
  await expect(feedback(page)).toContainText(ENGLISH.answerIsRight)
  expect(await goOn(page)).toBe('result')
  await expect(page.getByRole('heading', { name: WORDS.finished })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('1 of 1 right at the first try')

  // Nothing is due any more: the panel shows only the next topic, also after a reload.
  await backToTree(page)
  await expect(nextTopic(page)).toContainText('Fixture verbs')
  await expect(nextTopic(page)).not.toContainText(WORDS.title)
  await openTree(page)
  await expect(startPractice(page)).toHaveCount(0)

  // A week after the round the words that were not missed are due: thirteen of the fourteen.
  await page.clock.setFixedTime(morningOf(7))
  await openTree(page)
  await expect(nextTopic(page)).toContainText(WORDS.due(13))
})

test('a session that is stopped in the middle keeps what was answered: those words are not due again', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(0))
  const missed = await finishVocabularyMissing(page, 2)
  await page.clock.setFixedTime(morningOf(1))
  await openTree(page)
  await expect(nextTopic(page)).toContainText(WORDS.due(2))

  // One of the two is answered, and the learner leaves while the session asks the other.
  await startPractice(page).click()
  await expect(page.getByText(ENGLISH.questionOf(1, 2))).toBeVisible()
  const first = await wordOnScreen(page)
  expect(await answerAndGoOn(page, first, 'right')).toBe('question')
  await page.getByRole('banner').getByRole('link', { name: 'deutsch-tree', exact: true }).click()

  // The answered word is not due again, also after a reload. The other one still is.
  await expect(nextTopic(page)).toContainText(WORDS.due(1))
  await openTree(page)
  await expect(nextTopic(page)).toContainText(WORDS.due(1))
  await startPractice(page).click()
  await expect(page.getByText(ENGLISH.questionOf(1, 1))).toBeVisible()
  const second = await wordOnScreen(page)
  expect(second.word).not.toBe(first.word)
  expect([first.word, second.word].sort()).toEqual([...missed].sort())
  expect(await answerAndGoOn(page, second, 'right')).toBe('result')

  await backToTree(page)
  await expect(startPractice(page)).toHaveCount(0)
})

test('a word missed in a session is asked once more, and is due again the next day', async ({ page }) => {
  await page.clock.setFixedTime(morningOf(0))
  await finishVocabularyMissing(page, 1)
  await page.clock.setFixedTime(morningOf(1))
  await openTree(page)

  await startPractice(page).click()
  const asked = await wordOnScreen(page)
  expect(await answerAndGoOn(page, asked, 'wrong')).toBe('question')
  await expect(page.getByText(ENGLISH.askedAgain)).toBeVisible()
  expect(await answerAndGoOn(page, asked, 'right')).toBe('result')
  await expect(page.getByRole('main')).toContainText('0 of 1 right at the first try')

  // Right when it was asked once more does not undo the miss: nothing today, the word again tomorrow.
  await backToTree(page)
  await expect(startPractice(page)).toHaveCount(0)
  await page.clock.setFixedTime(morningOf(2))
  await openTree(page)
  await expect(nextTopic(page)).toContainText(WORDS.due(1))
})

test('the end of a session offers the next topic, and another session when more is due', async ({ page }) => {
  await page.clock.setFixedTime(morningOf(1))
  // Thirty-five questions missed the day before, in two done topics: more than one session holds.
  await startWithProgress(page, await progressWithMisses(morningOf(0), { 'grammar-001': 19, 'grammar-010': 16 }))
  await expect(nextTopic(page)).toContainText(WORDS.due(35))

  // A session is thirty questions, from both topics.
  await startPractice(page).click()
  await expect(page.getByText(ENGLISH.questionOf(1, 30))).toBeVisible()
  const first = await takeTest(page, () => 'right', { node: null })
  expect(first).toHaveLength(30)
  expect(new Set(first.map((question) => question.node))).toEqual(new Set(['grammar-001', 'grammar-010']))

  // Its end says what is still due, and offers another session and the next topic.
  const result = sessionResult(page)
  await expect(result).toContainText('30 of 30 right at the first try')
  await expect(result).toContainText(WORDS.stillDue(5))
  // Both topics of the first chapter are done, so the next topic is the chapter's conversation.
  await expect(result).toContainText('Fixture conversation with a new neighbour')
  await expect(result.getByRole('link', { name: 'Start', exact: true })).toHaveAttribute(
    'href',
    '#/node/conversation-fixture-basics',
  )

  // The other session takes the rest, and none of what was answered.
  await result.getByRole('button', { name: WORDS.another }).click()
  await expect(page.getByText(ENGLISH.questionOf(1, 5))).toBeVisible()
  const second = await takeTest(page, () => 'right', { node: null })
  expect(second).toHaveLength(5)
  const key = (question: FixtureQuestion) => `${question.node}/${question.id}`
  expect(second.map(key).filter((asked) => first.map(key).includes(asked))).toEqual([])

  // Nothing more is due: only the next topic is offered, and it leads to the topic's page.
  await expect(result).toContainText('5 of 5 right at the first try')
  await expect(result.getByRole('button', { name: WORDS.another })).toHaveCount(0)
  await expect(result).not.toContainText('more question')
  await result.getByRole('link', { name: 'Start', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture conversation with a new neighbour' })).toBeVisible()
})

test('after a week away the session is as short as on any day', async ({ page }) => {
  // A week after the checks of the two topics came due: they wait with the thirty-five missed questions.
  const { gaps, firstStepWhenNotMissed, questionsPerCheck } = REVIEW_SETTINGS
  await page.clock.setFixedTime(morningOf((gaps[firstStepWhenNotMissed] ?? 0) + 7))
  await startWithProgress(page, await progressWithMisses(morningOf(0), { 'grammar-001': 19, 'grammar-010': 16 }))

  await expect(nextTopic(page)).toContainText(WORDS.due(35 + 2 * questionsPerCheck))
  await startPractice(page).click()

  await expect(page.getByText(ENGLISH.questionOf(1, 30))).toBeVisible()
})

test('progress saved while review had a gap of 3 days: each word is due on the day that was saved, and comes back after today’s gaps', async ({
  page,
}) => {
  // As version 5 of the app saved it on day 0, never written by today's code. "Stuhl" was missed that day and is due
  // the next day; "Tisch" entered review that day and waits 3 days; "Lampe" was right two days before and waits 7.
  const day = dayOf(morningOf(0))
  const saved = `{"version":5,"nodes":{"${VOCABULARY_NODE}":{"done":true,"attempts":1}},"officialExams":{},"mockExams":[],"voice":"mia","review":{"${VOCABULARY_NODE}":{"words":{"Stuhl":[0,${day + 1},0,${day}],"Tisch":[1,${day + 3}],"Lampe":[2,${day + 5},1,${day - 2}]},"round":${day}}},"heard":[],"days":[]}`
  await page.clock.setFixedTime(morningOf(0))
  await startWithSaved(page, saved)
  await expect(nextTopic(page)).toBeVisible()
  await expect(startPractice(page)).toHaveCount(0)

  // Each word comes on its saved day, not earlier and not later.
  for (const [later, due] of [
    [1, 1],
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 3],
  ] as const) {
    await page.clock.setFixedTime(morningOf(later))
    await openTree(page)
    await expect(nextTopic(page)).toContainText(WORDS.due(due))
  }

  // All three are answered right on day 5.
  await startPractice(page).click()
  const asked = await takeTest(page, () => 'right', { node: VOCABULARY_NODE })
  expect(asked.map((question) => ('word' in question ? question.word : '')).sort()).toEqual(['Lampe', 'Stuhl', 'Tisch'])
  await backToTree(page)
  await expect(startPractice(page)).toHaveCount(0)

  // The missed word comes back after 7 days; the other two wait 21, and no word comes after 3.
  for (const [later, due] of [
    [8, 0],
    [11, 0],
    [12, 1],
    [25, 1],
    [26, 3],
  ] as const) {
    await page.clock.setFixedTime(morningOf(later))
    await openTree(page)
    if (due === 0) await expect(startPractice(page)).toHaveCount(0)
    else await expect(nextTopic(page)).toContainText(WORDS.due(due))
  }
})

test('today’s practice opened with nothing due says so and offers the next topic', async ({ page }) => {
  await page.goto('./#/practice')

  await expect(page.getByRole('heading', { level: 1, name: WORDS.title })).toBeVisible()
  await expect(page.getByRole('main')).toContainText(WORDS.nothing)
  await expect(checkButton(page)).toHaveCount(0)
  await expect(page.getByRole('main')).toContainText('Fixture verbs')
  await expect(page.getByRole('main').getByRole('link', { name: 'Start', exact: true })).toHaveAttribute(
    'href',
    '#/node/grammar-001',
  )
})

test('un-marking a vocabulary topic takes its words out of today’s practice', async ({ page }) => {
  await page.clock.setFixedTime(morningOf(0))
  await finishVocabularyMissing(page, 1)
  await page.clock.setFixedTime(morningOf(7))
  await openTree(page)
  await expect(nextTopic(page)).toContainText(WORDS.due(14))

  await page.goto(`./#/node/${VOCABULARY_NODE}`)
  await page.getByRole('button', { name: 'Mark as not done' }).click()
  await page.getByRole('button', { name: 'Yes, mark as not done' }).click()
  await openTree(page)

  await expect(nextTopic(page)).not.toContainText(WORDS.title)
  await expect(startPractice(page)).toHaveCount(0)
})

test('with something due the tree still has one panel above the way, and no streak, points, badge, reminder or goal', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(1))
  await startWithProgress(page, await progressWithMisses(morningOf(0), { 'grammar-001': 3 }))

  // Today's practice stands in the panel of the next topic, and nowhere else on the tree.
  await expect(nextTopic(page)).toHaveCount(1)
  await expect(nextTopic(page).getByRole('heading', { name: WORDS.title })).toBeVisible()
  await expect(startPractice(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: WORDS.title })).toHaveCount(1)
  // The only other panel of the tree with a name is the level's checkpoint, at the end of the way.
  await expect(page.getByRole('main').getByRole('region')).toHaveCount(2)
  await expect(page.getByRole('main').getByRole('region').last()).toHaveAccessibleName('A1 checkpoint')
  // "Weak points" is the name of a link on every page; points to collect are another thing.
  await expect(page.locator('body')).not.toContainText(/streak|(?<!weak )points?\b|reminder|daily|goal|badge|\bxp\b/i)

  // Neither does a session, nor its end.
  await startPractice(page).click()
  await expect(page.getByText(ENGLISH.questionOf(1, 3))).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/streak|(?<!weak )points?\b|reminder|daily|goal|badge|\bxp\b/i)
  await takeTest(page, () => 'right', { node: null })
  await expect(page.getByRole('heading', { name: WORDS.finished })).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/streak|(?<!weak )points?\b|reminder|daily|goal|badge|\bxp\b/i)
})

test.describe('in Persian', () => {
  test.use({ firstLanguage: 'fa' })

  test('the panel and the session read right to left, with the number in Persian digits', async ({ page }) => {
    await page.clock.setFixedTime(morningOf(1))
    await startWithProgress(page, await progressWithMisses(morningOf(0), { 'grammar-001': 2 }))

    const panel = page.getByRole('region', { name: 'موضوع بعدی' })
    await expect(panel.getByRole('heading', { name: 'تمرین امروز' })).toBeVisible()
    await expect(panel).toContainText('۲ سؤال برای مرور')
    expect(await readsLeftToRight(panel.getByRole('heading', { name: 'تمرین امروز' }))).toBe(false)

    await panel.getByRole('link', { name: 'شروع تمرین امروز' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'تمرین امروز' })).toBeVisible()
    await expect(page.getByText(PERSIAN.questionOf(1, 2))).toBeVisible()
    await takeTest(page, () => 'right', { node: null, words: PERSIAN })
    const finished = page.getByRole('heading', { name: 'این تمرین تمام شد' })
    await expect(finished).toBeVisible()
    expect(await readsLeftToRight(finished)).toBe(false)
    await expect(page.getByRole('main')).toContainText('۲ از ۲ سؤال در بار اول درست')
  })
})
