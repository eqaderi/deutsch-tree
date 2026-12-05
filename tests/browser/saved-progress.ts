/**
 * Helpers for journeys that begin with progress from earlier visits: done
 * topics, and things in review that are due. The progress is built with the
 * learning engine and written as the app itself writes a progress file, so a
 * journey says what the learner has done and not how it is saved.
 */
import type { Page } from '@playwright/test'
import { dayOf } from '../../src/app/today.ts'
import {
  applyAttempt,
  emptyProgress,
  missedQuestionEnteringReview,
  type Progress,
  reviewed,
} from '../../src/learning-engine/index.ts'
import { exportProgress } from '../../src/progress-store/index.ts'
import { fixturePool } from './taking-a-test.ts'

/** Where the app keeps the progress in the browser. */
const STORAGE_KEY = 'deutsch-tree:progress'

/**
 * Progress of a learner who finished the round of each of these fixture
 * topics on `missedOn` and missed questions in it, which are due the day
 * after. `misses` gives, by topic, how many of its questions were missed.
 */
export async function progressWithMisses(missedOn: Date, misses: Record<string, number>): Promise<Progress> {
  let progress = emptyProgress()
  for (const [nodeId, count] of Object.entries(misses)) {
    const ids = [...(await fixturePool(nodeId)).keys()].slice(0, count)
    if (ids.length < count) throw new Error(`${nodeId} has only ${ids.length} questions`)
    progress = applyAttempt(progress, nodeId, { passed: true })
    const day = dayOf(missedOn)
    const questions = Object.fromEntries(
      ids.map((id) => [id, reviewed(missedQuestionEnteringReview(day), 'miss', day)]),
    )
    progress = { ...progress, review: { ...progress.review, [nodeId]: { questions } } }
  }
  return progress
}

/** Opens the tree on this progress, as if earlier visits had saved it in this browser. */
export async function startWithProgress(page: Page, progress: Progress): Promise<void> {
  const { text } = exportProgress(progress, new Date(), 'Progress of a browser journey.')
  await page.goto('./')
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [STORAGE_KEY, text] as const)
  await page.reload()
}
