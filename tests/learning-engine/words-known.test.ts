/**
 * "Words known", the number of the progress page: the words whose last
 * review came after a gap of 7 days or more and was right. The day is passed
 * in, and a word gets where it stands by sessions of today's practice.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyAnswer,
  applyRound,
  applySessionAnswer,
  DAYS_TO_KNOW_A_WORD,
  drawSession,
  emptyProgress,
  type Progress,
  type Round,
  reviewable,
  rightAnswer,
  roundEnded,
  roundQuestion,
  startSession,
  unmarkDone,
  vocabularyPool,
  wordsKnown,
} from '../../src/learning-engine/index.ts'
import { curriculum } from './curriculum.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'
import { BETT, LAMPE, STUHL, TISCH, TUER } from './words.ts'

const DAY = 1000

/** A vocabulary node of five words, and a grammar node (q1 to q20, right answer "right"). */
const POOLS: Record<string, Question[]> = {
  'vocabulary-home': vocabularyPool([TISCH, LAMPE, STUHL, TUER, BETT]),
  'grammar-001': questions(20),
}
const NODES = curriculum('A1 vocabulary vocabulary-home', 'A1 grammar grammar-001')
const SOURCES = Object.fromEntries(Object.entries(POOLS).map(([id, pool]) => [id, { pool, recogniseOnly: false }]))

const known = (progress: Progress, nodes = NODES) => wordsKnown(reviewable(nodes, progress))

/** Progress after the round of a node ended on `day` with every answer right: its words, or its check, are in review. */
function done(nodeId: string, day: number, progress = emptyProgress()): Progress {
  const asked = (POOLS[nodeId] ?? []).slice(0, 2)
  let round: Round = { of: 'node', questions: asked, queue: asked.map((_, place) => place), answered: [] }
  while (!roundEnded(round)) round = answerRound(round, rightAnswer(roundQuestion(round)?.question as Question))
  return applyRound(progress, nodeId, round, day, POOLS[nodeId])
}

/**
 * The progress after the session of `day`, in which everything that is due
 * is answered right at the first try, but a word of `missed` wrong.
 */
function session(progress: Progress, day: number, missed: string[] = []): Progress {
  const things = drawSession(reviewable(NODES, progress), day, seededRandom(1))
  let now = startSession(things, SOURCES, seededRandom(2))
  let after = progress
  while (!roundEnded(now.round)) {
    const asked = roundQuestion(now.round)
    if (!asked) break
    const thing = now.asked[asked.place]
    const wrong = !asked.again && thing?.kind === 'word' && missed.includes(thing.key)
    now = { ...now, round: answerRound(now.round, wrong ? 'falsch' : rightAnswer(asked.question)) }
    after = applySessionAnswer(after, now, day)
  }
  return after
}

test('a word is known after the gap that spec #233 names', () => {
  expect(DAYS_TO_KNOW_A_WORD).toBe(7)
})

test('a learner with nothing in review knows no word yet', () => {
  expect(known(emptyProgress())).toBe(0)
})

test('the words of a node that was just done are not known: they have not been reviewed', () => {
  expect(known(done('vocabulary-home', DAY))).toBe(0)
})

test('a word that was right after a gap of 3 days is not known yet', () => {
  const progress = session(done('vocabulary-home', DAY), DAY + 3)

  expect(known(progress)).toBe(0)
})

test('a word that was right after a gap of 7 days is known', () => {
  const afterThreeDays = session(done('vocabulary-home', DAY), DAY + 3)

  const progress = session(afterThreeDays, DAY + 3 + 7)

  expect(known(progress)).toBe(5)
})

test('a word that was missed in its review after 7 days is not known, and the others are', () => {
  const afterThreeDays = session(done('vocabulary-home', DAY), DAY + 3)

  const progress = session(afterThreeDays, DAY + 10, ['Tisch', 'Lampe'])

  expect(known(progress)).toBe(3)
})

test('a known word that is missed later is not known any more, until it is right again after 7 days or more', () => {
  let progress = session(session(done('vocabulary-home', DAY), DAY + 3), DAY + 10)
  expect(known(progress)).toBe(5)

  // The next review is after 21 days. "Stuhl" is missed in it, and then comes back after 1, 3 and 7 days.
  progress = session(progress, DAY + 31, ['Stuhl'])
  expect(known(progress)).toBe(4)
  progress = session(progress, DAY + 32)
  progress = session(progress, DAY + 35)
  expect(known(progress)).toBe(4)

  progress = session(progress, DAY + 42)
  expect(known(progress)).toBe(5)
})

test('a right answer outside review, in a new round of the node, makes no word known', () => {
  let progress = session(done('vocabulary-home', DAY), DAY + 3)
  const pool = POOLS['vocabulary-home'] ?? []

  // Every word of the node is answered right in a round a week later: the round is not its review.
  for (const question of pool) progress = applyAnswer(progress, 'vocabulary-home', question, 'right', DAY + 12)

  expect(known(progress)).toBe(0)
})

test('only words count: the node check of a grammar node that was right after 7 days is no word', () => {
  let progress = done('grammar-001', DAY)

  progress = session(session(progress, DAY + 3), DAY + 10)

  expect(known(progress)).toBe(0)
})

test('the words of a node that the curriculum does not have, or that was un-marked, are not counted', () => {
  const progress = session(session(done('vocabulary-home', DAY), DAY + 3), DAY + 10)

  expect(known(progress, curriculum('A1 grammar grammar-001'))).toBe(0)
  expect(known(unmarkDone(progress, 'vocabulary-home'))).toBe(0)
})
