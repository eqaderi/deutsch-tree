/**
 * What is due on a day, and a session of today's practice.
 *
 * The first test states the numbers that spec #233 decided. Every other test
 * reads them from `REVIEW_SETTINGS`, so tuning a setting changes one test.
 */
import { expect, test } from 'vitest'
import {
  drawSession,
  dueOn,
  questionsDue,
  questionsOf,
  REVIEW_SETTINGS,
  type ReviewKind,
} from '../../src/learning-engine/index.ts'
import { seededRandom } from './random.ts'

const { sessionSize, questionsPerCheck } = REVIEW_SETTINGS

const TODAY = 1000

interface Thing {
  kind: ReviewKind
  name: string
  review: { step: number; due: number }
}

/** Something in review that is due `daysAgo` days before today; a negative number is a day still to come. */
function thing(kind: ReviewKind, name: string, daysAgo: number): Thing {
  return { kind, name, review: { step: 1, due: TODAY - daysAgo } }
}

/** `count` words, all due `daysAgo` days ago, named `<prefix>1`, `<prefix>2`, … */
function words(prefix: string, count: number, daysAgo: number): Thing[] {
  return Array.from({ length: count }, (_, index) => thing('word', `${prefix}${index + 1}`, daysAgo))
}

const names = (things: readonly Thing[]) => things.map(({ name }) => name)

test('the settings of spec #233: three questions per node check, 30 questions per session, five older nodes a day', () => {
  expect(questionsPerCheck).toBe(3)
  expect(sessionSize).toBe(30)
  expect(REVIEW_SETTINGS.olderNodesPerDay).toBe(5)
})

test('due on a day is what was due on that day or before it, and nothing that is due later', () => {
  const inReview = [
    thing('word', 'tomorrow', -1),
    thing('word', 'today', 0),
    thing('node-check', 'last week', 7),
    thing('missed-question', 'yesterday', 1),
    thing('word', 'in a month', -30),
  ]

  expect(names(dueOn(inReview, TODAY)).sort()).toEqual(['last week', 'today', 'yesterday'])
  expect(names(dueOn(inReview, TODAY + 1)).sort()).toEqual(['last week', 'today', 'tomorrow', 'yesterday'])
  expect(dueOn(inReview, TODAY - 8)).toEqual([])
})

test('what is due comes the most overdue first', () => {
  const inReview = [
    thing('word', 'today', 0),
    thing('node-check', 'three days', 3),
    thing('missed-question', 'ten days', 10),
    thing('word', 'yesterday', 1),
  ]

  expect(names(dueOn(inReview, TODAY))).toEqual(['ten days', 'three days', 'yesterday', 'today'])
})

test('a node check counts as its three questions, a word and a missed question as one', () => {
  expect(questionsOf(thing('node-check', 'check', 0))).toBe(questionsPerCheck)
  expect(questionsOf(thing('word', 'word', 0))).toBe(1)
  expect(questionsOf(thing('missed-question', 'question', 0))).toBe(1)
})

test('the number of questions due counts each node check as three', () => {
  const inReview = [
    ...words('due', 4, 2),
    thing('node-check', 'check a', 1),
    thing('node-check', 'check b', 0),
    thing('missed-question', 'question', 0),
    thing('node-check', 'check not due', -1),
    ...words('later', 5, -2),
  ]

  expect(questionsDue(inReview, TODAY)).toBe(4 + questionsPerCheck + questionsPerCheck + 1)
  expect(questionsDue(inReview, TODAY - 5)).toBe(0)
})

test('a session takes everything that is due when that is 30 questions or fewer', () => {
  const some = sessionSize - questionsPerCheck - 5
  const inReview = [...words('w', some, 1), thing('node-check', 'check', 2), ...words('later', 40, -1)]

  const session = drawSession(inReview, TODAY, seededRandom(1))

  expect(names(session).sort()).toEqual([...names(words('w', some, 1)), 'check'].sort())
  expect(session[0]?.name).toBe('check')
})

test('a session holds 30 questions at most, and takes the most overdue', () => {
  const aWeekOverdue = sessionSize - 10
  const inReview = [
    ...words('today', sessionSize, 0),
    ...words('week', aWeekOverdue, 7),
    ...words('yesterday', sessionSize, 1),
  ]

  const session = drawSession(inReview, TODAY, seededRandom(2))

  expect(session).toHaveLength(sessionSize)
  expect(names(session.slice(0, aWeekOverdue)).sort()).toEqual(names(words('week', aWeekOverdue, 7)).sort())
  expect(session.slice(aWeekOverdue).every(({ name }) => name.startsWith('yesterday'))).toBe(true)
})

test('in a session a node check takes the room of three questions', () => {
  const fitting = Math.floor(sessionSize / questionsPerCheck)
  const checks = Array.from({ length: fitting + 2 }, (_, index) => thing('node-check', `check${index + 1}`, 50 - index))

  const session = drawSession(checks, TODAY, seededRandom(3))

  // With the settings of the spec: ten checks are 30 questions. The two least overdue wait.
  expect(names(session)).toEqual(names(checks.slice(0, fitting)))
})

test('a node check that does not fit whole waits for the next session, and single questions fill the room', () => {
  // Room for all but the last question of a check.
  const room = questionsPerCheck - 1
  const inReview = [
    ...words('week', sessionSize - room, 7),
    thing('node-check', 'check', 3),
    ...words('yesterday', room + 3, 1),
  ]

  const session = drawSession(inReview, TODAY, seededRandom(4))

  expect(names(session)).not.toContain('check')
  expect(session).toHaveLength(sessionSize)
  expect(session.slice(sessionSize - room).every(({ name }) => name.startsWith('yesterday'))).toBe(true)
})

test('things that are equally overdue are mixed by the randomness given, across nodes', () => {
  // Two nodes done on the same day: their words are due on the same day.
  const half = Math.floor(sessionSize / 3)
  const inReview = [...words('a', half, 3), ...words('b', half, 3)]

  const one = names(drawSession(inReview, TODAY, seededRandom(5)))
  const same = names(drawSession(inReview, TODAY, seededRandom(5)))
  const other = names(drawSession(inReview, TODAY, seededRandom(6)))

  expect(same).toEqual(one)
  expect(other).not.toEqual(one)
  expect([...one].sort()).toEqual(names(inReview).sort())
  // Not one node after the other.
  expect(one.slice(0, half).some((name) => name.startsWith('a'))).toBe(true)
  expect(one.slice(0, half).some((name) => name.startsWith('b'))).toBe(true)
})

test('after a session is answered, the next one takes what was left', () => {
  const inReview = [...words('w', sessionSize + 15, 2)]

  const first = drawSession(inReview, TODAY, seededRandom(7))
  const left = inReview.filter((item) => !first.includes(item))
  const second = drawSession(left, TODAY, seededRandom(7))

  expect(first).toHaveLength(sessionSize)
  expect(second).toHaveLength(15)
  expect(drawSession([], TODAY, seededRandom(7))).toEqual([])
})

test('drawing a session leaves what is in review as it was', () => {
  const inReview = [...words('w', 5, 2), thing('node-check', 'check', 9)]
  const before = structuredClone(inReview)

  drawSession(inReview, TODAY, seededRandom(8))

  expect(inReview).toEqual(before)
})

test('with other settings a session and a node check have the sizes given', () => {
  const tuned = { ...REVIEW_SETTINGS, sessionSize: 10, questionsPerCheck: 4 }
  const inReview = [thing('node-check', 'check a', 9), thing('node-check', 'check b', 8), ...words('w', 20, 2)]

  const session = drawSession(inReview, TODAY, seededRandom(9), tuned)

  expect(questionsDue(inReview, TODAY, tuned)).toBe(4 + 4 + 20)
  expect(names(session.slice(0, 2))).toEqual(['check a', 'check b'])
  expect(session).toHaveLength(2 + 2)
})
