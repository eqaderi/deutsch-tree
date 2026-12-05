import { expect, test } from 'vitest'
import type { Question, VocabularyWord } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyRound,
  type Checkpoint,
  checkpointRound,
  countedAnswers,
  emptyProgress,
  isDone,
  isRightAtSecondTry,
  questionAnswered,
  type Round,
  roundEnded,
  roundQuestion,
  roundResult,
  scoreCheckpoint,
  startRound,
  timesAsked,
  vocabularyPool,
} from '../../src/learning-engine/index.ts'
import { typedAnswer } from './questions.ts'
import { seededRandom } from './random.ts'
import { BETT, LAMPE, STUHL, TISCH, TUER, word } from './words.ts'

/** The day of every round here: these tests are not about days. */
const DAY = 1000

/** The questions that ask for each of the words in German, in the order of the words. */
function intoGerman(words: VocabularyWord[]): Question[] {
  return vocabularyPool(words).filter((question) => question.type === 'word-for-meaning')
}

/** A round of a node that asks for the words in German, each once, in the order of the words. */
function roundOfWords(words: VocabularyWord[]): Round {
  const questions = intoGerman(words)
  return { of: 'node', questions, queue: questions.map((_, place) => place), answered: [] }
}

const DANK = word({ word: 'Dank', class: 'noun', article: 'der', number: 'singular-only', tooCloseTo: ['danke'] })
const DANKE = word({ word: 'danke', class: 'interjection', tooCloseTo: ['Dank'] })

test('a near miss gives a second try: the round asks the same question at once and says what the fault is', () => {
  let round = roundOfWords([TISCH, LAMPE, STUHL])
  expect(roundQuestion(round)).toMatchObject({ place: 0, again: false })
  expect(roundQuestion(round)?.secondTry).toBeUndefined()

  round = answerRound(round, 'Tisch')

  expect(round.answered.at(-1)).toMatchObject({
    place: 0,
    answer: 'Tisch',
    correct: false,
    nearMiss: { kind: 'article' },
  })
  // The same question, not asked "again": it is still its first time.
  expect(roundQuestion(round)).toMatchObject({ place: 0, again: false, secondTry: { kind: 'article' } })
  expect(round.queue).toEqual([0, 1, 2])
})

test.each([
  ['the article', [TISCH, LAMPE], 'das Tisch', { kind: 'article' }],
  ['one letter', [LAMPE, TISCH], 'die Lampa', { kind: 'letter' }],
  ['a sibling word', [DANK, DANKE], 'danke', { kind: 'sibling', word: 'danke', class: 'interjection' }],
] as const)('the second try after a near miss of %s names that fault', (_kind, words, typed, hint) => {
  const round = answerRound(roundOfWords([...words]), typed)

  expect(roundQuestion(round)?.secondTry).toEqual(hint)
})

test('right at the second try counts as right for the round: the question does not come back', () => {
  let round = roundOfWords([TISCH, LAMPE, STUHL])
  round = answerRound(round, 'Tisch')
  round = answerRound(round, 'der Tisch')

  expect(round.answered.at(-1)).toEqual({
    place: 0,
    answer: 'der Tisch',
    correct: true,
    notes: [],
    accepted: 'der Tisch',
    secondTry: true,
  })
  expect(round.queue).toEqual([1, 2])
  expect(roundQuestion(round)).toMatchObject({ place: 1, again: false })
  expect(roundQuestion(round)?.secondTry).toBeUndefined()

  round = answerRound(round, 'die Lampe')
  round = answerRound(round, 'der Stuhl')
  expect(roundEnded(round)).toBe(true)
  expect(isDone(applyRound(emptyProgress(), 'vocabulary-001', round, DAY), 'vocabulary-001')).toBe(true)
})

test('a second wrong try is a miss: there is no third try, and the question comes back later', () => {
  let round = roundOfWords([TISCH, LAMPE, STUHL, BETT, TUER])
  round = answerRound(round, 'Tisch')
  // A near miss again, at the second try.
  round = answerRound(round, 'das Tisch')

  expect(round.answered.at(-1)).toEqual({
    place: 0,
    answer: 'das Tisch',
    correct: false,
    notes: [],
    secondTry: true,
  })
  expect(roundQuestion(round)).toMatchObject({ place: 1, again: false })
  expect(roundQuestion(round)?.secondTry).toBeUndefined()
  // After three other questions, as any miss.
  expect(round.queue).toEqual([1, 2, 3, 0, 4])
})

test('a question that comes back after a miss is asked again, and a near miss of it gets a second try again', () => {
  let round = roundOfWords([TISCH, LAMPE])
  round = answerRound(round, 'Tisch')
  round = answerRound(round, 'falsch')
  round = answerRound(round, 'die Lampe')
  expect(roundQuestion(round)).toMatchObject({ place: 0, again: true })
  expect(roundQuestion(round)?.secondTry).toBeUndefined()

  round = answerRound(round, 'die Tisch')
  expect(roundQuestion(round)).toMatchObject({ place: 0, again: true, secondTry: { kind: 'article' } })

  round = answerRound(round, 'der Tisch')
  expect(roundEnded(round)).toBe(true)
})

test('the question just answered says whether the round had asked it before, and a second try is the same asking', () => {
  let round = roundOfWords([TISCH, LAMPE])
  expect(questionAnswered(round)).toBeUndefined()

  round = answerRound(round, 'Tisch')
  expect(questionAnswered(round)).toMatchObject({ place: 0, again: false })
  round = answerRound(round, 'falsch')
  expect(questionAnswered(round)).toMatchObject({ place: 0, again: false })
  expect(timesAsked(round, 0)).toBe(1)

  round = answerRound(round, 'die Lampe')
  expect(questionAnswered(round)).toMatchObject({ place: 1, again: false })
  round = answerRound(round, 'der Tisch')
  expect(questionAnswered(round)).toMatchObject({ place: 0, again: true })
  expect(timesAsked(round, 0)).toBe(2)
})

test('a miss that is no near miss gets no second try', () => {
  let round = roundOfWords([TISCH, LAMPE])
  round = answerRound(round, 'der Hund')

  expect(roundQuestion(round)).toMatchObject({ place: 1 })
  expect(roundQuestion(round)?.secondTry).toBeUndefined()
})

test('a grammar or phrases question never gets a second try, however close the answer', () => {
  let round = startRound([typedAnswer('t1', ['mit dem Tisch']), typedAnswer('t2', ['wohnen'])], 2, seededRandom(1))
  const first = roundQuestion(round)?.question

  round = answerRound(round, first?.id === 't1' ? 'mit den Tisch' : 'wohnnen')

  expect(round.answered.at(-1)?.nearMiss).toBeUndefined()
  expect(roundQuestion(round)?.question).not.toBe(first)
  expect(roundQuestion(round)?.secondTry).toBeUndefined()
})

test('the result of a round lists a word right at the second try apart: not right at the first try, and not missed', () => {
  let round = roundOfWords([TISCH, LAMPE, STUHL, BETT])
  // Right at the second try.
  round = answerRound(round, 'Tisch')
  round = answerRound(round, 'der Tisch')
  // Wrong at the second try too: a miss, which comes back last.
  round = answerRound(round, 'die Lampa')
  round = answerRound(round, 'die Lampo')
  // Right at once, and a plain miss.
  round = answerRound(round, 'der Stuhl')
  round = answerRound(round, 'der Hund')
  round = answerRound(round, 'die Lampe')
  round = answerRound(round, 'das Bett')
  expect(roundEnded(round)).toBe(true)

  const result = roundResult(round)

  expect(result).toMatchObject({ total: 4, rightAtFirstTry: 1, rightAtSecondTry: 1 })
  const [tisch, lampe, stuhl, bett] = result.questions
  // The engine reports the near miss, so that review can count it as a miss.
  expect(tisch).toMatchObject({
    answer: 'Tisch',
    correct: false,
    nearMiss: { kind: 'article' },
    secondTry: { answer: 'der Tisch', correct: true },
  })
  expect(lampe).toMatchObject({
    answer: 'die Lampa',
    correct: false,
    nearMiss: { kind: 'letter' },
    secondTry: { answer: 'die Lampo', correct: false },
  })
  expect(stuhl).toMatchObject({ answer: 'der Stuhl', correct: true })
  expect(stuhl?.secondTry).toBeUndefined()
  expect(bett).toMatchObject({ answer: 'der Hund', correct: false })
  expect(bett?.nearMiss).toBeUndefined()
  expect(bett?.secondTry).toBeUndefined()
})

test('a slip accepted with a note at the second try is right, and keeps its note', () => {
  let round = roundOfWords([TUER])
  round = answerRound(round, 'Tür')
  round = answerRound(round, 'die Tuer')

  expect(roundEnded(round)).toBe(true)
  expect(roundResult(round).questions[0]?.secondTry).toEqual({
    answer: 'die Tuer',
    correct: true,
    notes: ['umlaut-substitute'],
    accepted: 'die Tür',
  })
})

/** A checkpoint that asks for the words in German, each of its own node. */
function checkpointOf(words: VocabularyWord[]): Checkpoint {
  const questions = intoGerman(words).map((question, index) => ({ nodeId: `vocabulary-00${index + 1}`, question }))
  return { questions, nodeIds: questions.map(({ nodeId }) => nodeId) }
}

test('a checkpoint gives the second try too, and still asks nothing again after it', () => {
  const checkpoint = checkpointOf([TISCH, LAMPE, STUHL])
  let round = checkpointRound(checkpoint)

  round = answerRound(round, 'Tisch')
  expect(roundQuestion(round)).toMatchObject({ place: 0, secondTry: { kind: 'article' } })
  round = answerRound(round, 'der Tisch')
  round = answerRound(round, 'Lampe')
  round = answerRound(round, 'das Lampe')
  expect(roundQuestion(round)).toMatchObject({ place: 2, again: false })
  round = answerRound(round, 'der Hund')

  expect(roundEnded(round)).toBe(true)
  // What counts for each question is its second try where it had one.
  expect(countedAnswers(round)).toEqual(['der Tisch', 'das Lampe', 'der Hund'])
  const result = scoreCheckpoint(checkpoint, countedAnswers(round))
  expect(result).toMatchObject({ total: 3, correct: 1 })
  expect(result.nodesToRevisit.map((node) => node.nodeId)).toEqual(['vocabulary-002', 'vocabulary-003'])
  // The word that was right at the second try counts as right, and the round still says which one it was.
  expect(roundResult(round)).toMatchObject({ total: 3, rightAtFirstTry: 0, rightAtSecondTry: 1 })
  expect(
    roundResult(round)
      .questions.filter(isRightAtSecondTry)
      .map((item) => [item.question.id, item.answer, item.secondTry?.answer]),
  ).toEqual([[checkpoint.questions[0]?.question.id, 'Tisch', 'der Tisch']])
})
