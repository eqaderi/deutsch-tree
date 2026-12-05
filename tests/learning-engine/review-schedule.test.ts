import { expect, test } from 'vitest'
import {
  missedQuestionEnteringReview,
  nodeCheckEnteringReview,
  REVIEW_SETTINGS,
  type Review,
  reviewed,
  wordsEnteringReview,
} from '../../src/learning-engine/index.ts'

const { gaps, gapAfterLastStep } = REVIEW_SETTINGS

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

test('the settings of spec #233: gaps of 1, 3, 7, 21 and 60 days, then every 120 days', () => {
  expect(gaps).toEqual([1, 3, 7, 21, 60])
  expect(gapAfterLastStep).toBe(120)
})

test('right at the first try moves one step on: the next gap is the next of the settings, in order', () => {
  const day = 100

  const second = reviewed(atFirstStep(day), 'right', day)
  const third = reviewed(second, 'right', second.due)

  expect(second).toEqual({ step: 1, due: day + (gaps[1] as number), last: 'right' })
  expect(third).toEqual({ step: 2, due: second.due + (gaps[2] as number), last: 'right' })
  expect(gapsWhenAlwaysRight(atFirstStep(day), gaps.length - 1)).toEqual(gaps.slice(1))
})

test('a miss moves it back to the first step, from any step: it is due the next day', () => {
  const day = 200
  const steps = [0, 1, 2, 3, 4, gaps.length]

  const afterMiss = steps.map((step) => reviewed({ step, due: day, last: 'right' }, 'miss', day))

  expect(afterMiss).toEqual(steps.map(() => ({ step: 0, due: day + 1, last: 'miss' })))
  expect(gaps[0]).toBe(1)
})

test('after a miss the steps start again: the next right answer brings the second gap', () => {
  const day = 200
  const missed = reviewed({ step: 3, due: day }, 'miss', day)

  expect(gapsWhenAlwaysRight(missed, 2)).toEqual([gaps[1], gaps[2]])
})

test('after the last step it is asked every 120 days, for as long as it is right', () => {
  const lastStep: Review = { step: gaps.length - 1, due: 300 }

  expect(gapsWhenAlwaysRight(lastStep, 3)).toEqual([gapAfterLastStep, gapAfterLastStep, gapAfterLastStep])
})

test('the next gap counts from the day of the answer: a late review costs nothing and saves nothing', () => {
  const dueDay = 400
  const aWeekLate = dueDay + 7

  expect(reviewed(atFirstStep(dueDay), 'right', aWeekLate).due).toBe(aWeekLate + 3)
})

test('when a vocabulary node is done, its missed words are due the next day and every other word in 3 days', () => {
  const day = 50
  const words = ['der Dank', 'danke', 'bitte', 'hallo', 'tschüss']
  // The round asked three of the five words; "danke" was missed, "bitte" was right only at the second try.
  const missed = ['danke', 'bitte']

  const reviews = wordsEnteringReview(words, missed, day)

  expect(Object.keys(reviews)).toEqual(words)
  expect(reviews.danke?.due).toBe(day + 1)
  expect(reviews.bitte?.due).toBe(day + 1)
  // Right at the first try, and never asked: the same day.
  expect(reviews['der Dank']?.due).toBe(day + 3)
  expect(reviews.hallo?.due).toBe(day + 3)
  expect(reviews.tschüss?.due).toBe(day + 3)
})

test('a word that entered review goes on through the gaps from where it entered', () => {
  const reviews = wordsEnteringReview(['danke', 'bitte'], ['danke'], 50)

  expect(gapsWhenAlwaysRight(reviews.danke as Review, 3)).toEqual([3, 7, 21])
  expect(gapsWhenAlwaysRight(reviews.bitte as Review, 3)).toEqual([7, 21, 60])
})

test('a word that enters review has no last result yet', () => {
  const reviews = wordsEnteringReview(['danke', 'bitte'], ['danke'], 50)

  expect(reviews.danke).not.toHaveProperty('last')
  expect(reviews.bitte).not.toHaveProperty('last')
})

test('a node check enters review when its node is done, first due in 3 days', () => {
  const day = 50

  const check = nodeCheckEnteringReview(day)

  expect(check.due).toBe(day + 3)
  expect(check.due).toBe(day + (gaps[REVIEW_SETTINGS.firstStepWhenNotMissed] as number))
  expect(gapsWhenAlwaysRight(check, 2)).toEqual([7, 21])
})

test('with other settings the schedule follows them: this is how the settings are tuned', () => {
  const tuned = { ...REVIEW_SETTINGS, gaps: [2, 5, 30], gapAfterLastStep: 90, firstStepWhenNotMissed: 2 }
  const day = 50

  const reviews = wordsEnteringReview(['danke', 'bitte'], ['danke'], day, tuned)
  const always = (review: Review, result: 'right' | 'miss') => reviewed(review, result, review.due, tuned)

  expect(reviews.danke?.due).toBe(day + 2)
  expect(reviews.bitte?.due).toBe(day + 30)
  expect(nodeCheckEnteringReview(day, tuned).due).toBe(day + 30)
  expect(missedQuestionEnteringReview(day, tuned).due).toBe(day + 2)
  const afterOne = always(reviews.bitte as Review, 'right')
  expect(afterOne.due - (reviews.bitte as Review).due).toBe(90)
  expect(always(afterOne, 'miss').due - afterOne.due).toBe(2)
})

test('a missed question enters review due the next day', () => {
  const day = 50

  const question = missedQuestionEnteringReview(day)

  expect(question).toEqual({ step: 0, due: day + 1 })
})
