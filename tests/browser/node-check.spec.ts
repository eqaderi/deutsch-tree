import type { Page } from '@playwright/test'
import { REVIEW_SETTINGS } from '../../src/learning-engine/index.ts'
import { savedBeforeReview, startWithSaved } from './saved-progress.ts'
import { ENGLISH, type FixtureQuestion, takeTest } from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * Node checks: a done grammar or phrases topic comes back in today's
 * practice as three of its questions; a topic whose checks keep being missed
 * is marked on the tree; and topics done before review existed come in a few
 * a day.
 *
 * The journeys set the clock themselves, since review counts days, and read
 * the gaps from the settings, so that they hold when the gaps are tuned.
 */
const NODE = 'grammar-001'
const TITLE = 'Fixture verbs'

const { gaps, firstStepWhenNotMissed, questionsPerCheck, olderNodesPerDay } = REVIEW_SETTINGS

/** The days until a missed thing is due, until a check is first due, and from a first passed check to the next. */
const SOON = gaps[0] ?? 0
const FIRST_CHECK = gaps[firstStepWhenNotMissed] ?? 0
const NEXT_CHECK = gaps[firstStepWhenNotMissed + 1] ?? 0

/** Nine in the morning on the first day of the journeys, and on the days after it, on the learner's own clock. */
const morningOf = (day: number) => new Date(2026, 11, 1 + day, 9, 0)

const WORDS = {
  title: 'Today’s practice',
  start: 'Start today’s practice',
  due: (count: number) => (count === 1 ? '1 question to repeat' : `${count} questions to repeat`),
  finished: 'Session finished',
  look: 'Needs another look',
  rightAtFirstTry: (right: number, total: number) => `${right} of ${total} right at the first try`,
}

/** The tree's one panel above the way: the next topic, and today's practice while something is due. */
const nextTopic = (page: Page) => page.getByRole('region', { name: 'Your next topic' })
const startPractice = (page: Page) => nextTopic(page).getByRole('link', { name: WORDS.start, exact: true })

/** The result of a session, and the way from it back to the tree. */
const sessionResult = (page: Page) => page.getByRole('region', { name: WORDS.finished })
const backToTree = (page: Page) => sessionResult(page).getByRole('link', { name: 'All topics' }).click()

/** The row of a topic in the tree, and in it the link to the topic's page. */
const row = (page: Page, title: string) =>
  page.getByRole('main').getByRole('group').getByRole('listitem').filter({ hasText: title })
const topicLink = (page: Page, title: string) => row(page, title).getByRole('link', { name: new RegExp(title) })

const levelOnStrip = (page: Page, level: string) =>
  page.getByRole('navigation', { name: 'Levels' }).getByRole('link', { name: new RegExp(level) })

/** Comes back to the tree on the morning of `day`, as on a later visit: the page is loaded again. */
async function openTreeOn(page: Page, day: number): Promise<void> {
  await page.clock.setFixedTime(morningOf(day))
  await page.goto('./')
  await page.reload()
  await expect(nextTopic(page)).toBeVisible()
}

/** Takes the round of the grammar topic with every answer right, and goes back to the tree. Returns its questions. */
async function finishTheTopic(page: Page): Promise<FixtureQuestion[]> {
  await page.goto(`./#/node/${NODE}/test`)
  const asked = await takeTest(page, () => 'right')
  await page.getByRole('link', { name: 'All topics' }).click()
  await expect(topicLink(page, TITLE)).toContainText('Done')
  return asked
}

/**
 * Starts today's practice from the tree, which says that `due` questions
 * are there, and takes the session to its result, every question answered
 * `how` the first time it is asked. Returns the questions of the session.
 */
async function takeSession(page: Page, due: number, how: 'right' | 'wrong'): Promise<FixtureQuestion[]> {
  await expect(nextTopic(page)).toContainText(WORDS.due(due))
  await startPractice(page).click()
  await expect(page.getByText(ENGLISH.questionOf(1, due))).toBeVisible()
  const asked = await takeTest(page, () => how, { node: null })
  await expect(sessionResult(page)).toContainText(WORDS.rightAtFirstTry(how === 'right' ? due : 0, due))
  return asked
}

const ids = (questions: FixtureQuestion[]) => questions.map((question) => question.id)

test('a learner finishes a grammar topic; some days later today’s practice asks three of its questions, and after that again after a longer time', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(0))
  const inRound = await finishTheTopic(page)
  await expect(nextTopic(page)).not.toContainText(WORDS.title)

  // The day before the check is due, nothing is: the panel shows only the next topic.
  await openTreeOn(page, FIRST_CHECK - 1)
  await expect(startPractice(page)).toHaveCount(0)

  // On its day the check is three questions of the topic. It takes the ones the round did not ask.
  await openTreeOn(page, FIRST_CHECK)
  await expect(nextTopic(page).getByRole('heading', { name: WORDS.title })).toBeVisible()
  const asked = await takeSession(page, questionsPerCheck, 'right')
  expect(asked.map((question) => question.node)).toEqual(Array.from({ length: questionsPerCheck }, () => NODE))
  expect(new Set(ids(asked)).size).toBe(questionsPerCheck)
  expect(ids(asked).filter((id) => ids(inRound).includes(id))).toEqual([])

  // All three were right: nothing is due any more, and the check comes back after the next, longer gap.
  await backToTree(page)
  await expect(startPractice(page)).toHaveCount(0)
  await openTreeOn(page, FIRST_CHECK + NEXT_CHECK - 1)
  await expect(startPractice(page)).toHaveCount(0)
  await openTreeOn(page, FIRST_CHECK + NEXT_CHECK)
  await expect(nextTopic(page)).toContainText(WORDS.due(questionsPerCheck))
})

test('a topic whose check is missed twice in a row needs another look on the tree, with a link to its page; it is still done, and loses the mark after a passed check', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(0))
  await finishTheTopic(page)

  // The first check: every question is missed. One missed check is no mark yet.
  await openTreeOn(page, FIRST_CHECK)
  await takeSession(page, questionsPerCheck, 'wrong')
  await backToTree(page)
  await expect(topicLink(page, TITLE)).toContainText('Done')
  await expect(page.getByRole('main')).not.toContainText(WORDS.look)

  // The next day the check is due again, with the three missed questions. It is missed again.
  await openTreeOn(page, FIRST_CHECK + SOON)
  await takeSession(page, 2 * questionsPerCheck, 'wrong')
  await backToTree(page)

  // The topic is marked, in the link to its page, and it is still done. A reload changes nothing.
  for (const visit of ['after the session', 'after a reload']) {
    if (visit === 'after a reload') await page.reload()
    await expect(topicLink(page, TITLE)).toContainText(WORDS.look)
    await expect(topicLink(page, TITLE)).toContainText('Done')
    await expect(topicLink(page, TITLE)).toHaveAttribute('href', `#/node/${NODE}`)
    await expect(levelOnStrip(page, 'A1')).toContainText('1 done')
  }
  await expect(page.getByRole('main').getByText(WORDS.look)).toHaveCount(1)
  await topicLink(page, TITLE).click()
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()

  // The day after, the check and the six missed questions are due. All are answered right: the mark goes.
  await openTreeOn(page, FIRST_CHECK + 2 * SOON)
  await takeSession(page, 3 * questionsPerCheck, 'right')
  await backToTree(page)
  await expect(topicLink(page, TITLE)).toContainText('Done')
  await expect(page.getByRole('main')).not.toContainText(WORDS.look)
  await page.reload()
  await expect(topicLink(page, TITLE)).toContainText('Done')
  await expect(page.getByRole('main')).not.toContainText(WORDS.look)
})

test('progress saved before review existed keeps its done topics, and only some of them are due on the first day', async ({
  page,
}) => {
  // The seven fixture topics with a pool, in curriculum order, and how many questions each brings: its check, or its words.
  const done: Array<[id: string, questions: number]> = [
    ['grammar-001', questionsPerCheck],
    ['grammar-010', questionsPerCheck],
    ['vocabulary-fixture-home', 14],
    ['grammar-101', questionsPerCheck],
    ['grammar-102', questionsPerCheck],
    ['grammar-103', questionsPerCheck],
    ['phrases-greeting', questionsPerCheck],
  ]
  const firstDay = done.slice(0, olderNodesPerDay)
  const secondDay = done.slice(olderNodesPerDay)
  expect(secondDay.length).toBeGreaterThan(0)
  const questionsOf = (topics: typeof done) => topics.reduce((sum, [, questions]) => sum + questions, 0)
  const topicsOf = (questions: FixtureQuestion[]) => [...new Set(questions.map((question) => question.node))].sort()

  // Saved by version 4 of the app, in another order than the curriculum's, with an exam part that was passed.
  await page.clock.setFixedTime(morningOf(0))
  await startWithSaved(page, savedBeforeReview([...done.map(([id]) => id).toReversed(), 'exam-lesen-1']))

  // Every topic is still done.
  await expect(levelOnStrip(page, 'A1')).toContainText('3 done')
  await expect(levelOnStrip(page, 'A2')).toContainText('3 done')
  await expect(levelOnStrip(page, 'B1')).toContainText('1 done')
  await expect(levelOnStrip(page, 'B2')).toContainText('1 done')

  // The first five in curriculum order are due today, and no more of them after a reload.
  await expect(nextTopic(page)).toContainText(WORDS.due(questionsOf(firstDay)))
  await page.reload()
  await expect(nextTopic(page)).toContainText(WORDS.due(questionsOf(firstDay)))
  const today = await takeSession(page, questionsOf(firstDay), 'right')
  expect(topicsOf(today)).toEqual(firstDay.map(([id]) => id).sort())
  await backToTree(page)
  await expect(startPractice(page)).toHaveCount(0)

  // The next day the others come in, also when the learner opens today's practice itself and not the tree.
  await page.clock.setFixedTime(morningOf(1))
  await page.goto('./#/practice')
  await page.reload()
  await expect(page.getByText(ENGLISH.questionOf(1, questionsOf(secondDay)))).toBeVisible()
  const nextDay = await takeTest(page, () => 'right', { node: null })
  expect(topicsOf(nextDay)).toEqual(secondDay.map(([id]) => id).sort())
  await backToTree(page)

  // Then every topic is in, and the exam part never comes.
  await openTreeOn(page, 2)
  await expect(startPractice(page)).toHaveCount(0)
  await expect(levelOnStrip(page, 'A1')).toContainText('3 done')
})
