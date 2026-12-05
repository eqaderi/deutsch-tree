/**
 * The two made questions that a node check asks: "hear and type" (the
 * learner hears a short example and types it) and "say it in German" (the
 * learner reads a translation, says the German, and marks how close they
 * were). Which examples give one, how an answer is checked, and what
 * switching listening off and simple German leave out.
 */
import { expect, test } from 'vitest'
import type { HeardExample } from '../../src/content-model/index.ts'
import {
  askable,
  askedInARound,
  checkAnswer,
  hearAndChooseQuestions,
  hearAndTypeQuestions,
  isAnswered,
  isMade,
  isMarkedByLearner,
  LISTENING_IN_A_ROUND,
  rightAnswer,
  sayItInGermanQuestions,
  startRound,
} from '../../src/learning-engine/index.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'

/** A recording that stands for the one a page plays: these tests play nothing. */
const audioOf = (text: string) =>
  ({
    key: `key of ${text}`,
    voice: 'thorsten',
    text,
    byVoice: { thorsten: `t ${text}`, kerstin: `k ${text}` },
  }) as const

const example = (de: string, en: string, fa: string): HeardExample => ({ de, en, fa, audio: audioOf(de) })

/** The examples of an invented grammar node. The last has nine words. */
const EXAMPLES = [
  example('Ich wohne in Berlin.', 'I live in Berlin.', 'من در برلین زندگی می‌کنم.'),
  example('Hallo Tom, wie geht es dir?', 'Hello Tom, how are you?', 'سلام تام، حالت چطور است؟'),
  example('Er kommt aus Wien.', 'He comes from Vienna.', 'او اهل وین است.'),
  example('Wir lernen Deutsch.', 'We are learning German.', 'ما آلمانی یاد می‌گیریم.'),
  example('Ich bin müde, weil ich heute viel gearbeitet habe.', 'I am tired because I worked a lot today.', 'خسته‌ام.'),
]

const typed = (sentence: string) => {
  const question = hearAndTypeQuestions([example(sentence, 'A sentence.', 'یک جمله.')])[0]
  if (!question) throw new Error(`no question was made of “${sentence}”`)
  return question
}

/** The words of the sentence that a wrong answer marks as different. */
const marked = (sentence: string, answer: string) =>
  checkAnswer(typed(sentence), answer)
    .words?.filter((word) => word.differs)
    .map((word) => word.text)

test('"hear and type" is made of each example of eight words at most, with the recording of the example', () => {
  const questions = hearAndTypeQuestions(EXAMPLES)

  expect(questions.map((question) => question.prompt)).toEqual([
    'Ich wohne in Berlin.',
    'Hallo Tom, wie geht es dir?',
    'Er kommt aus Wien.',
    'Wir lernen Deutsch.',
  ])
  expect(questions[0]).toMatchObject({ type: 'hear-and-type', audio: EXAMPLES[0]?.audio })
  expect(questions.every(isMade)).toBe(true)
  expect(new Set(questions.map((question) => question.id)).size).toBe(4)
  // Eight words are still short; a mark that stands alone is no word.
  expect(hearAndTypeQuestions([example('Eins zwei drei vier – fünf sechs sieben acht!', 'x', 'x')])).toHaveLength(1)
  expect(hearAndTypeQuestions([example('Eins zwei drei vier fünf sechs sieben acht neun.', 'x', 'x')])).toEqual([])
  // A sentence that stands twice among the examples is one sentence.
  expect(hearAndTypeQuestions([...EXAMPLES, ...EXAMPLES])).toHaveLength(4)
  // A number written in digits is heard as a word: nobody can tell how the sentence writes it.
  expect(hearAndTypeQuestions([example('Ein Kaffee kostet 2 Euro.', 'x', 'x')])).toEqual([])
  expect(hearAndTypeQuestions([example('Ein Kaffee kostet zwei Euro.', 'x', 'x')])).toHaveLength(1)
})

test('a heard sentence is the same sentence whichever question asks it', () => {
  const [chosen] = hearAndChooseQuestions(EXAMPLES)
  const [typedOne] = hearAndTypeQuestions(EXAMPLES)

  expect(typedOne?.sentence).toBe(chosen?.sentence)
  expect(typedOne?.id).not.toBe(chosen?.id)
})

test('"hear and type" is right when the words are typed in their order: capitals, commas and the marks at the end are not required', () => {
  const question = typed('Hallo Tom, wie geht es dir?')

  expect(isAnswered(question, undefined)).toBe(false)
  expect(isAnswered(question, 'hallo')).toBe(true)
  expect(checkAnswer(question, 'Hallo Tom, wie geht es dir?')).toMatchObject({ correct: true, notes: [] })
  expect(checkAnswer(question, 'hallo tom wie geht es dir')).toMatchObject({ correct: true, notes: [] })
  expect(checkAnswer(question, '  HALLO  Tom,   wie geht es dir!! ')).toMatchObject({ correct: true, notes: [] })
  expect(checkAnswer(question, 'Hallo, Tom. Wie geht es dir?').correct).toBe(true)
  expect(checkAnswer(question, 'hallo tom wie geht es dir').words).toBeUndefined()
  expect(checkAnswer(question, undefined).correct).toBe(false)
  expect(checkAnswer(question, '   ').correct).toBe(false)
  expect(rightAnswer(question)).toBe('Hallo Tom, wie geht es dir?')
  // A mark inside a word is part of the word.
  expect(checkAnswer(typed('Wie geht’s?'), "wie geht's").correct).toBe(true)
  expect(checkAnswer(typed('Wie geht’s?'), 'wie gehts').correct).toBe(false)
})

test('an umlaut written with its substitute is accepted with the note of every typed answer', () => {
  const question = typed('Er ist nicht müde.')

  expect(checkAnswer(question, 'er ist nicht muede')).toEqual({
    correct: true,
    notes: ['umlaut-substitute'],
    accepted: 'Er ist nicht müde.',
  })
  expect(checkAnswer(question, 'er ist nicht mude').correct).toBe(false)
})

test('a wrong "hear and type" reports the sentence word by word, and which of its words differ from what was typed', () => {
  const question = typed('Ich habe kein Auto.')

  // One word typed wrong.
  expect(checkAnswer(question, 'ich habe ein Auto')).toEqual({
    correct: false,
    notes: [],
    words: [
      { text: 'Ich', differs: false },
      { text: 'habe', differs: false },
      { text: 'kein', differs: true },
      { text: 'Auto.', differs: false },
    ],
  })
  // A word left out, and the words after it are still found.
  expect(marked('Ich habe kein Auto.', 'ich kein auto')).toEqual(['habe'])
  // Two words in the wrong order: one of them is not where it belongs.
  expect(marked('Ich habe kein Auto.', 'ich kein habe auto')).toHaveLength(1)
  // Nothing of the sentence.
  expect(marked('Ich habe kein Auto.', 'falsch')).toEqual(['Ich', 'habe', 'kein', 'Auto.'])
  // A word too many is wrong, though every word of the sentence was typed.
  expect(checkAnswer(question, 'ich habe heute kein auto').correct).toBe(false)
  expect(marked('Ich habe kein Auto.', 'ich habe heute kein auto')).toEqual([])
  // A missing letter is a different word: nothing is forgiven but capitals and marks.
  expect(marked('Hallo Tom, wie geht es dir?', 'hallo tom wi geht es dir')).toEqual(['wie'])
})

test('"say it in German" shows the translation of an example in each language that has one, and the app checks no text', () => {
  const questions = sayItInGermanQuestions(EXAMPLES)

  // Every example gives one, a long one too: the learner says it and types nothing.
  expect(questions.map((question) => question.prompt)).toEqual(EXAMPLES.map((one) => one.de))
  expect(questions[0]).toMatchObject({
    type: 'say-it-in-german',
    prompt: 'Ich wohne in Berlin.',
    meaning: { en: 'I live in Berlin.', fa: 'من در برلین زندگی می‌کنم.' },
    audio: EXAMPLES[0]?.audio,
  })
  expect(Object.keys(questions[0]?.meaning ?? {}).sort()).toEqual(['en', 'fa'])
  expect(questions.every(isMade)).toBe(true)
  expect(sayItInGermanQuestions([...EXAMPLES, ...EXAMPLES])).toHaveLength(EXAMPLES.length)
  const ids = [...hearAndChooseQuestions(EXAMPLES), ...hearAndTypeQuestions(EXAMPLES), ...questions].map(({ id }) => id)
  expect(new Set(ids).size).toBe(ids.length)
})

test('the learner marks "say it in German": "I had it" is right, "almost" and "not yet" are misses', () => {
  const [question] = sayItInGermanQuestions(EXAMPLES)
  if (!question) throw new Error('no question was made')

  expect(isMarkedByLearner(question)).toBe(true)
  expect(isMarkedByLearner(typed('Ich wohne in Berlin.'))).toBe(false)
  expect(checkAnswer(question, 'had-it')).toEqual({ correct: true, notes: [] })
  expect(checkAnswer(question, 'almost')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(question, 'not-yet')).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(question, undefined).correct).toBe(false)
  // What the learner typed is not an answer: only their mark is.
  expect(isAnswered(question, undefined)).toBe(false)
  expect(isAnswered(question, 'Ich wohne in Berlin.')).toBe(false)
  expect(checkAnswer(question, 'Ich wohne in Berlin.').correct).toBe(false)
  expect(isAnswered(question, 'almost')).toBe(true)
  expect(rightAnswer(question)).toBe('Ich wohne in Berlin.')
})

test('with listening switched off "hear and type" is left out; in simple German "say it in German" is, and "hear and type" stays', () => {
  const made = [
    ...hearAndChooseQuestions(EXAMPLES),
    ...hearAndTypeQuestions(EXAMPLES),
    ...sayItInGermanQuestions(EXAMPLES),
  ]
  const types = (asking: Parameters<typeof askable>[1]) => [
    ...new Set(askable(made, asking).map((question) => question.type)),
  ]

  expect(types({ listening: true, language: 'fa' })).toEqual(['hear-and-choose', 'hear-and-type', 'say-it-in-german'])
  expect(types({ listening: false, language: 'en' })).toEqual(['say-it-in-german'])
  expect(types({ listening: true, language: 'de' })).toEqual(['hear-and-type'])
  expect(types({ listening: false, language: 'de' })).toEqual([])
})

test('a round of a node asks neither of the two: they are for the checks of the node', () => {
  const made = [
    ...hearAndChooseQuestions(EXAMPLES),
    ...hearAndTypeQuestions(EXAMPLES),
    ...sayItInGermanQuestions(EXAMPLES),
  ]

  expect(new Set(askedInARound(made).map((question) => question.type))).toEqual(new Set(['hear-and-choose']))
  for (const seed of [1, 2, 3, 4, 5]) {
    const round = startRound(questions(20), 10, seededRandom(seed), made)
    const types = new Set(round.questions.map((question) => question.type))
    expect(types.has('hear-and-type') || types.has('say-it-in-german')).toBe(false)
    expect(round.questions).toHaveLength(10 + LISTENING_IN_A_ROUND.sentences)
  }
})
