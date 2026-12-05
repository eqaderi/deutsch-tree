/**
 * The weak points as a page lists them, node by node, and practice of them:
 * which questions it asks, that a miss is asked once more, and what each
 * answer does to the weak point. The day and the randomness are passed in.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyAnswer,
  applyPracticeAnswer,
  applyRound,
  emptyProgress,
  type PracticeSource,
  type Progress,
  practiceOfWeakPoints,
  REVIEW_SETTINGS,
  roundEnded,
  roundQuestion,
  roundResult,
  vocabularyPool,
  type WeakPointsPractice,
  weakPoints,
  weakPointsByNode,
} from '../../src/learning-engine/index.ts'
import { curriculum } from './curriculum.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'
import { LAMPE, STUHL, TISCH } from './words.ts'

const DAY = 1000

/** The pools of two grammar nodes (q1 to q40 each, right answer "right") and of a vocabulary node of three words. */
const POOLS: Record<string, Question[]> = {
  'grammar-001': questions(40),
  'grammar-002': questions(40),
  'vocabulary-home': vocabularyPool([TISCH, LAMPE, STUHL]),
}

/** What practice needs of each node of `pools`: its pool, and that it is no recognise-only node. */
function sourcesOf(pools: Record<string, Question[]>): Record<string, PracticeSource> {
  return Object.fromEntries(Object.entries(pools).map(([nodeId, pool]) => [nodeId, { pool, recogniseOnly: false }]))
}

/** Progress in which each of `missed` ("node: question id or word") was missed on `day`. */
function missedOn(day: number, missed: string[], progress = emptyProgress()): Progress {
  return missed.reduce((now, name) => {
    const [nodeId = '', key = ''] = name.split(': ')
    const question = POOLS[nodeId]?.find(
      (candidate) => candidate.id === key || ('word' in candidate && candidate.word === key),
    )
    if (!question) throw new Error(`${name} is in no pool of this test`)
    return applyAnswer(now, nodeId, question, 'miss', day)
  }, progress)
}

const named = (points: ReturnType<typeof weakPoints>) => points.map((point) => `${point.nodeId}: ${point.key}`)

/** Starts practice of every weak point of `progress`. */
function practiceOf(progress: Progress, seed = 1): WeakPointsPractice {
  return practiceOfWeakPoints(weakPoints(progress), sourcesOf(POOLS), seededRandom(seed))
}

/** The practice after `answer` to the question it asks now. */
function answered(practice: WeakPointsPractice, answer: string): WeakPointsPractice {
  return { ...practice, round: answerRound(practice.round, answer) }
}

/** What the practice asks now, as "node: question id". */
function asksNow(practice: WeakPointsPractice): string | undefined {
  const now = roundQuestion(practice.round)
  return now && `${practice.asked[now.place]?.nodeId}: ${now.question.id}`
}

test('the weak points are grouped by node, in the order of the curriculum', () => {
  const nodes = curriculum('A1 grammar grammar-001', 'A1 grammar grammar-002', 'A1 vocabulary vocabulary-home')
  const progress = missedOn(DAY, ['vocabulary-home: Tisch', 'grammar-002: q7', 'grammar-001: q3', 'grammar-002: q1'])

  const groups = weakPointsByNode(nodes, progress)

  expect(groups.map((group) => [group.node.id, group.points.map((point) => point.key)])).toEqual([
    ['grammar-001', ['q3']],
    ['grammar-002', ['q7', 'q1']],
    ['vocabulary-home', ['Tisch']],
  ])
})

test('a node that the curriculum does not have, or has not published, is not listed, and a node without weak points neither', () => {
  const nodes = curriculum('A1 grammar grammar-001', 'A1 grammar grammar-002 soon', 'A1 grammar grammar-003')
  const progress = missedOn(DAY, ['grammar-001: q3', 'grammar-002: q1', 'vocabulary-home: Tisch'])

  expect(weakPointsByNode(nodes, progress).map((group) => group.node.id)).toEqual(['grammar-001'])
})

test('practice asks the question of each weak point, the one due first before the others', () => {
  let progress = missedOn(DAY + 2, ['grammar-001: q3', 'grammar-001: q5'])
  progress = missedOn(DAY, ['grammar-002: q9'], progress)

  const practice = practiceOf(progress)

  expect(named(practice.asked)).toEqual(['grammar-002: q9', 'grammar-001: q3', 'grammar-001: q5'])
  expect(practice.round.questions.map((question) => question.id)).toEqual(['q9', 'q3', 'q5'])
})

test('practice asks a weak word by one of its two questions, from German or into German', () => {
  const progress = missedOn(DAY, ['vocabulary-home: Tisch'])
  const types = new Set<string>()

  for (let seed = 1; seed <= 20; seed += 1) {
    const { round } = practiceOf(progress, seed)
    expect(round.questions).toHaveLength(1)
    expect(round.questions[0]).toMatchObject({ word: 'Tisch' })
    types.add(round.questions[0]?.type ?? '')
  }

  expect([...types].sort()).toEqual(['meaning-of-word', 'word-for-meaning'])
})

test('practice never asks a word of a recognise-only node into German', () => {
  const progress = missedOn(DAY, ['vocabulary-home: Tisch', 'vocabulary-home: Lampe'])
  const sources = { 'vocabulary-home': { pool: POOLS['vocabulary-home'] ?? [], recogniseOnly: true } }

  for (let seed = 1; seed <= 20; seed += 1) {
    const { round } = practiceOfWeakPoints(weakPoints(progress), sources, seededRandom(seed))
    expect(round.questions.map((question) => question.type)).toEqual(['meaning-of-word', 'meaning-of-word'])
  }
})

test('a weak point whose question the pool does not have any more is not asked', () => {
  const progress = missedOn(DAY, ['grammar-001: q3', 'grammar-001: q5'])
  const changed = { ...POOLS, 'grammar-001': questions(40).filter((question) => question.id !== 'q3') }

  const practice = practiceOfWeakPoints(weakPoints(progress), sourcesOf(changed), seededRandom(1))

  expect(named(practice.asked)).toEqual(['grammar-001: q5'])
})

test('one practice asks as many weak points as a session holds at most, those due first', () => {
  const { sessionSize } = REVIEW_SETTINGS
  const later = questions(40)
    .slice(0, sessionSize)
    .map((question) => `grammar-001: ${question.id}`)
  let progress = missedOn(DAY + 5, later)
  progress = missedOn(DAY, ['grammar-002: q1', 'grammar-002: q2'], progress)

  const practice = practiceOf(progress)

  expect(practice.asked).toHaveLength(sessionSize)
  expect(named(practice.asked).slice(0, 2)).toEqual(['grammar-002: q1', 'grammar-002: q2'])
})

test('in practice a miss is asked once more, after three other questions, and not a third time', () => {
  const progress = missedOn(
    DAY,
    ['q1', 'q2', 'q3', 'q4', 'q5'].map((id) => `grammar-001: ${id}`),
  )
  let practice = practiceOf(progress)
  const order: Array<string | undefined> = []

  for (const answer of ['wrong', 'right', 'right', 'right', 'wrong', 'right']) {
    order.push(roundQuestion(practice.round)?.question.id)
    practice = answered(practice, answer)
  }

  expect(order).toEqual(['q1', 'q2', 'q3', 'q4', 'q1', 'q5'])
  expect(roundEnded(practice.round)).toBe(true)
  expect(roundResult(practice.round)).toMatchObject({ total: 5, rightAtFirstTry: 4 })
})

test('each answer in practice is saved as it is given: right on a later day is a right day', () => {
  let progress = missedOn(DAY, ['grammar-001: q1', 'grammar-001: q2'])
  let practice = practiceOf(progress)

  practice = answered(practice, 'right')
  progress = applyPracticeAnswer(progress, practice, DAY + 1)

  // The practice is left here, with q2 not answered: q1 keeps its right day. The next day asks q2 first, which was due first.
  let nextDay = practiceOf(progress)
  expect(asksNow(nextDay)).toBe('grammar-001: q2')
  for (const _question of nextDay.asked) {
    nextDay = answered(nextDay, 'right')
    progress = applyPracticeAnswer(progress, nextDay, DAY + 2)
  }
  expect(named(weakPoints(progress))).toEqual(['grammar-001: q2'])
})

test('a miss in practice starts the count again, and the right answer when it is asked once more does not count', () => {
  let progress = missedOn(DAY, ['grammar-001: q1'])
  progress = applyPracticeAnswer(progress, answered(practiceOf(progress), 'right'), DAY + 1)

  let practice = answered(practiceOf(progress), 'wrong')
  progress = applyPracticeAnswer(progress, practice, DAY + 2)
  expect(asksNow(practice)).toBe('grammar-001: q1')
  practice = answered(practice, 'right')
  progress = applyPracticeAnswer(progress, practice, DAY + 2)

  expect(roundEnded(practice.round)).toBe(true)
  // Two more right days are needed, as after any miss.
  progress = applyPracticeAnswer(progress, answered(practiceOf(progress), 'right'), DAY + 3)
  expect(named(weakPoints(progress))).toEqual(['grammar-001: q1'])
  progress = applyPracticeAnswer(progress, answered(practiceOf(progress), 'right'), DAY + 4)
  expect(named(weakPoints(progress))).toEqual([])
})

test('a word right only at the second try in practice is a miss: nothing is saved while the second try waits', () => {
  const tisch = vocabularyPool([TISCH, LAMPE, STUHL]).filter((question) => question.type === 'word-for-meaning')
  let progress = missedOn(DAY, ['vocabulary-home: Tisch'])
  progress = applyAnswer(progress, 'vocabulary-home', tisch[0] as Question, 'right', DAY + 1)
  const start = practiceOfWeakPoints(weakPoints(progress), sourcesOf({ 'vocabulary-home': tisch }), seededRandom(1))

  const nearMiss = answered(start, 'Tisch')
  const waiting = applyPracticeAnswer(progress, nearMiss, DAY + 2)
  const secondTry = answered(nearMiss, 'der Tisch')
  const after = applyPracticeAnswer(waiting, secondTry, DAY + 2)

  expect(waiting).toBe(progress)
  expect(roundEnded(secondTry.round)).toBe(true)
  // The count starts again: one right day later the word is still a weak point.
  expect(named(weakPoints(applyAnswer(after, 'vocabulary-home', tisch[0] as Question, 'right', DAY + 3)))).toEqual([
    'vocabulary-home: Tisch',
  ])
})

test('practice changes nothing but the weak points: no node becomes done by it', () => {
  const progress = missedOn(DAY, ['grammar-001: q1'])
  const practice = answered(practiceOf(progress), 'right')

  const after = applyPracticeAnswer(progress, practice, DAY + 1)

  expect(after.nodes).toEqual({})
  expect(applyRound(after, 'grammar-001', practice.round, DAY + 1)).toBe(after)
})
