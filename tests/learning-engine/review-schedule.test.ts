/**
 * The review schedule: steps, gaps, and how a thing enters review.
 *
 * The first three tests state the numbers in force, with the days worked out. Every other test
 * reads them from `REVIEW_SETTINGS`, so tuning a setting changes those three.
 */
import { expect, test } from 'vitest'
import {
  answeredOutOfTurn,
  isWeakPoint,
  nodeCheckEnteringReview,
  REVIEW_SETTINGS,
  type Review,
  reviewed,
} from '../../src/learning-engine/index.ts'

const { gaps, gapAfterLastStep, firstStepWhenNotMissed } = REVIEW_SETTINGS

/** The gap of a step of the settings. */
const gap = (step: number) => gaps[step] as number
/** The days until a missed thing is asked again, and until the first review of a thing that was not missed. */
const AFTER_A_MISS = gap(0)
const WHEN_NOT_MISSED = gap(firstStepWhenNotMissed)

/** Something at the first step of review, due on `due`. */
const atFirstStep = (due: number): Review => ({ step: 0, due })

/** The days from each review to the next, for something answered right at the first try every time, from `start` on. */
function gapsWhenAlwaysRight(start: Review, reviews: number): number[] {
  const days: number[] = []
  let review = start
  for (let asked = 0; asked < reviews; asked += 1) {
    const day = review.due
    review = reviewed(review, 'right', day)
    days.push(review.due - day)
  }
  return days
}

test('the settings in force: gaps of 1, 7, 21 and 60 days, then every 120 days', () => {
  // Spec #233 was written with a gap of 3 days after the first; it was taken out on 2026-12-07, because the
  // review load was over its bound with it (tests/real-content/review-load.test.ts).
  expect(gaps).toEqual([1, 7, 21, 60])
  expect(gapAfterLastStep).toBe(120)
  // A missed thing is due the next day; a thing that was not missed is first due in 7 days.
  expect(AFTER_A_MISS).toBe(1)
  expect(WHEN_NOT_MISSED).toBe(7)
})

test('a thing answered right every time, on its day, comes back after 1, 7, 21 and 60 days, then every 120', () => {
  const missedOn = 100
  const days: number[] = []
  let review = answeredOutOfTurn(undefined, 'miss', missedOn) as Review
  for (let asked = 0; asked < 6; asked += 1) {
    days.push(review.due)
    review = reviewed(review, 'right', review.due)
  }

  expect(days).toEqual([101, 108, 129, 189, 309, 429])
})

test('a thing that was not missed comes back after 7, 21 and 60 days, then every 120; a miss on the way starts at 1 again', () => {
  const doneOn = 100
  const first = nodeCheckEnteringReview(doneOn)
  const second = reviewed(first, 'right', first.due)
  const third = reviewed(second, 'right', second.due)
  const fourth = reviewed(third, 'right', third.due)
  const fifth = reviewed(fourth, 'right', fourth.due)

  expect([first, second, third, fourth, fifth].map((review) => review.due)).toEqual([107, 128, 188, 308, 428])

  const missed = reviewed(third, 'miss', third.due)
  const rightAgain = reviewed(missed, 'right', missed.due)
  expect([missed.due, rightAgain.due]).toEqual([189, 196])
})

test('right at the first try moves one step on: the next gap is the next of the settings, in order', () => {
  const day = 100

  const second = reviewed(atFirstStep(day), 'right', day)
  const third = reviewed(second, 'right', second.due)

  expect(second).toEqual({ step: 1, due: day + gap(1), last: 'right', lastOn: day })
  expect(third).toEqual({ step: 2, due: second.due + gap(2), last: 'right', lastOn: second.due })
  expect(gapsWhenAlwaysRight(atFirstStep(day), gaps.length - 1)).toEqual(gaps.slice(1))
})

test('a miss moves it back to the first step, from any step: it is due the next day', () => {
  const day = 200
  const steps = [...gaps.keys(), gaps.length]

  const afterMiss = steps.map((step) => reviewed({ step, due: day, last: 'right' }, 'miss', day))

  expect(afterMiss).toEqual(steps.map(() => ({ step: 0, due: day + AFTER_A_MISS, last: 'miss', lastOn: day })))
})

test('after a miss the steps start again: the next right answers bring the gaps from the second on', () => {
  const day = 200
  const missed = reviewed({ step: gaps.length - 1, due: day }, 'miss', day)

  expect(gapsWhenAlwaysRight(missed, 2)).toEqual([gap(1), gap(2)])
})

test('after the last step it is asked every 120 days, for as long as it is right', () => {
  const lastStep: Review = { step: gaps.length - 1, due: 300 }

  expect(gapsWhenAlwaysRight(lastStep, 3)).toEqual([gapAfterLastStep, gapAfterLastStep, gapAfterLastStep])
})

test('the next gap counts from the day of the answer: a late review costs nothing and saves nothing', () => {
  const dueDay = 400
  const aWeekLate = dueDay + 7

  expect(reviewed(atFirstStep(dueDay), 'right', aWeekLate).due).toBe(aWeekLate + gap(1))
})

test('when a node is done, what its round missed is due the next day and everything else in 7 days', () => {
  const day = 50

  // A word or a question that the round missed, or got right only at the second try, enters with its miss.
  const missed = answeredOutOfTurn(undefined, 'miss', day)
  // A word that was right at the first try or never asked, and the check of a grammar or phrases node.
  const notMissed = nodeCheckEnteringReview(day)

  expect(missed).toEqual({ step: 0, due: day + AFTER_A_MISS, last: 'miss', lastOn: day })
  expect(notMissed).toEqual({ step: firstStepWhenNotMissed, due: day + WHEN_NOT_MISSED })
})

test('a thing that entered review goes on through the gaps from where it entered', () => {
  const missed = answeredOutOfTurn(undefined, 'miss', 50) as Review
  const notMissed = nodeCheckEnteringReview(50)

  expect(gapsWhenAlwaysRight(missed, 2)).toEqual([gap(1), gap(2)])
  expect(gapsWhenAlwaysRight(notMissed, 2)).toEqual([gap(firstStepWhenNotMissed + 1), gap(firstStepWhenNotMissed + 2)])
})

test('what enters review without a miss has no last result yet, and is no weak point; a miss is one from the start', () => {
  const notMissed = nodeCheckEnteringReview(50)

  expect(notMissed).not.toHaveProperty('last')
  expect(isWeakPoint(notMissed)).toBe(false)
  expect(isWeakPoint(answeredOutOfTurn(undefined, 'miss', 50) as Review)).toBe(true)
})

test('with other settings the schedule follows them: this is how the settings are tuned', () => {
  const tuned = { ...REVIEW_SETTINGS, gaps: [2, 5, 30], gapAfterLastStep: 90, firstStepWhenNotMissed: 2 }
  const day = 50

  const missed = answeredOutOfTurn(undefined, 'miss', day, tuned) as Review
  const notMissed = nodeCheckEnteringReview(day, tuned)
  const always = (review: Review, result: 'right' | 'miss') => reviewed(review, result, review.due, tuned)

  expect(missed.due).toBe(day + 2)
  expect(notMissed.due).toBe(day + 30)
  const afterOne = always(notMissed, 'right')
  expect(afterOne.due - notMissed.due).toBe(90)
  expect(always(afterOne, 'miss').due - afterOne.due).toBe(2)
})
