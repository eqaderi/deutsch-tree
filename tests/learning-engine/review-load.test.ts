/**
 * The simulation of the review load, on invented trees small enough to work
 * out by hand. Days are numbered from 1: the learner does the first nodes on
 * day 1. The real tree and its bound are in tests/real-content/review-load.test.ts.
 */
import { expect, test } from 'vitest'
import type { Random, ReviewSettings } from '../../src/learning-engine/index.ts'
import {
  type Learner,
  type ReviewLoad,
  type SimulatedNode,
  simulateReviewLoad,
} from '../../src/learning-engine/review-load.ts'
import { seededRandom } from './random.ts'

/**
 * The settings these tests run on, written out: the worked days below (4, 11, 32, 92) follow from them,
 * and must not move when the settings in force are tuned.
 */
const SETTINGS: ReviewSettings = {
  gaps: [1, 3, 7, 21, 60],
  gapAfterLastStep: 120,
  firstStepWhenNotMissed: 1,
  questionsPerCheck: 3,
  sessionSize: 30,
  olderNodesPerDay: 5,
}

/** The simulation on the settings of these tests, or on others. */
const simulate = (tree: readonly SimulatedNode[], learner: Learner, random: Random, settings = SETTINGS) =>
  simulateReviewLoad(tree, learner, random, settings)

const vocabulary = (words: number, roundSize = 15): SimulatedNode => ({ kind: 'vocabulary', words, roundSize })
const grammar = (roundSize = 10): SimulatedNode => ({ kind: 'grammar', roundSize })
const phrases = (roundSize = 10): SimulatedNode => ({ kind: 'phrases', roundSize })
const examPart: SimulatedNode = { kind: 'exam-part' }

/** A learner who never misses, at two nodes a day. */
const perfect = (days: number): Learner => ({ days, nodesPerDay: 2, missShare: 0 })
/** A learner who misses everything, always. */
const hopeless = (days: number): Learner => ({ days, nodesPerDay: 2, missShare: 1 })

/** The days that have questions due, as `{ day: questions }`. */
function daysWithQuestions(load: ReviewLoad): Record<number, number> {
  return Object.fromEntries(
    load.dueEachDay.flatMap((questions, index) => (questions > 0 ? [[index + 1, questions]] : [])),
  )
}

/** Randomness that answers "miss" for the first `misses` answers and "right" for all after them. */
function missingFirst(misses: number): Random {
  let asked = 0
  return () => {
    asked += 1
    return asked <= misses ? 0 : 0.999
  }
}

test('the words of a vocabulary node come back after 3, 7, 21 and 60 days when none is ever missed', () => {
  const load = simulate([vocabulary(10)], perfect(180), seededRandom(1))

  expect(load.dueEachDay).toHaveLength(180)
  expect(daysWithQuestions(load)).toEqual({ 4: 10, 11: 10, 32: 10, 92: 10 })
})

test('a grammar node and a phrases node come back as a node check of three questions', () => {
  const load = simulate([grammar(), phrases()], perfect(180), seededRandom(1))

  expect(daysWithQuestions(load)).toEqual({ 4: 6, 11: 6, 32: 6, 92: 6 })
})

test('the learner does two nodes a day, in the order of the tree', () => {
  const tree = [vocabulary(1), vocabulary(2), vocabulary(4), vocabulary(8), vocabulary(16)]

  const load = simulate(tree, perfect(10), seededRandom(1))

  expect(daysWithQuestions(load)).toEqual({ 4: 3, 5: 12, 6: 16 })
  expect(load.nodesDone).toBe(5)
})

test('an exam part is one of the two nodes of its day and puts nothing into review', () => {
  const tree = [examPart, vocabulary(5), examPart, examPart, vocabulary(7)]

  const load = simulate(tree, perfect(10), seededRandom(1))

  expect(daysWithQuestions(load)).toEqual({ 4: 5, 6: 7 })
})

test('the learner stops at the last day: nodes that were not reached are not done', () => {
  const tree = Array.from({ length: 50 }, () => vocabulary(1))

  const load = simulate(tree, perfect(3), seededRandom(1))

  expect(load.nodesDone).toBe(6)
  expect(load.dueEachDay).toEqual([0, 0, 0])
})

test('a word missed in the round is due the next day; a word the round did not ask is due in 3 days', () => {
  // The round asks 4 of the 10 words and all 4 are missed, then missed again at every review.
  const load = simulate([vocabulary(10, 4)], hopeless(6), seededRandom(1))

  expect(load.dueEachDay).toEqual([0, 4, 4, 10, 10, 10])
})

test('a question missed in the round is due the next day, beside the node check', () => {
  // All 10 questions of the round are missed; the node check comes on day 4 and is missed too.
  const load = simulate([grammar(10)], hopeless(6), seededRandom(1))

  expect(load.dueEachDay).toEqual([0, 10, 10, 13, 13, 13])
})

test('a missed question leaves review once it was answered right on two days', () => {
  // The one question of the round is missed; every answer after it is right.
  const load = simulate([grammar(1)], { days: 180, nodesPerDay: 2, missShare: 0.5 }, missingFirst(1))

  // The missed question on days 2 and 5, then never again; the node check as always.
  expect(daysWithQuestions(load)).toEqual({ 2: 1, 4: 3, 5: 1, 11: 3, 32: 3, 92: 3 })
})

test('a node check with one question missed goes back to the first step', () => {
  // A round without questions; the first answer of the first node check is missed, all others are right.
  const load = simulate([grammar(0)], { days: 40, nodesPerDay: 2, missShare: 0.5 }, missingFirst(1))

  // Day 4: the check, missed. Day 5: again, right. Then 3, 7 and 21 days later.
  expect(daysWithQuestions(load)).toEqual({ 4: 3, 5: 3, 8: 3, 15: 3, 36: 3 })
})

test('it reports the average, the highest day and the average of each month of 30 days', () => {
  const load = simulate([vocabulary(30)], perfect(60), seededRandom(1))

  // 30 words on days 4, 11 and 32.
  expect(load.average).toBe(90 / 60)
  expect(load.highest).toEqual({ day: 4, questions: 30 })
  expect(load.monthly).toEqual([2, 1])
})

test('it reports how much of the average is words, node checks and missed questions', () => {
  const perfectLoad = simulate([vocabulary(10), grammar()], perfect(180), seededRandom(1))
  const hopelessLoad = simulate([grammar(10)], hopeless(6), seededRandom(1))

  // Four reviews of 10 words and four node checks in 180 days.
  expect(perfectLoad.averageOf).toEqual({ word: 40 / 180, 'node-check': 12 / 180, 'missed-question': 0 })
  // Ten missed questions on five days, and the node check on three.
  expect(hopelessLoad.averageOf).toEqual({ word: 0, 'node-check': 9 / 6, 'missed-question': 50 / 6 })
})

test('the share of misses is the share of answers that are missed', () => {
  const tree = Array.from({ length: 40 }, () => vocabulary(25))

  const load = simulate(tree, { days: 60, nodesPerDay: 2, missShare: 0.2 }, seededRandom(4))

  expect(load.missed / load.answered).toBeGreaterThan(0.18)
  expect(load.missed / load.answered).toBeLessThan(0.22)
})

test('more misses bring more questions', () => {
  const tree = Array.from({ length: 40 }, () => vocabulary(25))
  const averageAt = (missShare: number) =>
    simulate(tree, { days: 60, nodesPerDay: 2, missShare }, seededRandom(4)).average

  expect(averageAt(0.1)).toBeGreaterThan(averageAt(0))
  expect(averageAt(0.3)).toBeGreaterThan(averageAt(0.1))
})

test('the same randomness gives the same numbers', () => {
  const tree = [vocabulary(25), grammar(), vocabulary(30), phrases()]
  const learner = { days: 30, nodesPerDay: 2, missShare: 0.3 }

  expect(simulate(tree, learner, seededRandom(9))).toEqual(simulate(tree, learner, seededRandom(9)))
})

test('a learner who answers everything that is due has nothing left over', () => {
  const load = simulate([vocabulary(100)], perfect(10), seededRandom(1))

  expect(daysWithQuestions(load)).toEqual({ 4: 100 })
  expect(load.answeredEachDay).toEqual(load.dueEachDay)
  expect(load.leftOverAtTheEnd).toBe(0)
})

test('with one session a day, what does not fit stays due on the next day', () => {
  const load = simulate([vocabulary(100)], { ...perfect(8), sessionsPerDay: 1 }, seededRandom(1))

  // 100 words due on day 4, and 30 answered a day.
  expect(load.dueEachDay).toEqual([0, 0, 0, 100, 70, 40, 10, 0])
  expect(load.answeredEachDay).toEqual([0, 0, 0, 30, 30, 30, 10, 0])
  expect(load.leftOverAtTheEnd).toBe(0)
})

test('with one session a day, the simulation tells how much is still due after the last day', () => {
  const load = simulate([vocabulary(100)], { ...perfect(5), sessionsPerDay: 1 }, seededRandom(1))

  expect(load.leftOverAtTheEnd).toBe(40)
})

test('the simulation follows the settings it is given', () => {
  const settings = {
    gaps: [2, 5],
    gapAfterLastStep: 10,
    firstStepWhenNotMissed: 0,
    questionsPerCheck: 4,
    sessionSize: 30,
    olderNodesPerDay: 5,
  }

  const load = simulate([grammar()], perfect(30), seededRandom(1), settings)

  expect(daysWithQuestions(load)).toEqual({ 3: 4, 8: 4, 18: 4, 28: 4 })
})
