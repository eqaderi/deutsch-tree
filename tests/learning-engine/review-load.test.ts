/**
 * The simulation of the review load, on invented trees small enough to work
 * out by hand. Days are numbered from 1: the learner does the first nodes on
 * day 1. The real tree and its bound are in tests/real-content/review-load.test.ts.
 *
 * The simulation drives the learning engine, so what is worked out here is
 * what the app does: a question missed in a round or inside a node check is
 * a missed question of its own, and a miss starts its count of right days
 * again.
 */
import { expect, test } from 'vitest'
import type { Random, ReviewSettings } from '../../src/learning-engine/index.ts'
import {
  formatConversationsBeside,
  formatReviewLoad,
  type Learner,
  type ReviewLoad,
  type SimulatedNode,
  simulateReviewLoad,
} from '../../src/learning-engine/review-load.ts'
import { seededRandom } from './random.ts'

/**
 * The settings these tests run on, written out: the worked days below (8, 29, 89) follow from them,
 * and must not move when the settings in force are tuned. They are the settings in force since 2026-12-07.
 */
const SETTINGS: ReviewSettings = {
  gaps: [1, 7, 21, 60],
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
/** A grammar or phrases node whose round asks `roundSize` of the `questions` of its pool: all of them, unless a test says otherwise. */
const grammar = (roundSize = 10, questions = roundSize): SimulatedNode => ({ kind: 'grammar', questions, roundSize })
const phrases = (roundSize = 10, questions = roundSize): SimulatedNode => ({ kind: 'phrases', questions, roundSize })
const examPart: SimulatedNode = { kind: 'exam-part' }
const conversation: SimulatedNode = { kind: 'conversation' }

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

/**
 * Randomness that says "miss" for these answers and "right" for all others.
 * The answers are counted from 1 in the order the learner gives them: on
 * each day the sessions, then the rounds of the new nodes. An answer to a
 * question that comes back is not counted: it is always right.
 */
function missingAt(...answers: number[]): Random {
  let asked = 0
  return () => {
    asked += 1
    return answers.includes(asked) ? 0 : 0.999
  }
}

/** A learner whose misses the randomness of a test decides, answer by answer. */
const asTold = (days: number): Learner => ({ days, nodesPerDay: 2, missShare: 0.5 })

test('the words of a vocabulary node come back after 7, 21 and 60 days when none is ever missed', () => {
  const load = simulate([vocabulary(10)], perfect(180), seededRandom(1))

  expect(load.dueEachDay).toHaveLength(180)
  // The next time would be 120 days on, on day 209.
  expect(daysWithQuestions(load)).toEqual({ 8: 10, 29: 10, 89: 10 })
})

test('a grammar node and a phrases node come back as a node check of three questions', () => {
  const load = simulate([grammar(), phrases()], perfect(180), seededRandom(1))

  expect(daysWithQuestions(load)).toEqual({ 8: 6, 29: 6, 89: 6 })
})

test('the learner does two nodes a day, in the order of the tree', () => {
  const tree = [vocabulary(1), vocabulary(2), vocabulary(4), vocabulary(8), vocabulary(16)]

  const load = simulate(tree, perfect(10), seededRandom(1))

  expect(daysWithQuestions(load)).toEqual({ 8: 3, 9: 12, 10: 16 })
  expect(load.nodesDone).toBe(5)
})

test('an exam part is one of the two nodes of its day and puts nothing into review', () => {
  const tree = [examPart, vocabulary(5), examPart, examPart, vocabulary(7)]

  const load = simulate(tree, perfect(10), seededRandom(1))

  expect(daysWithQuestions(load)).toEqual({ 8: 5, 10: 7 })
})

test('a conversation is one of the two nodes of its day and comes back as a node check of three questions', () => {
  const tree = [conversation, examPart, conversation, vocabulary(5)]

  const load = simulate(tree, perfect(180), seededRandom(1))

  // The first conversation on day 1; the second one and the five words on day 2.
  expect(daysWithQuestions(load)).toEqual({ 8: 3, 9: 8, 29: 3, 30: 8, 89: 3, 90: 8 })
  expect(load.nodesDone).toBe(4)
  expect(load.averageOf).toEqual({ word: 15 / 180, 'node-check': 18 / 180, 'missed-question': 0 })
})

test('a missed line puts the check of its conversation back to the first step, and is no missed question', () => {
  // The first answer of the first check is missed, all others are right.
  const load = simulate([conversation], asTold(40), missingAt(1))

  // Day 8: the check, missed. Day 9: the check again, right. Then the check 7 and 21 days later.
  expect(daysWithQuestions(load)).toEqual({ 8: 3, 9: 3, 16: 3, 37: 3 })
  expect(load.averageOf).toEqual({ word: 0, 'node-check': 12 / 40, 'missed-question': 0 })
  expect(load.answered).toBe(12)
  expect(load.missed).toBe(1)
})

test('a learner who does the conversations beside the nodes of the day does a conversation on the day its chapter ends', () => {
  const tree = [grammar(), grammar(), conversation, vocabulary(5), conversation, conversation, grammar()]

  const amongTheNodes = simulate(tree, perfect(10), seededRandom(1))
  const beside = simulate(tree, { ...perfect(10), conversationsBeside: true }, seededRandom(1))

  // Two nodes a day, a conversation being one: the two grammar nodes, then the conversation and the words,
  // then two conversations. Each day's nodes come back a week later.
  expect(amongTheNodes.dueEachDay.slice(7)).toEqual([6, 8, 6])
  expect(amongTheNodes.nodesDone).toBe(7)
  // Beside them: day 1 has the two grammar nodes and the conversation that follows them; day 2 the words,
  // the two conversations after them and the last grammar node.
  expect(beside.dueEachDay.slice(7)).toEqual([9, 14, 0])
  expect(beside.nodesDone).toBe(7)
  expect(beside.conversations.done).toBe(3)
})

test('it reports how many conversations the learner did, and how much of the average their checks bring', () => {
  // Day 1: a conversation and a grammar node. Day 2: the same; the last conversation is not reached.
  const short = simulate([conversation, grammar(), conversation, grammar(), conversation], perfect(2), seededRandom(1))
  expect(short.conversations).toEqual({ done: 2, average: 0 })

  const longer = simulate([conversation, grammar(), conversation, grammar()], perfect(180), seededRandom(1))
  // Three checks of each of the four nodes in 180 days: two of them are conversations.
  expect(longer.averageOf['node-check']).toBe(36 / 180)
  expect(longer.conversations).toEqual({ done: 2, average: 18 / 180 })
  // A tree without a conversation has none to report.
  expect(simulate([grammar(), vocabulary(5)], perfect(30), seededRandom(1)).conversations).toEqual({
    done: 0,
    average: 0,
  })
  expect(formatReviewLoad(longer, perfect(180), SETTINGS)).toContain('Nodes done: 4, 2 of them conversations')
  expect(formatReviewLoad(longer, perfect(180), SETTINGS)).toContain('node checks 0.2 (0.1 of that from conversations)')
})

test('the learner stops at the last day: nodes that were not reached are not done', () => {
  const tree = Array.from({ length: 50 }, () => vocabulary(1))

  const load = simulate(tree, perfect(3), seededRandom(1))

  expect(load.nodesDone).toBe(6)
  expect(load.dueEachDay).toEqual([0, 0, 0])
})

test('a word missed in the round is due the next day; a word the round did not ask is due in 7 days', () => {
  // The round asks 4 of the 10 words and all 4 are missed, then missed again at every review.
  const load = simulate([vocabulary(10, 4)], hopeless(9), seededRandom(1))

  expect(load.dueEachDay).toEqual([0, 4, 4, 4, 4, 4, 4, 10, 10])
})

test('a question missed in the round is due the next day, beside the node check', () => {
  // All 10 questions of the round are missed; the node check comes on day 8 and is missed too.
  const load = simulate([grammar(10)], hopeless(9), seededRandom(1))

  expect(load.dueEachDay).toEqual([0, 10, 10, 10, 10, 10, 10, 13, 13])
})

test('a missed question leaves review once it was answered right on two days', () => {
  // The one question of the round is missed; every answer after it is right. The check comes after 21 days here.
  const checkAfterThreeWeeks = { ...SETTINGS, firstStepWhenNotMissed: 2 }
  const load = simulate([grammar(1, 3)], asTold(180), missingAt(1), checkAfterThreeWeeks)

  // The missed question on days 2 and 9, then never again; the node check on day 22 and 60 days later.
  expect(daysWithQuestions(load)).toEqual({ 2: 1, 9: 1, 22: 3, 82: 3 })
})

test('a right answer inside the check of its node is a right day for a missed question, as in the app', () => {
  // The one question of the round is missed; every answer after it is right.
  const load = simulate([grammar(1, 3)], asTold(180), missingAt(1))

  // The missed question on day 2. The check of day 8 asks it first, and that is its second right day:
  // it is not due on day 9 any more.
  expect(daysWithQuestions(load)).toEqual({ 2: 1, 8: 3, 29: 3, 89: 3 })
})

test('a node check with one question missed goes back to the first step, and the question is a missed question of its own', () => {
  // The question of the round is right; the first answer of the first node check is missed, all others are right.
  const load = simulate([grammar(1, 10)], asTold(40), missingAt(2))

  // Day 8: the check, missed. Day 9: the check again and the question it missed, both right.
  // Day 16: both again, and the question leaves review. Then the check alone, 21 days later.
  expect(daysWithQuestions(load)).toEqual({ 8: 3, 9: 4, 16: 4, 37: 3 })
  expect(load.averageOf).toEqual({ word: 0, 'node-check': 12 / 40, 'missed-question': 2 / 40 })
  expect(load.missed).toBe(1)
})

test('a miss starts the count of right days again', () => {
  // The question of the round is missed, right the next day, and missed again in the check of day 8, which asks it first.
  const load = simulate([grammar(1, 10)], asTold(40), missingAt(1, 3))

  // After the miss of day 8 it needs two right days again: it is due on day 9 and on day 16, beside the check.
  expect(daysWithQuestions(load)).toEqual({ 2: 1, 8: 3, 9: 4, 16: 4, 37: 3 })
})

test('the words of a round are saved as the app saves them: a missed word is a weak point of its own, and comes back until it is right', () => {
  // A node of two words; the first answer of the round is missed, and so is that word the next day.
  const load = simulate([vocabulary(2, 2)], asTold(12), missingAt(1, 3))

  // Day 2: the missed word, missed again. Day 3: right. Day 8: the other word. Day 10: the first one again, 7 days on.
  expect(daysWithQuestions(load)).toEqual({ 2: 1, 3: 1, 8: 1, 10: 1 })
  expect(load.answered).toBe(4)
  expect(load.missed).toBe(1)
})

test('it reports the average, the highest day and the average of each month of 30 days', () => {
  const load = simulate([vocabulary(30)], perfect(90), seededRandom(1))

  // 30 words on days 8, 29 and 89.
  expect(load.average).toBe(90 / 90)
  expect(load.highest).toEqual({ day: 8, questions: 30 })
  expect(load.monthly).toEqual([2, 0, 1])
})

test('it reports how much of the average is words, node checks and missed questions', () => {
  const perfectLoad = simulate([vocabulary(10), grammar()], perfect(180), seededRandom(1))
  const hopelessLoad = simulate([grammar(10)], hopeless(9), seededRandom(1))

  // Three reviews of 10 words and three node checks in 180 days.
  expect(perfectLoad.averageOf).toEqual({ word: 30 / 180, 'node-check': 9 / 180, 'missed-question': 0 })
  // Ten missed questions on eight days, and the node check on two.
  expect(hopelessLoad.averageOf).toEqual({ word: 0, 'node-check': 6 / 9, 'missed-question': 80 / 9 })
})

test('the report says whether the average is under the bound of a hundred questions a day', () => {
  const light = simulate([vocabulary(30)], perfect(90), seededRandom(1))
  // 300 words, all missed in the round and at every review: 300 questions on each of the days 2 to 10.
  const heavy = simulate([vocabulary(300, 300)], hopeless(10), seededRandom(1))

  expect(formatReviewLoad(light, perfect(90), SETTINGS)).toContain(
    'Questions due per day, average: 1.0, under the bound of 100',
  )
  expect(heavy.average).toBe(270)
  expect(formatReviewLoad(heavy, hopeless(10), SETTINGS)).toContain(
    'Questions due per day, average: 270.0, not under the bound of 100',
  )
})

test('the report of the learner who does the conversations beside the nodes of the day says what it found, also over the bound', () => {
  // The 300 words as above, and the conversation on the same day: its check comes on day 8, and is missed.
  const tree = [vocabulary(300, 300), conversation]
  const beside = simulate(tree, { ...hopeless(10), conversationsBeside: true }, seededRandom(1))
  const few = simulate([vocabulary(30), conversation], { ...perfect(90), conversationsBeside: true }, seededRandom(1))

  expect(formatConversationsBeside(beside)).toBe(
    [
      'The same learner with every conversation beside the nodes of the day (--conversations-beside):',
      '  Nodes done: 2, 1 of them conversations',
      '  Questions due per day, average: 270.9, not under the bound of 100 (0.9 of it from conversations)',
      '  Highest day: 303 questions, on day 8',
      '  The bound is held for the learner who does a conversation as one of the nodes of the day, not for this one.',
    ].join('\n'),
  )
  // 30 words and a check of three questions on days 8, 29 and 89.
  expect(formatConversationsBeside(few)).toContain(
    'Questions due per day, average: 1.1, under the bound of 100 (0.1 of it from conversations)',
  )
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

  expect(daysWithQuestions(load)).toEqual({ 8: 100 })
  expect(load.answeredEachDay).toEqual(load.dueEachDay)
  expect(load.leftOverAtTheEnd).toBe(0)
})

test('with one session a day, what does not fit stays due on the next day', () => {
  const load = simulate([vocabulary(100)], { ...perfect(12), sessionsPerDay: 1 }, seededRandom(1))

  // 100 words due on day 8, and 30 answered a day.
  expect(load.dueEachDay.slice(7)).toEqual([100, 70, 40, 10, 0])
  expect(load.answeredEachDay.slice(7)).toEqual([30, 30, 30, 10, 0])
  expect(load.leftOverAtTheEnd).toBe(0)
})

test('with one session a day, the simulation tells how much is still due after the last day', () => {
  // 100 words due on day 8; 30 are answered that day and 30 on day 9.
  const load = simulate([vocabulary(100)], { ...perfect(9), sessionsPerDay: 1 }, seededRandom(1))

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
