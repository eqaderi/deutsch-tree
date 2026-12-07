/**
 * The day counts of the progress page: for each of the last 60 days, how
 * many questions the learner answered and how many nodes they made done. The
 * day is passed in with everything that counts.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyAnswer,
  applyAttempt,
  applyEnteredScore,
  applyPracticeAnswer,
  applyRound,
  applySessionAnswer,
  checkpointRound,
  DAYS_KEPT,
  drawCheckpoint,
  drawSession,
  emptyProgress,
  hasProgress,
  lastDays,
  mockModuleResult,
  type Progress,
  practiceOfWeakPoints,
  type Round,
  recordMockExamResult,
  reviewable,
  rightAnswer,
  roundEnded,
  roundQuestion,
  scoreAttempt,
  startSession,
  unmarkDone,
  vocabularyPool,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { curriculum } from './curriculum.ts'
import { questions, richtigFalsch } from './questions.ts'
import { seededRandom } from './random.ts'
import { LAMPE, STUHL, TISCH } from './words.ts'

const DAY = 1000

const POOLS: Record<string, Question[]> = {
  'grammar-001': questions(20),
  'grammar-002': questions(20),
  'vocabulary-home': vocabularyPool([TISCH, LAMPE, STUHL]),
}
const NODES = curriculum('A1 grammar grammar-001', 'A1 grammar grammar-002', 'A1 vocabulary vocabulary-home')
const SOURCES = Object.fromEntries(Object.entries(POOLS).map(([id, pool]) => [id, { pool, recogniseOnly: false }]))

/** A round of a node that asks the first `size` questions of its pool. */
function roundOf(nodeId: string, size: number): Round {
  const asked = (POOLS[nodeId] ?? []).slice(0, size)
  return { of: 'node', questions: asked, queue: asked.map((_, place) => place), answered: [] }
}

/** The round after every question still open was answered right; the first `misses` answers are wrong. */
function played(round: Round, misses = 0): Round {
  let now = round
  for (let miss = 0; miss < misses; miss += 1) now = answerRound(now, 'falsch')
  while (!roundEnded(now)) now = answerRound(now, rightAnswer(roundQuestion(now)?.question as Question))
  return now
}

/** Progress after a round of `size` questions of a node ended on `day`. */
function roundEndedOn(day: number, nodeId: string, size: number, progress = emptyProgress(), misses = 0): Progress {
  return applyRound(progress, nodeId, played(roundOf(nodeId, size), misses), day, POOLS[nodeId])
}

test('a learner who has done nothing has no day to look back at', () => {
  expect(lastDays(emptyProgress(), DAY)).toEqual([])
})

test('the round of a node that ends counts its questions and the node, on the day it ended', () => {
  const progress = roundEndedOn(DAY, 'grammar-001', 10)

  expect(lastDays(progress, DAY)).toEqual([{ day: DAY, questions: 10, nodes: 1 }])
})

test('a question that came back in the round is one question, however often it was answered', () => {
  const progress = roundEndedOn(DAY, 'grammar-001', 10, emptyProgress(), 3)

  expect(lastDays(progress, DAY)).toEqual([{ day: DAY, questions: 10, nodes: 1 }])
})

test('what is done on one day adds up, and a node that was done already is not done a second time', () => {
  let progress = roundEndedOn(DAY, 'grammar-001', 10)
  progress = roundEndedOn(DAY, 'grammar-002', 8, progress)
  progress = roundEndedOn(DAY, 'grammar-001', 10, progress)

  expect(lastDays(progress, DAY)).toEqual([{ day: DAY, questions: 28, nodes: 2 }])
})

test('a round that was left, and the round of a checkpoint, count nothing', () => {
  const left = answerRound(roundOf('grammar-001', 10), 'right')
  const checkpoint = played(
    checkpointRound(drawCheckpoint([{ nodeId: 'grammar-001', questions: questions(5) }], seededRandom(1))),
  )

  expect(lastDays(applyRound(emptyProgress(), 'grammar-001', left, DAY, POOLS['grammar-001']), DAY)).toEqual([])
  expect(lastDays(applyRound(emptyProgress(), 'grammar-001', checkpoint, DAY), DAY)).toEqual([])
})

test('the last days come newest first, and a day without work is not listed', () => {
  let progress = roundEndedOn(DAY, 'grammar-001', 10)
  progress = roundEndedOn(DAY + 1, 'grammar-002', 8, progress)
  progress = roundEndedOn(DAY + 5, 'grammar-001', 10, progress)

  expect(lastDays(progress, DAY + 6)).toEqual([
    { day: DAY + 5, questions: 10, nodes: 0 },
    { day: DAY + 1, questions: 8, nodes: 1 },
    { day: DAY, questions: 10, nodes: 1 },
  ])
})

test('the day counts keep the last 60 days: what is older is dropped when a later day is counted', () => {
  expect(DAYS_KEPT).toBe(60)
  let progress = emptyProgress()
  for (let day = DAY; day < DAY + 70; day += 1) progress = roundEndedOn(day, 'grammar-001', 10, progress)

  expect(progress.days).toHaveLength(60)
  expect(progress.days[0]).toEqual({ day: DAY + 10, questions: 10, nodes: 0 })
  expect(progress.days.at(-1)).toEqual({ day: DAY + 69, questions: 10, nodes: 0 })
})

test('a day that is 60 days back or more is not one of the last days, also before anything new is counted', () => {
  let progress = roundEndedOn(DAY, 'grammar-001', 10)
  progress = roundEndedOn(DAY + 1, 'grammar-002', 8, progress)

  expect(lastDays(progress, DAY + 59).map((work) => work.day)).toEqual([DAY + 1, DAY])
  expect(lastDays(progress, DAY + 60).map((work) => work.day)).toEqual([DAY + 1])
  expect(lastDays(progress, DAY + 61)).toEqual([])
})

test('un-marking a node leaves the days as they were: the work was done', () => {
  const progress = unmarkDone(roundEndedOn(DAY, 'grammar-001', 10), 'grammar-001')

  expect(lastDays(progress, DAY)).toEqual([{ day: DAY, questions: 10, nodes: 1 }])
})

test('every answer of a session of today’s practice counts as it is given, a miss that is asked once more only once', () => {
  // Three words, of which "Tisch" was missed in the round: due the next day, and the other two after 7 days.
  const before = roundEndedOn(DAY, 'vocabulary-home', 1, emptyProgress(), 1)
  const things = drawSession(reviewable(NODES, before), DAY + 7, seededRandom(1))
  let session = startSession(things, SOURCES, seededRandom(2))
  expect(session.round.questions).toHaveLength(3)

  // The first word is missed, so it is asked once more at the end: four answers to three questions.
  let progress = before
  session = { ...session, round: answerRound(session.round, 'falsch') }
  progress = applySessionAnswer(progress, session, DAY + 7)
  expect(lastDays(progress, DAY + 7)[0]).toEqual({ day: DAY + 7, questions: 1, nodes: 0 })

  while (!roundEnded(session.round)) {
    session = {
      ...session,
      round: answerRound(session.round, rightAnswer(roundQuestion(session.round)?.question as Question)),
    }
    progress = applySessionAnswer(progress, session, DAY + 7)
  }
  expect(session.round.answered).toHaveLength(4)
  expect(lastDays(progress, DAY + 7)[0]).toEqual({ day: DAY + 7, questions: 3, nodes: 0 })
})

test('every answer in practice of the weak points counts as it is given', () => {
  const pool = POOLS['grammar-001'] ?? []
  const [first, second] = pool
  if (!first || !second) throw new Error('the pool of this test has two questions')
  let progress = applyAnswer(emptyProgress(), 'grammar-001', first, 'miss', DAY)
  progress = applyAnswer(progress, 'grammar-001', second, 'miss', DAY)
  // A miss that is saved by itself is no question answered: the round or the session that asked it counts it.
  expect(lastDays(progress, DAY)).toEqual([])

  let practice = practiceOfWeakPoints(
    weakPoints(progress),
    { 'grammar-001': { pool, recogniseOnly: false } },
    seededRandom(1),
  )
  practice = { ...practice, round: answerRound(practice.round, 'right') }
  progress = applyPracticeAnswer(progress, practice, DAY + 1)
  practice = { ...practice, round: answerRound(practice.round, 'right') }
  progress = applyPracticeAnswer(progress, practice, DAY + 1)

  expect(lastDays(progress, DAY + 1)).toEqual([{ day: DAY + 1, questions: 2, nodes: 0 }])
})

test('a practice task of an exam part counts its items, and the part when the task is passed', () => {
  const items = Array.from({ length: 10 }, (_, index) => richtigFalsch(`item-${index + 1}`, true))
  const failed = scoreAttempt(
    items,
    items.map((_, index) => index < 5),
  )
  const passed = scoreAttempt(
    items,
    items.map(() => true),
  )

  let progress = applyAttempt(emptyProgress(), 'exam-lesen-1', failed, DAY)
  expect(lastDays(progress, DAY)).toEqual([{ day: DAY, questions: 10, nodes: 0 }])

  progress = applyAttempt(progress, 'exam-lesen-1', passed, DAY + 1)
  progress = applyAttempt(progress, 'exam-lesen-1', passed, DAY + 1)
  expect(lastDays(progress, DAY + 1)[0]).toEqual({ day: DAY + 1, questions: 20, nodes: 1 })
})

test('a score typed in for a writing or speaking part counts the part when it passes, and no question', () => {
  let progress = applyEnteredScore(emptyProgress(), 'exam-schreiben-1', 70, DAY)
  expect(lastDays(progress, DAY)).toEqual([])

  progress = applyEnteredScore(progress, 'exam-schreiben-1', 95, DAY)
  expect(lastDays(progress, DAY)).toEqual([{ day: DAY, questions: 0, nodes: 1 }])
})

test('a finished Lesen or Hören module of a mock exam counts its items; a module graded in points counts none', () => {
  const lesen = mockModuleResult({
    exam: 'mock-exam-1',
    module: 'reading',
    finished: '2026-12-05T10:00:00.000Z',
    timed: true,
    parts: [
      { part: 1, correct: 5, total: 6 },
      { part: 2, correct: 4, total: 6 },
    ],
  })
  const schreiben = mockModuleResult({
    exam: 'mock-exam-1',
    module: 'writing',
    finished: '2026-12-05T12:00:00.000Z',
    timed: true,
    parts: [{ part: 1, correct: 30, total: 40 }],
  })

  let progress = recordMockExamResult(emptyProgress(), lesen, DAY)
  progress = recordMockExamResult(progress, schreiben, DAY)

  expect(progress.mockExams).toEqual([lesen, schreiben])
  expect(lastDays(progress, DAY)).toEqual([{ day: DAY, questions: 12, nodes: 0 }])
})

test('a day that was counted is progress: replacing it would lose something', () => {
  expect(hasProgress({ ...emptyProgress(), days: [{ day: DAY, questions: 3, nodes: 0 }] })).toBe(true)
})
