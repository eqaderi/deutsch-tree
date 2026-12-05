/**
 * Word review: the words of a done vocabulary node enter review when its
 * round ends, and leave it when the node is un-marked. The day is passed in.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyRound,
  dueOn,
  emptyProgress,
  type Progress,
  REVIEW_SETTINGS,
  type Round,
  roundEnded,
  thingsInReview,
  unmarkDone,
  vocabularyPool,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { questions } from './questions.ts'
import { HOME } from './words.ts'

const DAY = 1000

/** The days until a missed word is due, and until a word that was not missed is. */
const SOON = REVIEW_SETTINGS.gaps[0] ?? 0
const LATER = REVIEW_SETTINGS.gaps[REVIEW_SETTINGS.firstStepWhenNotMissed] ?? 0

/** The pool of a vocabulary node of nine words: each asked from German and into German. */
const POOL = vocabularyPool(HOME)

/** The question of the pool that asks for `word` in German. */
function intoGerman(word: string): Question {
  const question = POOL.find((candidate) => candidate.type === 'word-for-meaning' && candidate.word === word)
  if (!question) throw new Error(`${word} is no word of this test`)
  return question
}

/** A round of a node that asks `asked` in their order, with these answers given. */
function played(asked: Question[], answers: string[]): Round {
  const start: Round = { of: 'node', questions: asked, queue: asked.map((_, place) => place), answered: [] }
  const round = answers.reduce(answerRound, start)
  if (!roundEnded(round)) throw new Error('the round of this test has not ended')
  return round
}

/** The words that are due on `day`, in the order of the alphabet. */
function wordsDue(progress: Progress, day: number): string[] {
  return dueOn(thingsInReview(progress), day)
    .map((thing) => thing.key)
    .sort()
}

/** A round that asks three of the nine words: "Tisch" right at the second try, "Lampe" missed once, "Stuhl" right. */
function threeWordsAsked(): Round {
  return played(
    [intoGerman('Tisch'), intoGerman('Lampe'), intoGerman('Stuhl')],
    ['Tisch', 'der Tisch', 'das Fenster', 'der Stuhl', 'die Lampe'],
  )
}

test('ending the round of a vocabulary node puts every word of the node into review, also those the round did not ask', () => {
  const progress = applyRound(emptyProgress(), 'vocabulary-home', threeWordsAsked(), DAY, POOL)

  expect(thingsInReview(progress).map((thing) => `${thing.nodeId} ${thing.kind} ${thing.key}`)).toEqual(
    // The two the round missed were saved first, as misses.
    ['Tisch', 'Lampe', 'Tür', 'Bett', 'Stuhl', 'Möbel', 'wohnen', 'kochen', 'groß'].map(
      (word) => `vocabulary-home word ${word}`,
    ),
  )
})

test('a word that the round missed, or got right only at the second try, is due the next day, every other word later', () => {
  const progress = applyRound(emptyProgress(), 'vocabulary-home', threeWordsAsked(), DAY, POOL)

  expect(wordsDue(progress, DAY)).toEqual([])
  expect(wordsDue(progress, DAY + SOON)).toEqual(['Lampe', 'Tisch'])
  expect(wordsDue(progress, DAY + LATER - 1)).toEqual(['Lampe', 'Tisch'])
  expect(wordsDue(progress, DAY + LATER)).toEqual(HOME.map((word) => word.word).sort())
})

test('the words the round missed are weak points, and the words that only entered review are not', () => {
  const progress = applyRound(emptyProgress(), 'vocabulary-home', threeWordsAsked(), DAY, POOL)

  expect(weakPoints(progress).map((point) => point.key)).toEqual(['Tisch', 'Lampe'])
})

test('a later round keeps the words where they stand in review, and puts in the ones that were not there', () => {
  // As progress saved before every word entered review has it: only the missed words.
  const before = applyRound(emptyProgress(), 'vocabulary-home', threeWordsAsked(), DAY)
  expect(thingsInReview(before).map((thing) => thing.key)).toEqual(['Tisch', 'Lampe'])
  const again = played([intoGerman('Stuhl')], ['der Stuhl'])

  const progress = applyRound(before, 'vocabulary-home', again, DAY + 10, POOL)

  expect(thingsInReview(progress)).toHaveLength(HOME.length)
  expect(wordsDue(progress, DAY + SOON)).toEqual(['Lampe', 'Tisch'])
  expect(wordsDue(progress, DAY + 10 + LATER - 1)).toEqual(['Lampe', 'Tisch'])
  expect(wordsDue(progress, DAY + 10 + LATER)).toHaveLength(HOME.length)
})

test('a round that was left before its end puts no word into review', () => {
  const left = answerRound(
    { of: 'node', questions: [intoGerman('Tisch'), intoGerman('Lampe')], queue: [0, 1], answered: [] },
    'der Tisch',
  )

  expect(applyRound(emptyProgress(), 'vocabulary-home', left, DAY, POOL)).toEqual(emptyProgress())
})

test('the round of a grammar node puts in what it missed and the check of the node, and no word', () => {
  const pool = questions(4)
  const round = played(pool, ['right', 'wrong', 'right', 'right', 'right'])

  const progress = applyRound(emptyProgress(), 'grammar-001', round, DAY, pool)

  expect(thingsInReview(progress)).toMatchObject([
    { nodeId: 'grammar-001', kind: 'missed-question', key: 'q2' },
    { nodeId: 'grammar-001', kind: 'node-check' },
  ])
})

test('un-marking a vocabulary node takes its words out of review, and only its own', () => {
  const others = vocabularyPool(HOME.slice(0, 4))
  let progress = applyRound(emptyProgress(), 'vocabulary-home', threeWordsAsked(), DAY, POOL)
  progress = applyRound(progress, 'vocabulary-other', played([others[0] as Question], ['Tisch']), DAY, others)

  progress = unmarkDone(progress, 'vocabulary-home')

  expect(new Set(thingsInReview(progress).map((thing) => thing.nodeId))).toEqual(new Set(['vocabulary-other']))
  expect(thingsInReview(progress)).toHaveLength(4)
})
