import { expect, test } from 'vitest'
import type { Question, VocabularyWord, WordForMeaningQuestion } from '../../src/content-model/index.ts'
import { checkAnswer, vocabularyPool } from '../../src/learning-engine/index.ts'
import { typedAnswer, typedGapFill } from './questions.ts'
import { HOME, word } from './words.ts'

/** The question of the words' pool that gives a meaning and asks for `headword` in German. */
function intoGerman(words: VocabularyWord[], headword: string): WordForMeaningQuestion {
  const question = vocabularyPool(words).find(
    (one: Question) => one.type === 'word-for-meaning' && one.word === headword,
  )
  if (question?.type !== 'word-for-meaning') throw new Error(`the pool does not ask for ${headword}`)
  return question
}

test('a noun typed with another article, or with none, is a near miss of the article', () => {
  const tisch = intoGerman(HOME, 'Tisch')

  expect(checkAnswer(tisch, 'Tisch')).toEqual({ correct: false, notes: [], nearMiss: { kind: 'article' } })
  expect(checkAnswer(tisch, 'das Tisch').nearMiss).toEqual({ kind: 'article' })
  expect(checkAnswer(tisch, 'die Tisch').nearMiss).toEqual({ kind: 'article' })
  // The right word, whatever stands for its article.
  expect(checkAnswer(tisch, 'den Tisch').nearMiss).toEqual({ kind: 'article' })
  expect(checkAnswer(tisch, 'ein Tisch').nearMiss).toEqual({ kind: 'article' })
  // With its article it is right, and no near miss.
  expect(checkAnswer(tisch, 'der Tisch')).toEqual({ correct: true, notes: [], accepted: 'der Tisch' })
})

test('a name that takes no article, typed with one, is a near miss of the article too', () => {
  const deutschland = word({ word: 'Deutschland', class: 'noun', number: 'singular-only' })

  expect(checkAnswer(intoGerman([...HOME, deutschland], 'Deutschland'), 'das Deutschland').nearMiss).toEqual({
    kind: 'article',
  })
})

test('the article is only checked on a noun: a verb typed with an article is a miss', () => {
  expect(checkAnswer(intoGerman(HOME, 'wohnen'), 'das wohnen')).toEqual({ correct: false, notes: [] })
})

test('the noun is told from its article whatever its capitals and its umlaut substitutes', () => {
  const moebel = intoGerman(HOME, 'Möbel')

  expect(checkAnswer(moebel, 'moebel').nearMiss).toEqual({ kind: 'article' })
  expect(checkAnswer(moebel, 'das Möbel').nearMiss).toEqual({ kind: 'article' })
})

test.each([
  ['one letter changed', 'die Lampa'],
  ['one letter missing', 'die Lmpe'],
  ['one letter added', 'die Lammpe'],
  ['two neighbouring letters swapped', 'die Lapme'],
  ['one letter wrong and a capital missing', 'die lampa'],
])('%s in a word of five letters or more is a near miss of a letter', (_fault, typed) => {
  expect(checkAnswer(intoGerman(HOME, 'Lampe'), typed)).toEqual({
    correct: false,
    notes: [],
    nearMiss: { kind: 'letter' },
  })
})

test.each([
  ['two letters changed', 'die Lumpa'],
  ['two letters missing', 'die Lme'],
  ['two letters that are not neighbours swapped', 'die Lpmae'],
  ['a letter wrong and the article missing', 'Lampa'],
  ['another word', 'der Hund'],
])('%s is a miss, not a near miss', (_fault, typed) => {
  expect(checkAnswer(intoGerman(HOME, 'Lampe'), typed)).toEqual({ correct: false, notes: [] })
})

test('one wrong letter counts only in a word of five letters or more, counted without its article', () => {
  // "Tisch" and "Stuhl" have five letters, "Bett" has four and "Tür" three.
  expect(checkAnswer(intoGerman(HOME, 'Tisch'), 'der Tich').nearMiss).toEqual({ kind: 'letter' })
  expect(checkAnswer(intoGerman(HOME, 'Stuhl'), 'der Sthul').nearMiss).toEqual({ kind: 'letter' })
  expect(checkAnswer(intoGerman(HOME, 'Bett'), 'das Bet')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(intoGerman(HOME, 'Bett'), 'das Bte')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(intoGerman(HOME, 'Tür'), 'die Tur')).toEqual({ correct: false, notes: [] })
})

test('a reflexive verb is counted without its "sich", and a letter of it may be wrong', () => {
  const freuen = word({ word: 'freuen', class: 'verb', reflexive: 'sich' })

  expect(checkAnswer(intoGerman([...HOME, freuen], 'freuen'), 'sich freun').nearMiss).toEqual({ kind: 'letter' })
})

test('one wrong letter is no typing slip when what was typed is another word of the node', () => {
  const kuchen = word({ word: 'Kuchen', class: 'noun', article: 'der', plural: 'Kuchen' })
  const mutter = word({ word: 'Mutter', class: 'noun', article: 'die', plural: 'Mütter' })
  const butter = word({ word: 'Butter', class: 'noun', article: 'die', number: 'singular-only' })
  const words = [...HOME, kuchen, mutter, butter]

  // "kuchen" is one letter from "kochen", and it is the node's word "der Kuchen", typed without its article.
  expect(checkAnswer(intoGerman(words, 'kochen'), 'kuchen')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(intoGerman(words, 'kochen'), 'Kuchen')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(intoGerman(words, 'Mutter'), 'die Butter')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(intoGerman(words, 'Mutter'), 'die butter')).toEqual({ correct: false, notes: [] })
  // Another wrong letter of the same words is still a slip.
  expect(checkAnswer(intoGerman(words, 'kochen'), 'kocken').nearMiss).toEqual({ kind: 'letter' })
  expect(checkAnswer(intoGerman(words, 'Mutter'), 'die Muttre').nearMiss).toEqual({ kind: 'letter' })
  // In a node without the other word, the same typing is a slip.
  expect(checkAnswer(intoGerman(HOME, 'kochen'), 'kuchen').nearMiss).toEqual({ kind: 'letter' })
})

/** *der Dank*, *danke* and *danken* are sibling words; *danken* also accepts *sich bedanken*. */
const DANK = word({ word: 'Dank', class: 'noun', article: 'der', number: 'singular-only', tooCloseTo: ['danke'] })
const DANKE = word({ word: 'danke', class: 'interjection', tooCloseTo: ['Dank', 'danken'] })
const DANKEN = word({ word: 'danken', class: 'verb', alsoAccepted: ['sich bedanken'] })
const THANKS = [...HOME, DANK, DANKE, DANKEN]

test('a sibling word is a near miss that names the word typed and its kind', () => {
  expect(checkAnswer(intoGerman(THANKS, 'Dank'), 'danke')).toEqual({
    correct: false,
    notes: [],
    nearMiss: { kind: 'sibling', word: 'danke', class: 'interjection' },
  })
  expect(checkAnswer(intoGerman(THANKS, 'danke'), 'der Dank').nearMiss).toEqual({
    kind: 'sibling',
    word: 'der Dank',
    class: 'noun',
  })
})

test('two words are siblings whichever of them names the other', () => {
  // Only "danke" names "danken".
  expect(checkAnswer(intoGerman(THANKS, 'danken'), 'danke').nearMiss).toEqual({
    kind: 'sibling',
    word: 'danke',
    class: 'interjection',
  })
  // "danken" is one letter from "danke", and still the sibling, not a slip.
  expect(checkAnswer(intoGerman(THANKS, 'danke'), 'danken').nearMiss).toEqual({
    kind: 'sibling',
    word: 'danken',
    class: 'verb',
  })
  // "der Dank" and "danken" do not name each other.
  expect(checkAnswer(intoGerman(THANKS, 'Dank'), 'danken')).toEqual({ correct: false, notes: [] })
})

test('one of a sibling word’s accepted answers is a near miss too, named as it was typed', () => {
  expect(checkAnswer(intoGerman(THANKS, 'danke'), 'sich bedanken').nearMiss).toEqual({
    kind: 'sibling',
    word: 'sich bedanken',
    class: 'verb',
  })
})

test('a sibling word is known with the slips of a typed answer, and without its article', () => {
  // A capital too many: the near miss names the sibling as it is written.
  expect(checkAnswer(intoGerman(THANKS, 'Dank'), 'Danke').nearMiss).toEqual({
    kind: 'sibling',
    word: 'danke',
    class: 'interjection',
  })
  expect(checkAnswer(intoGerman(THANKS, 'danke'), 'Dank').nearMiss).toEqual({
    kind: 'sibling',
    word: 'der Dank',
    class: 'noun',
  })
})

test('a sibling word that the word also accepts is simply right, and without its article it is the article', () => {
  const oma = word({ word: 'Oma', class: 'noun', article: 'die', alsoAccepted: ['die Großmutter'] })
  const grossmutter = word({
    word: 'Großmutter',
    class: 'noun',
    article: 'die',
    alsoAccepted: ['die Oma'],
    tooCloseTo: ['Oma'],
  })
  const question = intoGerman([oma, grossmutter], 'Großmutter')

  expect(checkAnswer(question, 'die Oma')).toEqual({ correct: true, notes: [], accepted: 'die Oma' })
  expect(checkAnswer(question, 'Oma').nearMiss).toEqual({ kind: 'article' })
})

test('the slips accepted with a note stay right, with their notes and no near miss', () => {
  expect(checkAnswer(intoGerman(HOME, 'Tür'), 'die Tuer')).toEqual({
    correct: true,
    notes: ['umlaut-substitute'],
    accepted: 'die Tür',
  })
  expect(checkAnswer(intoGerman(HOME, 'Tür'), 'Die tür')).toEqual({
    correct: true,
    notes: ['capitalisation'],
    accepted: 'die Tür',
  })
  expect(checkAnswer(intoGerman(HOME, 'Möbel'), 'Die Moebel')).toEqual({
    correct: true,
    notes: ['umlaut-substitute', 'capitalisation'],
    accepted: 'die Möbel',
  })
})

test('a grammar or phrases question has no near miss: one letter is often the whole point', () => {
  const dem = typedAnswer('t1', ['mit dem Tisch'])
  const gap = typedGapFill('t2', ['wohnen'])

  expect(checkAnswer(dem, 'mit den Tisch')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(dem, 'mit Tisch')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(gap, 'wohnnen')).toEqual({ correct: false, notes: [] })
})

test('no text, or only spaces, is a miss', () => {
  expect(checkAnswer(intoGerman(HOME, 'Lampe'), '  ')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(intoGerman(HOME, 'Lampe'), undefined)).toEqual({ correct: false, notes: [] })
})
