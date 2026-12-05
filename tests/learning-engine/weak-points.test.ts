/**
 * Saved misses and the weak points: what a round saves, when a miss is due,
 * and when it stops being a weak point. The day is passed in.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyAnswer,
  applyRound,
  checkpointRound,
  dueOn,
  emptyProgress,
  isDone,
  type Progress,
  type Round,
  roundEnded,
  roundQuestion,
  unmarkDone,
  vocabularyPool,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { questions } from './questions.ts'
import { LAMPE, STUHL, TISCH } from './words.ts'

/** The day the learner takes the round of these tests. Any whole number: the engine only adds and compares. */
const DAY = 1000

/** A round of a node that asks `asked` in their order. */
function roundOf(asked: Question[]): Round {
  return { of: 'node', questions: asked, queue: asked.map((_, place) => place), answered: [] }
}

/**
 * Plays a round to its end: `missed` names the questions answered wrong the
 * first time they are asked; every other answer is right ("right" is the
 * right answer of `questions()`).
 */
function played(round: Round, missed: string[] = []): Round {
  const left = new Set(missed)
  let now = round
  while (!roundEnded(now)) {
    const id = roundQuestion(now)?.question.id ?? ''
    now = answerRound(now, left.delete(id) ? 'wrong' : 'right')
  }
  return now
}

/** The weak points as "node: what was missed". */
function weak(progress: Progress): string[] {
  return weakPoints(progress).map((point) => `${point.nodeId}: ${point.key}`)
}

test('a question missed in a round is saved when the round ends, and is due the next day', () => {
  const round = played(roundOf(questions(4)), ['q2'])

  const progress = applyRound(emptyProgress(), 'grammar-001', round, DAY)

  expect(weakPoints(progress)).toMatchObject([{ nodeId: 'grammar-001', kind: 'missed-question', key: 'q2' }])
  expect(dueOn(weakPoints(progress), DAY)).toEqual([])
  expect(dueOn(weakPoints(progress), DAY + 1)).toHaveLength(1)
})

test('a round with no miss saves nothing, and neither does a round that was left before its end', () => {
  const all = questions(4)
  const leftHalfWay = answerRound(answerRound(roundOf(all), 'wrong'), 'right')

  expect(weak(applyRound(emptyProgress(), 'grammar-001', played(roundOf(all)), DAY))).toEqual([])
  expect(weak(applyRound(emptyProgress(), 'grammar-001', leftHalfWay, DAY))).toEqual([])
})

test('a checkpoint saves no miss: it is advice', () => {
  const asked = questions(2).map((question) => ({ nodeId: 'grammar-001', question }))
  const round = answerRound(
    answerRound(checkpointRound({ questions: asked, nodeIds: ['grammar-001'] }), 'wrong'),
    'wrong',
  )

  expect(roundEnded(round)).toBe(true)
  expect(weak(applyRound(emptyProgress(), 'grammar-001', round, DAY))).toEqual([])
})

test('a missed word of a vocabulary node is saved by its word, and so is a word that was right only at the second try', () => {
  // Into German: "Tisch" without its article is a near miss, and gets a second try.
  const intoGerman = vocabularyPool([TISCH, LAMPE, STUHL]).filter((question) => question.type === 'word-for-meaning')
  let round = roundOf(intoGerman)
  round = answerRound(round, 'Tisch')
  round = answerRound(round, 'der Tisch')
  round = answerRound(round, 'das Fenster')
  round = answerRound(round, 'der Stuhl')
  round = answerRound(round, 'die Lampe')
  expect(roundEnded(round)).toBe(true)

  const progress = applyRound(emptyProgress(), 'vocabulary-home', round, DAY)

  expect(weakPoints(progress)).toMatchObject([
    { nodeId: 'vocabulary-home', kind: 'word', key: 'Tisch' },
    { nodeId: 'vocabulary-home', kind: 'word', key: 'Lampe' },
  ])
  expect(dueOn(weakPoints(progress), DAY + 1)).toHaveLength(2)
})

/** Progress in which `q1` of "grammar-001" was missed in a round on `DAY`, and the question itself. */
function oneMiss() {
  const [q1, ...others] = questions(3) as [Question, ...Question[]]
  const progress = applyRound(emptyProgress(), 'grammar-001', played(roundOf([q1, ...others]), ['q1']), DAY)
  return { progress, q1 }
}

test('a miss leaves the weak points after right answers on two different later days', () => {
  const { progress, q1 } = oneMiss()

  const afterOneDay = applyAnswer(progress, 'grammar-001', q1, 'right', DAY + 1)
  const afterTwoDays = applyAnswer(afterOneDay, 'grammar-001', q1, 'right', DAY + 2)

  expect(weak(afterOneDay)).toEqual(['grammar-001: q1'])
  expect(weak(afterTwoDays)).toEqual([])
})

test('two right answers on one day count once', () => {
  const { progress, q1 } = oneMiss()

  const once = applyAnswer(progress, 'grammar-001', q1, 'right', DAY + 1)
  const twice = applyAnswer(once, 'grammar-001', q1, 'right', DAY + 1)

  expect(weak(twice)).toEqual(['grammar-001: q1'])
  expect(twice).toEqual(once)
  // The second day is still to come, and it need not be the next one.
  expect(weak(applyAnswer(twice, 'grammar-001', q1, 'right', DAY + 9))).toEqual([])
})

test('a right answer on the day of the miss does not count: the two days are later days', () => {
  const { progress, q1 } = oneMiss()

  const sameDay = applyAnswer(progress, 'grammar-001', q1, 'right', DAY)
  const nextDay = applyAnswer(sameDay, 'grammar-001', q1, 'right', DAY + 1)

  expect(weak(nextDay)).toEqual(['grammar-001: q1'])
})

test('a wrong answer starts the count again, and the miss is due the day after it', () => {
  const { progress, q1 } = oneMiss()
  let now = applyAnswer(progress, 'grammar-001', q1, 'right', DAY + 1)

  now = applyAnswer(now, 'grammar-001', q1, 'miss', DAY + 2)

  expect(dueOn(weakPoints(now), DAY + 2)).toEqual([])
  expect(dueOn(weakPoints(now), DAY + 3)).toHaveLength(1)
  now = applyAnswer(now, 'grammar-001', q1, 'right', DAY + 3)
  expect(weak(now)).toEqual(['grammar-001: q1'])
  now = applyAnswer(now, 'grammar-001', q1, 'right', DAY + 4)
  expect(weak(now)).toEqual([])
})

test('a later round counts too: right at the first try is a right day, and a miss starts the count again', () => {
  const { progress, q1 } = oneMiss()
  const others = questions(3).slice(1)

  const rightTwice = [DAY + 1, DAY + 2].reduce(
    (now, day) => applyRound(now, 'grammar-001', played(roundOf([q1, ...others])), day),
    progress,
  )
  const rightThenMissed = [[], ['q1']].reduce(
    (now, missed, index) => applyRound(now, 'grammar-001', played(roundOf([q1, ...others]), missed), DAY + 1 + index),
    progress,
  )

  expect(weak(rightTwice)).toEqual([])
  expect(weak(applyAnswer(rightThenMissed, 'grammar-001', q1, 'right', DAY + 3))).toEqual(['grammar-001: q1'])
})

test('a weak point keeps its place among the weak points of its node when it is answered', () => {
  const [q1, q2, q3] = questions(3) as [Question, Question, Question]
  const progress = applyRound(emptyProgress(), 'grammar-001', played(roundOf([q1, q2, q3]), ['q1', 'q2', 'q3']), DAY)

  const afterRight = applyAnswer(progress, 'grammar-001', q1, 'right', DAY + 1)
  const afterMiss = applyAnswer(afterRight, 'grammar-001', q2, 'miss', DAY + 1)

  expect(weak(afterMiss)).toEqual(['grammar-001: q1', 'grammar-001: q2', 'grammar-001: q3'])
})

test('a right answer to something that is no weak point saves nothing', () => {
  const [q1] = questions(1) as [Question]

  expect(applyAnswer(emptyProgress(), 'grammar-001', q1, 'right', DAY)).toEqual(emptyProgress())
})

test('a word that left the weak points is a weak point again when it is missed again', () => {
  const [tisch] = vocabularyPool([TISCH, LAMPE]) as [Question]
  let progress = applyAnswer(emptyProgress(), 'vocabulary-home', tisch, 'miss', DAY)
  progress = applyAnswer(progress, 'vocabulary-home', tisch, 'right', DAY + 1)
  progress = applyAnswer(progress, 'vocabulary-home', tisch, 'right', DAY + 2)
  expect(weak(progress)).toEqual([])

  progress = applyAnswer(progress, 'vocabulary-home', tisch, 'miss', DAY + 30)

  expect(weak(progress)).toEqual(['vocabulary-home: Tisch'])
  expect(dueOn(weakPoints(progress), DAY + 31)).toHaveLength(1)
})

test('un-marking a node removes its saved misses, and only its own', () => {
  let progress = applyRound(emptyProgress(), 'grammar-001', played(roundOf(questions(3)), ['q1', 'q3']), DAY)
  progress = applyRound(progress, 'grammar-002', played(roundOf(questions(3)), ['q2']), DAY)

  progress = unmarkDone(progress, 'grammar-001')

  expect(isDone(progress, 'grammar-001')).toBe(false)
  expect(weak(progress)).toEqual(['grammar-002: q2'])
})
