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
  weakPoints,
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

/** The progress after "Tisch" was missed on `day` outside review: in a round of its node. */
function tischMissed(progress: Progress, day: number): Progress {
  const [tisch] = POOLS['vocabulary-home'] as [Question]
  return applyAnswer(progress, 'vocabulary-home', tisch, 'miss', day)
}

const tischOf = (progress: Progress) => progress.review['vocabulary-home']?.words?.Tisch

test('a word that was right after a gap of 1 day is not known yet', () => {
  // "Tisch" was missed on the day its node was done, so it is due the day after.
  const progress = session(tischMissed(done('vocabulary-home', DAY), DAY), DAY + 1)

  expect(tischOf(progress)).toMatchObject({ last: 'right', lastOn: DAY + 1 })
  expect(known(progress)).toBe(0)
})

test('a word that was right after a gap of 7 days is known', () => {
  const progress = session(done('vocabulary-home', DAY), DAY + 7)

  expect(known(progress)).toBe(5)
})

test('a word that was missed and then right after 1 day and after 7 days is known', () => {
  const afterOneDay = session(tischMissed(done('vocabulary-home', DAY), DAY), DAY + 1)

  const progress = session(afterOneDay, DAY + 8)

  expect(tischOf(progress)).toMatchObject({ last: 'right', lastOn: DAY + 8 })
  expect(known(progress)).toBe(5)
})

test('a word that was missed in its review after 7 days is not known, and the others are', () => {
  const progress = session(done('vocabulary-home', DAY), DAY + 7, ['Tisch', 'Lampe'])

  expect(known(progress)).toBe(3)
})

test('a known word that is missed later is not known any more, until it is right again after 7 days or more', () => {
  let progress = session(done('vocabulary-home', DAY), DAY + 7)
  expect(known(progress)).toBe(5)

  // The next review is after 21 days. "Stuhl" is missed in it, and then comes back after 1 and 7 days.
  progress = session(progress, DAY + 28, ['Stuhl'])
  expect(known(progress)).toBe(4)
  progress = session(progress, DAY + 29)
  expect(known(progress)).toBe(4)

  progress = session(progress, DAY + 36)
  expect(known(progress)).toBe(5)
})

test('a right answer outside review, in a new round of the node, makes no word known', () => {
  let progress = done('vocabulary-home', DAY)
  const pool = POOLS['vocabulary-home'] ?? []

  // Every word of the node is answered right in a round nine days later: the round is not its review.
  for (const question of pool) progress = applyAnswer(progress, 'vocabulary-home', question, 'right', DAY + 9)

  expect(known(progress)).toBe(0)
})

test('a missed word that is right on two later days outside review has left the weak points, and is not known', () => {
  const pool = POOLS['vocabulary-home'] ?? []
  let progress = tischMissed(done('vocabulary-home', DAY), DAY)

  // Every word is answered right in a round on each of the next two days: two right days for "Tisch".
  for (const day of [DAY + 1, DAY + 2]) {
    for (const question of pool) progress = applyAnswer(progress, 'vocabulary-home', question, 'right', day)
  }

  expect(weakPoints(progress)).toEqual([])
  // No review has asked it after 7 days or more.
  expect(known(progress)).toBe(0)
})

test('a word that left the weak points outside review comes back after 7 days, like a word that was not missed, and is known then', () => {
  const [tisch] = POOLS['vocabulary-home'] as [Question]
  let progress = tischMissed(done('vocabulary-home', DAY), DAY)
  progress = applyAnswer(progress, 'vocabulary-home', tisch, 'right', DAY + 1)
  progress = applyAnswer(progress, 'vocabulary-home', tisch, 'right', DAY + 2)

  expect(tischOf(progress)?.due).toBe(DAY + 2 + 7)

  progress = session(progress, DAY + 9)
  expect(tischOf(progress)).toMatchObject({ last: 'right', lastOn: DAY + 9, due: DAY + 9 + 21 })
  expect(known(progress)).toBe(5)
})

test('only words count: the node check of a grammar node that was right after 7 days is no word', () => {
  const progress = session(done('grammar-001', DAY), DAY + 7)

  expect(known(progress)).toBe(0)
})

test('the words of a node that the curriculum does not have, or that was un-marked, are not counted', () => {
  const progress = session(done('vocabulary-home', DAY), DAY + 7)

  expect(known(progress, curriculum('A1 grammar grammar-001'))).toBe(0)
  expect(known(unmarkDone(progress, 'vocabulary-home'))).toBe(0)
})
