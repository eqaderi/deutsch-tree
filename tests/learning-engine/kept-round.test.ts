import { expect, test } from 'vitest'
import {
  answerRound,
  keptRound,
  type Round,
  roundEnded,
  roundQuestion,
  roundResult,
  startRound,
  vocabularyPool,
} from '../../src/learning-engine/index.ts'
import { multipleChoice, questions } from './questions.ts'
import { seededRandom } from './random.ts'
import { HOME } from './words.ts'

/** A round as a device keeps it: written as text and read back. */
function saved(round: Round): unknown {
  return JSON.parse(JSON.stringify(round))
}

test('a round in progress that was kept goes on at the same question with the same answers', () => {
  const pool = vocabularyPool(HOME)
  let round = startRound(pool, 6, seededRandom(21))
  round = answerRound(round, 'falsch')
  round = answerRound(round, 'falsch')
  const asked = roundQuestion(round)

  const kept = keptRound(saved(round), pool)

  expect(kept).toEqual(round)
  expect(kept && roundQuestion(kept)).toEqual(asked)
  expect(kept && roundResult(kept)).toEqual(roundResult(round))
})

test('a kept round waits for its second try as it did', () => {
  const pool = vocabularyPool(HOME).filter(
    (question) => question.type === 'word-for-meaning' && question.word === 'Tisch',
  )
  const round = answerRound(startRound(pool, 1, seededRandom(23)), 'Tisch')

  const kept = keptRound(saved(round), pool)

  expect(kept && roundQuestion(kept)).toMatchObject({ place: 0, secondTry: { kind: 'article' } })
})

test('a kept round whose question has changed in the pool, or has left it, is not gone on with', () => {
  const pool = questions(5)
  const round = answerRound(startRound(pool, 5, seededRandom(24)), 'right')

  const changed = pool.map((question) => (question.id === 'q3' ? multipleChoice('q3', 'right', ['other']) : question))
  expect(keptRound(saved(round), changed)).toBeUndefined()
  expect(keptRound(saved(round), pool.slice(1))).toBeUndefined()
  // The pool as it was: the round goes on.
  expect(keptRound(saved(round), pool)).toEqual(round)
  // More questions in the pool do not matter.
  expect(keptRound(saved(round), questions(8))).toEqual(round)
})

test('a round that has ended is not kept: there is nothing to go on with', () => {
  const pool = questions(2)
  let round = startRound(pool, 2, seededRandom(25))
  round = answerRound(round, 'right')
  round = answerRound(round, 'right')
  expect(roundEnded(round)).toBe(true)

  expect(keptRound(saved(round), pool)).toBeUndefined()
})

test.each([
  ['nothing', null],
  ['text', 'round'],
  ['a list', []],
  ['an object that is no round', { of: 'node' }],
  ['a round of something else', { of: 'exam', questions: [], queue: [0], answered: [] }],
])('%s in place of a kept round is no round', (_what, value) => {
  expect(keptRound(value, questions(3))).toBeUndefined()
})

test('a kept round that names a question it does not have is no round', () => {
  const pool = questions(3)
  const round = answerRound(startRound(pool, 3, seededRandom(26)), 'right')
  const broken = (change: Partial<Round>) => saved({ ...round, ...change })

  expect(keptRound(broken({ queue: [1, 7] }), pool)).toBeUndefined()
  expect(keptRound(broken({ queue: [1, 1] }), pool)).toBeUndefined()
  expect(
    keptRound(broken({ answered: [{ place: 5, answer: 'right', correct: true, notes: [] }] }), pool),
  ).toBeUndefined()
  expect(keptRound(broken({ answered: 'none' as never }), pool)).toBeUndefined()
})
