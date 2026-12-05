/**
 * Helpers for journeys that begin with progress from earlier visits: done
 * topics, and things in review that are due. The progress is built with the
 * learning engine and written as the app itself writes a progress file, so a
 * journey says what the learner has done and not how it is saved.
 */
import type { Page } from '@playwright/test'
import { KEPT_ROUND_KEY, keptRoundText } from '../../src/app/roundInProgress.ts'
import { dayOf } from '../../src/app/today.ts'
import type { MadeQuestion, Question } from '../../src/content-model/index.ts'
import { poolOf } from '../../src/content-model/scoring.ts'
import {
  answerRound,
  applyAttempt,
  emptyProgress,
  enterReview,
  type Progress,
  type Review,
  type Round,
  reviewed,
  rightAnswer,
} from '../../src/learning-engine/index.ts'
import { exportProgress } from '../../src/progress-store/index.ts'
import { compiledFixture, fixturePool } from './taking-a-test.ts'

/**
 * Nine in the morning on the first day of a journey about review, and on
 * the days after it, on the learner's own clock. A journey sets the clock to
 * it (`page.clock.setFixedTime`), since review counts days.
 */
export const morningOf = (day: number) => new Date(2026, 11, 1 + day, 9, 0)

/** The tree's one panel above the way: the next topic, and today's practice while something is due. */
export const nextTopic = (page: Page) => page.getByRole('region', { name: 'Your next topic' })

/** The button of that panel that starts today's practice. */
export const startPractice = (page: Page, name = 'Start today’s practice') =>
  nextTopic(page).getByRole('link', { name, exact: true })

/** The result of a session of today's practice, and the way from it back to the tree. */
export const sessionResult = (page: Page) => page.getByRole('region', { name: 'Session finished' })
export const backToTree = (page: Page) => sessionResult(page).getByRole('link', { name: 'All topics' }).click()

/** Where the app keeps the progress in the browser. */
const STORAGE_KEY = 'deutsch-tree:progress'

/**
 * Progress of a learner who finished the round of each of these fixture
 * topics on `missedOn` and missed questions in it, which are due the day
 * after. `misses` gives, by topic, how many of its questions were missed.
 * Each topic is in review as a round leaves it: a grammar or phrases topic
 * with its check, first due some days after the misses.
 */
export async function progressWithMisses(missedOn: Date, misses: Record<string, number>): Promise<Progress> {
  let progress = emptyProgress()
  for (const [nodeId, count] of Object.entries(misses)) {
    const pool = await fixturePool(nodeId)
    const ids = [...pool.keys()].slice(0, count)
    if (ids.length < count) throw new Error(`${nodeId} has only ${ids.length} questions`)
    progress = applyAttempt(progress, nodeId, { passed: true })
    const day = dayOf(missedOn)
    const questions = Object.fromEntries(ids.map((id) => [id, reviewed({ step: 0, due: day }, 'miss', day)]))
    progress = { ...progress, review: { ...progress.review, [nodeId]: { questions } } }
    // The engine asks a pool only which questions it has, and whether they are about words.
    progress = enterReview(progress, nodeId, [...pool.values()] as unknown as Question[], day)
  }
  return progress
}

/**
 * Progress of a learner who finished each of these fixture topics, with
 * every answer right, and has passed some of its checks since: `passed`
 * gives, by topic, how many. The next check of each is due on `dueOn`.
 *
 * From its second check on a check asks a made question: after one passed
 * check a sentence to hear and type, after two a sentence to say in German.
 */
export async function progressWithChecks(dueOn: Date, passed: Record<string, number>): Promise<Progress> {
  let progress = emptyProgress()
  for (const [nodeId, checks] of Object.entries(passed)) {
    const pool = await fixturePool(nodeId)
    progress = applyAttempt(progress, nodeId, { passed: true })
    progress = enterReview(progress, nodeId, [...pool.values()] as unknown as Question[], 0)
    const ofNode = progress.review[nodeId]
    if (!ofNode?.check) throw new Error(`${nodeId} has no check`)
    // Each check is passed on the day it is due. Then the days are moved so that the next one is due on `dueOn`.
    let review: Review = ofNode.check.review
    for (let check = 0; check < checks; check += 1) review = reviewed(review, 'right', review.due)
    const moved = dayOf(dueOn) - review.due
    review = {
      ...review,
      due: review.due + moved,
      ...(review.lastOn === undefined ? {} : { lastOn: review.lastOn + moved }),
    }
    progress = {
      ...progress,
      review: { ...progress.review, [nodeId]: { ...ofNode, check: { ...ofNode.check, review } } },
    }
  }
  return progress
}

/** Opens the tree on this progress, as if earlier visits had saved it in this browser. */
export async function startWithProgress(page: Page, progress: Progress): Promise<void> {
  const { text } = exportProgress(progress, new Date(), 'Progress of a browser journey.')
  await startWithSaved(page, text)
}

/**
 * Progress as version 4 of the app saved it, before review existed: these
 * topics done, and nothing else. Written out as that version wrote it, never
 * by today's code.
 */
export function savedBeforeReview(done: string[]): string {
  const nodes = done.map((id) => `"${id}":{"done":true,"attempts":1}`).join(',')
  return `{"version":4,"nodes":{${nodes}},"officialExams":{},"mockExams":[],"voice":"kerstin"}`
}

/**
 * Opens the test of a fixture topic on a round that an earlier visit left
 * in the middle and kept on this device. The round asks the questions that
 * `asked` picks from the topic's pool and from its made questions (the
 * listening questions of a round), in that order, and the first of them
 * was answered right on that visit: the page opens on the second. So a
 * journey reaches the questions it is about without taking round after
 * round until the dice bring them.
 */
export async function startWithKeptRound(
  page: Page,
  nodeId: string,
  asked: (pool: Question[], made: MadeQuestion[]) => Array<Question | undefined>,
): Promise<void> {
  const { nodes, practice } = await compiledFixture()
  const node = nodes.find((one) => one.id === nodeId)
  const made = practice.find((one) => one.node === nodeId)?.questions ?? []
  const questions = asked(poolOf(node), made).map((question) => {
    if (!question) throw new Error(`${nodeId} has no such question`)
    return question
  })
  const [first] = questions
  if (!first) throw new Error('a kept round has a question that was answered')
  const round: Round = { of: 'node', questions, queue: questions.map((_, place) => place), answered: [] }
  const text = keptRoundText(nodeId, answerRound(round, rightAnswer(first)), true)
  await page.goto('./')
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEPT_ROUND_KEY, text] as const)
  await page.goto(`./#/node/${nodeId}/test`)
}

/** Opens the tree on text that an earlier visit, or an earlier version of the app, saved in this browser. */
export async function startWithSaved(page: Page, text: string): Promise<void> {
  await page.goto('./')
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [STORAGE_KEY, text] as const)
  await page.reload()
}
