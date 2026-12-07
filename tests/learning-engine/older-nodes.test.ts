/**
 * Done nodes from before review existed: progress saved by an earlier
 * version has done nodes and nothing in review. They enter review a few a
 * day, in curriculum order. The day and the randomness are passed in.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyRound,
  applySessionAnswer,
  drawSession,
  enterOlderNodes,
  isDone,
  olderNodesEntering,
  type Progress,
  questionsDue,
  REVIEW_SETTINGS,
  type Round,
  reviewable,
  rightAnswer,
  roundEnded,
  roundQuestion,
  startSession,
  thingsInReview,
  vocabularyPool,
} from '../../src/learning-engine/index.ts'
import { curriculum, doneWith } from './curriculum.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'
import { HOME } from './words.ts'

const DAY = 1000
const { gaps, firstStepWhenNotMissed, olderNodesPerDay, questionsPerCheck } = REVIEW_SETTINGS

/**
 * A curriculum of eight nodes with a pool that are published, among others
 * that can never enter review. The vocabulary node has nine words.
 */
const NODES = curriculum(
  'A1 grammar grammar-001',
  'A1 grammar grammar-002',
  'A1 grammar grammar-003 soon',
  'A1 vocabulary vocabulary-home',
  'A1 phrases phrases-greeting',
  'A1 grammar grammar-004',
  'A2 grammar grammar-005',
  'A2 grammar grammar-006',
  'A2 grammar grammar-007',
  'A2 grammar grammar-008',
  'B1 exam-part exam-lesen-1',
)
const WITH_POOL = NODES.filter((node) => node.status === 'published' && node.kind !== 'exam-part').map(({ id }) => id)
const POOLS: Record<string, Question[]> = Object.fromEntries(
  WITH_POOL.map((id) => [id, id === 'vocabulary-home' ? vocabularyPool(HOME) : questions(10)]),
)

/** Progress as an earlier version of the app saved it: these nodes done, in the order the learner did them, and nothing in review. */
const before = (...ids: string[]) => doneWith(...ids)

/** Everything with a pool was done, the later nodes first, and the exam part too. */
const ALL_DONE = before(...WITH_POOL.toReversed(), 'exam-lesen-1')

const entering = (progress: Progress, day: number) => olderNodesEntering(NODES, progress, day).map((node) => node.id)
const inReview = (progress: Progress) => [...new Set(thingsInReview(progress).map((thing) => thing.nodeId))]
const due = (progress: Progress, day: number) => questionsDue(reviewable(NODES, progress), day)

/** Answers every question of the session of `day` right. Gives the progress after it. */
function allRight(progress: Progress, day: number): Progress {
  const things = drawSession(reviewable(NODES, progress), day, seededRandom(1))
  const sources = Object.fromEntries(Object.entries(POOLS).map(([id, pool]) => [id, { pool, recogniseOnly: false }]))
  let session = startSession(things, sources, seededRandom(2))
  let now = progress
  while (!roundEnded(session.round)) {
    const question = roundQuestion(session.round)?.question as Question
    session = { ...session, round: answerRound(session.round, rightAnswer(question)) }
    now = applySessionAnswer(now, session, day)
  }
  return now
}

test('a done node from before review existed stays done, and has nothing due until it enters', () => {
  expect(WITH_POOL.every((id) => isDone(ALL_DONE, id))).toBe(true)
  expect(thingsInReview(ALL_DONE)).toEqual([])
  expect(due(ALL_DONE, DAY + 400)).toBe(0)
})

test('five of them enter review a day, in curriculum order', () => {
  expect(olderNodesPerDay).toBe(5)
  expect(entering(ALL_DONE, DAY)).toEqual([
    'grammar-001',
    'grammar-002',
    'vocabulary-home',
    'phrases-greeting',
    'grammar-004',
  ])

  const firstDay = enterOlderNodes(ALL_DONE, NODES, POOLS, DAY)
  expect(inReview(firstDay)).toEqual(entering(ALL_DONE, DAY))
  // The day's five are in: nothing more enters that day, however often the app asks.
  expect(entering(firstDay, DAY)).toEqual([])
  expect(enterOlderNodes(firstDay, NODES, POOLS, DAY)).toBe(firstDay)

  expect(entering(firstDay, DAY + 1)).toEqual(['grammar-005', 'grammar-006', 'grammar-007', 'grammar-008'])
  const secondDay = enterOlderNodes(firstDay, NODES, POOLS, DAY + 1)
  expect(inReview(secondDay)).toHaveLength(WITH_POOL.length)
  expect(entering(secondDay, DAY + 1)).toEqual([])
  expect(entering(secondDay, DAY + 2)).toEqual([])
  expect(WITH_POOL.every((id) => isDone(secondDay, id))).toBe(true)
})

test('a node is due on the day it enters: a grammar or phrases node with its check, a vocabulary node with every word', () => {
  const firstDay = enterOlderNodes(ALL_DONE, NODES, POOLS, DAY)

  expect(thingsInReview(firstDay).filter((thing) => thing.kind === 'node-check')).toHaveLength(4)
  expect(thingsInReview(firstDay).filter((thing) => thing.kind === 'word')).toHaveLength(HOME.length)
  expect(due(firstDay, DAY - 1)).toBe(0)
  expect(due(firstDay, DAY)).toBe(4 * questionsPerCheck + HOME.length)

  // The nodes of the second day are not due before they are in.
  expect(due(firstDay, DAY + 1)).toBe(due(firstDay, DAY))
  const secondDay = enterOlderNodes(firstDay, NODES, POOLS, DAY + 1)
  expect(due(secondDay, DAY + 1)).toBe(due(firstDay, DAY) + 4 * questionsPerCheck)
})

test('what entered is reviewed like anything else: answered right, it is a step on and comes back after the gap of that step', () => {
  let progress = enterOlderNodes(before('grammar-001', 'vocabulary-home'), NODES, POOLS, DAY)

  progress = allRight(progress, DAY)

  const nextGap = gaps[firstStepWhenNotMissed + 1] ?? 0
  expect(due(progress, DAY)).toBe(0)
  expect(due(progress, DAY + nextGap - 1)).toBe(0)
  expect(due(progress, DAY + nextGap)).toBe(questionsPerCheck + HOME.length)
  expect(new Set(thingsInReview(progress).map((thing) => thing.review.step))).toEqual(
    new Set([firstStepWhenNotMissed + 1]),
  )
})

test('the days count as the learner comes: after a week away, five enter on the day of the return', () => {
  const firstDay = enterOlderNodes(ALL_DONE, NODES, POOLS, DAY)

  const afterAWeek = enterOlderNodes(firstDay, NODES, POOLS, DAY + 7)

  expect(entering(firstDay, DAY + 7)).toHaveLength(4)
  expect(inReview(afterAWeek)).toHaveLength(WITH_POOL.length)
})

test('a node whose pool is not at hand waits, and takes none of the day’s five places', () => {
  const { 'grammar-002': _missing, ...others } = POOLS

  const without = enterOlderNodes(ALL_DONE, NODES, others, DAY)

  expect(inReview(without)).toEqual(['grammar-001', 'vocabulary-home', 'phrases-greeting', 'grammar-004'])
  // It is the one that may still enter that day, before the nodes after it.
  expect(entering(without, DAY)).toEqual(['grammar-002'])
  expect(inReview(enterOlderNodes(without, NODES, POOLS, DAY))).toContain('grammar-002')
  expect(entering(enterOlderNodes(without, NODES, POOLS, DAY), DAY)).toEqual([])
})

test('a node that the learner finishes now is in review at once, and takes none of the five places', () => {
  const pool = POOLS['grammar-008'] ?? []
  const asked = pool.slice(0, 3)
  let round: Round = { of: 'node', questions: asked, queue: asked.map((_, place) => place), answered: [] }
  while (!roundEnded(round)) round = answerRound(round, 'right')
  const progress = applyRound(before('grammar-001', 'grammar-002'), 'grammar-008', round, DAY, pool)

  expect(inReview(progress)).toEqual(['grammar-008'])
  expect(entering(progress, DAY)).toEqual(['grammar-001', 'grammar-002'])
  const after = enterOlderNodes(progress, NODES, POOLS, DAY)
  // Its check comes after the first gap, as for every node done from now on; the two older nodes are due today.
  expect(due(after, DAY)).toBe(2 * questionsPerCheck)
})

test('a node that is not done, not published or an exam part never enters', () => {
  const progress = before('grammar-003', 'exam-lesen-1')

  expect(entering(progress, DAY)).toEqual([])
  const pools = { ...POOLS, 'grammar-003': questions(10), 'exam-lesen-1': questions(10) }
  expect(enterOlderNodes(progress, NODES, pools, DAY)).toBe(progress)
  expect(thingsInReview(enterOlderNodes(ALL_DONE, NODES, pools, DAY + 1)).map((thing) => thing.nodeId)).not.toContain(
    'exam-lesen-1',
  )
})

test('a done node with saved misses and no check enters like the others, and keeps its misses', () => {
  // As the app saved it while review held only the missed questions.
  const progress: Progress = {
    ...before('grammar-001'),
    review: { 'grammar-001': { questions: { q2: { step: 0, due: DAY - 9, last: 'miss', lastOn: DAY - 10 } } } },
  }

  const after = enterOlderNodes(progress, NODES, POOLS, DAY)

  expect(thingsInReview(after).map((thing) => `${thing.kind} ${thing.key}`)).toEqual([
    'missed-question q2',
    'node-check check',
  ])
  expect(due(after, DAY)).toBe(1 + questionsPerCheck)
})

test('a conversation done before its check existed enters as older done nodes do: in its turn, due that day, and without a pool', () => {
  const nodes = curriculum('A1 grammar grammar-001', 'A1 conversation conversation-a1', 'A1 grammar grammar-002')
  // As the app saved it before a done conversation entered review: done, and nothing in review.
  const progress = before('grammar-001', 'conversation-a1', 'grammar-002')

  expect(olderNodesEntering(nodes, progress, DAY).map((node) => node.id)).toEqual([
    'grammar-001',
    'conversation-a1',
    'grammar-002',
  ])
  // A conversation has no pool, and needs none to enter.
  const after = enterOlderNodes(progress, nodes, POOLS, DAY)

  expect(thingsInReview(after).map((thing) => `${thing.nodeId} ${thing.kind}`)).toEqual([
    'grammar-001 node-check',
    'conversation-a1 node-check',
    'grammar-002 node-check',
  ])
  expect(after.review['conversation-a1']?.check?.review).toEqual({ step: firstStepWhenNotMissed, due: DAY })
  expect(after.olderNodes).toEqual({ day: DAY, entered: 3 })
  expect(olderNodesEntering(nodes, after, DAY + 1)).toEqual([])
})

test('a conversation takes one of the day’s five places, and one that is not done or not published never enters', () => {
  const nodes = curriculum(
    'A1 conversation conversation-a1',
    'A1 conversation conversation-a2 soon',
    'A1 conversation conversation-a3',
    ...NODES.map((node) => `${node.level} ${node.kind} ${node.id}${node.status === 'published' ? '' : ' soon'}`),
  )
  const progress = before('conversation-a1', 'conversation-a2', ...WITH_POOL)

  expect(olderNodesEntering(nodes, progress, DAY).map((node) => node.id)).toEqual([
    'conversation-a1',
    'grammar-001',
    'grammar-002',
    'vocabulary-home',
    'phrases-greeting',
  ])
})
