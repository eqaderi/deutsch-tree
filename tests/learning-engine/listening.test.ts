/**
 * Listening questions in a round: how a made question is checked, how many a
 * round asks, what switching them off and simple German leave out, and what
 * an answer by ear does to the progress. The randomness and the day are
 * passed in.
 */
import { expect, test } from 'vitest'
import type { HeardExample, HeardWord, Question, VocabularyWord } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyRound,
  asAsked,
  askable,
  checkAnswer,
  drawQuestions,
  emptyProgress,
  germanToPlay,
  hearAndChooseQuestions,
  hearAWordQuestions,
  isAnswered,
  isMade,
  keptRound,
  LISTENING_IN_A_ROUND,
  type Round,
  rightAnswer,
  roundAsking,
  roundEnded,
  roundQuestion,
  roundResult,
  sentencesUnderstoodByEar,
  startRound,
  thingsInReview,
  vocabularyPool,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'
import { BETT, GROSS, KOCHEN, LAMPE, MOEBEL, STUHL, TISCH, TUER, WOHNEN } from './words.ts'

const DAY = 1000

/** A recording that stands for the one a page plays: these tests play nothing. */
const audioOf = (text: string) =>
  ({
    key: `key of ${text}`,
    voice: 'thorsten',
    text,
    byVoice: { thorsten: `t ${text}`, kerstin: `k ${text}` },
  }) as const

const example = (de: string, en: string, fa: string): HeardExample => ({ de, en, fa, audio: audioOf(de) })

/** The six examples of an invented grammar node. */
const EXAMPLES = [
  example('Ich wohne in Berlin.', 'I live in Berlin.', 'من در برلین زندگی می‌کنم.'),
  example('Wohnst du hier?', 'Do you live here?', 'تو این‌جا زندگی می‌کنی؟'),
  example('Er kommt aus Wien.', 'He comes from Vienna.', 'او اهل وین است.'),
  example('Wir lernen Deutsch.', 'We are learning German.', 'ما آلمانی یاد می‌گیریم.'),
  example('Sie trinkt Tee.', 'She drinks tea.', 'او چای می‌نوشد.'),
  example('Das Kind spielt.', 'The child is playing.', 'بچه بازی می‌کند.'),
]
const SENTENCES = hearAndChooseQuestions(EXAMPLES)

const heard = (word: VocabularyWord): HeardWord => ({
  ...word,
  audio: audioOf(word.word),
  example: { ...word.example, audio: audioOf(word.example.de) },
})

/** The nine words of an invented vocabulary node, its pool, and its words to hear. */
const WORDS = [TISCH, TUER, BETT, LAMPE, STUHL, MOEBEL, WOHNEN, KOCHEN, GROSS].map(heard)
const POOL = vocabularyPool(WORDS)
const HEARD_WORDS = hearAWordQuestions(WORDS)

const EVERYTHING = { listening: true, language: 'en' } as const

const ofType = (round: Round, type: Question['type']) => round.questions.filter((question) => question.type === type)

/** Plays a round to its end: `wrong` says which questions are missed, the first time each is asked. */
function play(round: Round, wrong: (question: Question) => boolean = () => false): Round {
  const met = new Set<string>()
  let now = round
  for (let answers = 0; !roundEnded(now); answers += 1) {
    const question = roundQuestion(now)?.question
    if (!question || answers > 1000) throw new Error('the round does not end')
    const miss = !met.has(question.id) && wrong(question)
    met.add(question.id)
    now = answerRound(now, miss ? 'no such option' : rightAnswer(question))
  }
  return now
}

test('a heard sentence is answered by choosing its meaning: the option is named by its German', () => {
  const [question] = SENTENCES
  if (!question) throw new Error('no question was made')
  const other = question.options.find((option) => option.de !== question.answer)

  expect(question).toMatchObject({ type: 'hear-and-choose', prompt: 'Ich wohne in Berlin.', audio: EXAMPLES[0]?.audio })
  expect(isMade(question)).toBe(true)
  expect(isAnswered(question, undefined)).toBe(false)
  expect(isAnswered(question, other?.de)).toBe(true)
  expect(checkAnswer(question, 'Ich wohne in Berlin.')).toEqual({ correct: true, notes: [] })
  expect(checkAnswer(question, other?.de)).toEqual({ correct: false, notes: [] })
  expect(checkAnswer(question, undefined).correct).toBe(false)
  expect(rightAnswer(question)).toBe('Ich wohne in Berlin.')
})

test('a heard word is answered as the written question about its meaning is', () => {
  const question = HEARD_WORDS.find((one) => one.word === 'Tisch')
  if (!question) throw new Error('no question was made')

  expect(question).toMatchObject({ type: 'hear-a-word', prompt: 'der Tisch', answer: 'Tisch' })
  expect(isMade(question)).toBe(true)
  expect(isMade(POOL[0] as Question)).toBe(false)
  expect(checkAnswer(question, 'Tisch')).toEqual({ correct: true, notes: [] })
  expect(checkAnswer(question, 'Lampe').correct).toBe(false)
  expect(rightAnswer(question)).toBe('Tisch')
  expect(isAnswered(question, 'Lampe')).toBe(true)
})

test('the feedback can play the German of a question that has a recording: what was heard, and a word that was read or asked for', () => {
  const [sentence] = SENTENCES
  const byEar = HEARD_WORDS.find((question) => question.word === 'Tisch')
  const [meaning, intoGerman] = POOL.filter((question) => 'word' in question && question.word === 'Tisch')
  if (!sentence || !byEar || !meaning || !intoGerman) throw new Error('no question was made')

  expect(germanToPlay(sentence)).toEqual({ audio: EXAMPLES[0]?.audio, german: 'Ich wohne in Berlin.' })
  // The word as it is learned, whichever way it was asked: by ear, by its meaning, or into German.
  for (const question of [byEar, meaning, intoGerman]) {
    expect(germanToPlay(question), question.type).toEqual({ audio: audioOf('Tisch'), german: 'der Tisch' })
  }
  // Words without a recording give questions without one, and a written question of a grammar node has none.
  expect(vocabularyPool([TISCH, TUER, BETT, LAMPE]).map(germanToPlay)).toEqual(Array(8).fill(undefined))
  expect(germanToPlay(questions(1)[0] as Question)).toBeUndefined()
})

test('each round offers the meanings of a listening question in an order of its own', () => {
  const [sentence] = SENTENCES
  const [word] = HEARD_WORDS
  if (!sentence || !word) throw new Error('no question was made')

  const orders = new Set<string>()
  for (let seed = 1; seed <= 20; seed += 1) {
    const asked = asAsked(sentence, seededRandom(seed))
    expect([...asked.options].sort((a, b) => a.de.localeCompare(b.de))).toEqual(
      [...sentence.options].sort((a, b) => a.de.localeCompare(b.de)),
    )
    orders.add(asked.options.map((option) => option.de).join('|'))
  }
  expect(orders.size).toBeGreaterThan(5)
  expect(
    new Set(Array.from({ length: 20 }, (_, seed) => asAsked(word, seededRandom(seed)).options[0]?.word)).size,
  ).toBeGreaterThan(1)
})

test('a round of a grammar or phrases node adds two "hear and choose" questions to its draw', () => {
  const pool = questions(30)

  for (let seed = 1; seed <= 20; seed += 1) {
    const round = startRound(pool, 10, seededRandom(seed), SENTENCES)

    expect(LISTENING_IN_A_ROUND.sentences).toBe(2)
    expect(round.questions).toHaveLength(12)
    expect(round.queue).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    const made = ofType(round, 'hear-and-choose')
    expect(made).toHaveLength(2)
    expect(new Set(made.map((question) => question.id)).size).toBe(2)
    // The draw itself is the one a round without listening makes.
    expect(round.questions.filter((question) => !isMade(question))).toEqual(drawQuestions(pool, 10, seededRandom(seed)))
  }
  // They stand anywhere in the round, not always at its end.
  const places = new Set(
    Array.from({ length: 20 }, (_, seed) =>
      startRound(pool, 10, seededRandom(seed), SENTENCES).questions.findIndex(isMade),
    ),
  )
  expect(places.size).toBeGreaterThan(3)
})

test('a node with fewer listening questions than a round adds gives what it has', () => {
  const one = SENTENCES.slice(0, 1)

  expect(ofType(startRound(questions(30), 10, seededRandom(1), one), 'hear-and-choose')).toHaveLength(1)
  expect(startRound(questions(30), 10, seededRandom(1), []).questions).toHaveLength(10)
})

test('a round of a vocabulary node asks three of its words by ear, and still asks about a word once', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const round = startRound(POOL, 8, seededRandom(seed), HEARD_WORDS)

    expect(LISTENING_IN_A_ROUND.words).toBe(3)
    expect(round.questions).toHaveLength(8)
    expect(ofType(round, 'hear-a-word')).toHaveLength(3)
    // Heard takes the place of read: the words asked for in German, with their articles, are as many as before.
    expect(ofType(round, 'meaning-of-word')).toHaveLength(1)
    expect(ofType(round, 'word-for-meaning')).toHaveLength(4)
    expect(new Set(round.questions.map((question) => ('word' in question ? question.word : ''))).size).toBe(8)
  }
})

test('with listening switched off a round asks no listening question', () => {
  const off = { listening: false, language: 'fa' } as const

  expect(askable(SENTENCES, off)).toEqual([])
  expect(askable(HEARD_WORDS, off)).toEqual([])
  // What is written is asked as ever.
  expect(askable(POOL, off)).toEqual(POOL)

  const grammar = startRound(questions(30), 10, seededRandom(3), askable(SENTENCES, off))
  expect(grammar.questions).toEqual(drawQuestions(questions(30), 10, seededRandom(3)))
  const vocabulary = startRound(POOL, 8, seededRandom(3), askable(HEARD_WORDS, off))
  expect(vocabulary.questions).toEqual(drawQuestions(POOL, 8, seededRandom(3)))
})

test('simple German has no translation: no sentence is asked for its meaning, and words are heard with their definitions', () => {
  const german = { listening: true, language: 'de' } as const

  expect(askable(SENTENCES, EVERYTHING)).toEqual(SENTENCES)
  expect(askable(SENTENCES, german)).toEqual([])
  expect(askable(HEARD_WORDS, german)).toEqual(HEARD_WORDS)

  expect(startRound(questions(30), 10, seededRandom(5), askable(SENTENCES, german)).questions.some(isMade)).toBe(false)
  const round = startRound(POOL, 8, seededRandom(5), askable(HEARD_WORDS, german))
  const byEar = ofType(round, 'hear-a-word')
  expect(byEar).toHaveLength(3)
  for (const question of byEar) {
    if (question.type !== 'hear-a-word') throw new Error('unreachable')
    const word = WORDS.find((one) => one.word === question.word)
    expect(question.options.find((option) => option.word === question.answer)?.meaning.de).toBe(word?.definition)
  }
})

test('a missed listening question comes back in the round like any miss', () => {
  const round = startRound(questions(30), 10, seededRandom(2), SENTENCES)
  const place = round.questions.findIndex(isMade)
  let now = round
  while (roundQuestion(now)?.place !== place) now = answerRound(now, 'right')

  now = answerRound(now, 'no such option')

  expect(now.answered.at(-1)).toMatchObject({ place, correct: false })
  expect(now.queue).toContain(place)
  const ended = play(now)
  expect(roundEnded(ended)).toBe(true)
  expect(ended.answered.filter((given) => given.place === place).map((given) => given.correct)).toEqual([false, true])
  expect(roundResult(ended).rightAtFirstTry).toBe(11)
})

test('a miss by ear is a miss of the word: it is saved for review as a miss of a written question is', () => {
  const round = startRound(POOL, 8, seededRandom(4), HEARD_WORDS)
  const [byEar] = ofType(round, 'hear-a-word')
  if (byEar?.type !== 'hear-a-word') throw new Error('no word is asked by ear')

  const progress = applyRound(
    emptyProgress(),
    'vocabulary-home',
    play(round, (question) => question.id === byEar.id),
    DAY,
    POOL,
  )

  expect(weakPoints(progress)).toEqual([
    {
      nodeId: 'vocabulary-home',
      kind: 'word',
      key: byEar.word,
      review: { step: 0, due: DAY + 1, last: 'miss', lastOn: DAY },
    },
  ])
  // Every word of the node is in review, the ones heard among them, each once.
  expect(
    thingsInReview(progress)
      .map((thing) => thing.key)
      .sort(),
  ).toEqual(WORDS.map((word) => word.word).sort())
})

test('a missed sentence is not kept as a missed question: it is in no pool to be asked from again', () => {
  const round = startRound(questions(30), 10, seededRandom(6), SENTENCES)

  const progress = applyRound(emptyProgress(), 'grammar-001', play(round, isMade), DAY, questions(30))

  expect(roundResult(play(round, isMade)).rightAtFirstTry).toBe(10)
  expect(weakPoints(progress)).toEqual([])
  // The node is in review by its check alone, and the check knows only the questions of the pool.
  expect(thingsInReview(progress).map((thing) => thing.kind)).toEqual(['node-check'])
  const asked = progress.review['grammar-001']?.check?.asked ?? []
  expect(asked).toHaveLength(10)
  expect(asked.some((id) => SENTENCES.some((sentence) => sentence.id === id))).toBe(false)
})

test('the sentences understood by ear are counted: each sentence once, only when it was right at the first try', () => {
  const pool = questions(30)
  const first = startRound(pool, 10, seededRandom(6), SENTENCES.slice(0, 2))
  const [right, missed] = ofType(first, 'hear-and-choose')

  // A round that is left counts nothing.
  expect(sentencesUnderstoodByEar(applyRound(emptyProgress(), 'grammar-001', first, DAY, pool))).toBe(0)

  let progress = applyRound(
    emptyProgress(),
    'grammar-001',
    play(first, (question) => question.id === missed?.id),
    DAY,
    pool,
  )
  expect(sentencesUnderstoodByEar(emptyProgress())).toBe(0)
  expect(sentencesUnderstoodByEar(progress)).toBe(1)
  expect(progress.heard).toEqual([right?.type === 'hear-and-choose' ? right.sentence : ''])

  // The same two sentences the next day, both right: one of them is new.
  progress = applyRound(
    progress,
    'grammar-001',
    play(startRound(pool, 10, seededRandom(7), SENTENCES.slice(0, 2))),
    DAY + 1,
    pool,
  )
  expect(sentencesUnderstoodByEar(progress)).toBe(2)
  // The same sentence in another node is the same sentence.
  const elsewhere = hearAndChooseQuestions([...EXAMPLES].reverse()).filter(
    (question) => question.prompt === 'Ich wohne in Berlin.' || question.prompt === 'Sie trinkt Tee.',
  )
  progress = applyRound(progress, 'grammar-002', play(startRound(pool, 10, seededRandom(8), elsewhere)), DAY + 1, pool)
  expect(sentencesUnderstoodByEar(progress)).toBe(3)
  // A word that was heard is no sentence.
  const words = applyRound(
    emptyProgress(),
    'vocabulary-home',
    play(startRound(POOL, 8, seededRandom(1), HEARD_WORDS)),
    DAY,
    POOL,
  )
  expect(sentencesUnderstoodByEar(words)).toBe(0)
})

test('switching listening off in the middle of a grammar round takes out the listening questions still to be asked', () => {
  const pool = questions(30)
  const round = startRound(pool, 10, seededRandom(9), SENTENCES)
  const [firstHeard, secondHeard] = ofType(round, 'hear-and-choose')
  // Up to the first listening question everything is right; it is missed, and the next answer is right again.
  let now = round
  while (roundQuestion(now)?.question.id !== firstHeard?.id) now = answerRound(now, 'right')
  now = answerRound(now, 'no such option')
  const answeredBefore = now.answered.filter((given) => now.questions[given.place]?.type !== 'hear-and-choose')

  const without = roundAsking(now, pool, [], seededRandom(1))

  expect(without.questions).toEqual(drawQuestions(pool, 10, seededRandom(9)))
  expect(without.questions.some((question) => question.id === secondHeard?.id)).toBe(false)
  // The answers given to the written questions stay, each with its question.
  expect(without.answered.map((given) => without.questions[given.place]?.id)).toEqual(
    answeredBefore.map((given) => now.questions[given.place]?.id),
  )
  expect(without.queue.map((place) => without.questions[place]?.id)).toEqual(
    now.queue
      .map((place) => now.questions[place])
      .flatMap((question) => (question && !isMade(question) ? [question.id] : [])),
  )
  const ended = play(without)
  expect(roundResult(ended)).toMatchObject({ total: 10, rightAtFirstTry: 10 })
})

test('a listening question that was answered right stays in the round when listening is switched off', () => {
  const pool = questions(30)
  const round = startRound(pool, 10, seededRandom(9), SENTENCES)
  const [firstHeard] = ofType(round, 'hear-and-choose')
  let now = round
  while (roundQuestion(now)?.question.id !== firstHeard?.id) now = answerRound(now, 'right')
  now = answerRound(now, rightAnswer(firstHeard as Question))

  const without = roundAsking(now, pool, [], seededRandom(1))

  expect(ofType(without, 'hear-and-choose').map((question) => question.id)).toEqual([firstHeard?.id])
  expect(without.questions).toHaveLength(11)
  expect(roundResult(play(without))).toMatchObject({ total: 11, rightAtFirstTry: 11 })
})

test('switching listening off in a vocabulary round asks the words still to be heard in writing', () => {
  const round = startRound(POOL, 8, seededRandom(4), HEARD_WORDS)
  const byEar = ofType(round, 'hear-a-word')

  const without = roundAsking(round, POOL, [], seededRandom(1))

  expect(ofType(without, 'hear-a-word')).toEqual([])
  expect(without.questions).toHaveLength(8)
  for (const [place, question] of round.questions.entries()) {
    const now = without.questions[place]
    if (question.type !== 'hear-a-word') expect(now).toEqual(question)
    // The same word, the same meanings in the same order, now read.
    else expect(now).toMatchObject({ type: 'meaning-of-word', word: question.word, options: question.options })
  }
  expect(without.questions.filter((question) => question.type === 'meaning-of-word')).toHaveLength(byEar.length + 1)
})

test('switching listening on again gives the round its listening questions back, and no more than a round has', () => {
  const pool = questions(30)
  const fresh = startRound(pool, 10, seededRandom(9), [])
  let now = answerRound(answerRound(fresh, 'right'), 'right')

  now = roundAsking(now, pool, SENTENCES, seededRandom(2))

  expect(ofType(now, 'hear-and-choose')).toHaveLength(2)
  expect(now.questions.slice(0, 10)).toEqual(fresh.questions)
  expect(now.answered).toHaveLength(2)
  expect(now.queue).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  // Nothing more is added to a round that has its two, and a round as it should be comes back as it is.
  expect(roundAsking(now, pool, SENTENCES, seededRandom(3))).toBe(now)

  const words = roundAsking(startRound(POOL, 8, seededRandom(4), []), POOL, HEARD_WORDS, seededRandom(2))
  expect(ofType(words, 'hear-a-word')).toHaveLength(3)
  expect(words.questions).toHaveLength(8)
  expect(roundAsking(words, POOL, HEARD_WORDS, seededRandom(3))).toBe(words)
})

test('a round whose last open question was a listening question ends when listening is switched off', () => {
  const pool = questions(30)
  let now = startRound(pool, 10, seededRandom(9), SENTENCES)
  // Every written question right, every listening question missed: only those are left.
  for (let answers = 0; answers < 12; answers += 1) {
    const question = roundQuestion(now)?.question as Question
    now = answerRound(now, isMade(question) ? 'no such option' : rightAnswer(question))
  }
  expect(roundEnded(now)).toBe(false)

  const without = roundAsking(now, pool, [], seededRandom(1))

  expect(roundEnded(without)).toBe(true)
  expect(roundResult(without)).toMatchObject({ total: 10, rightAtFirstTry: 10 })
  // A round that has ended is not opened again.
  expect(roundAsking(without, pool, SENTENCES, seededRandom(1))).toBe(without)
})

test('after listening is switched off a miss still comes back at least three questions later', () => {
  const pool = questions(30)
  let tried = 0
  for (let seed = 1; seed <= 40; seed += 1) {
    let now = startRound(pool, 10, seededRandom(seed), SENTENCES)
    // Go on, every answer right, to a written question with a listening question among the three after it.
    const heardSoon = (round: Round) =>
      round.queue.slice(1, 4).some((place) => round.questions[place]?.type === 'hear-and-choose')
    while (!roundEnded(now) && (isMade(roundQuestion(now)?.question as Question) || !heardSoon(now))) {
      now = answerRound(now, rightAnswer(roundQuestion(now)?.question as Question))
    }
    // The miss needs three other written questions after it, or it would come back last.
    const written = now.queue.filter((place) => !isMade(now.questions[place] as Question))
    if (roundEnded(now) || written.length < 5) continue
    tried += 1
    const missed = roundQuestion(now)?.question as Question
    now = roundAsking(answerRound(now, 'no such option'), pool, [], seededRandom(1))

    let between = 0
    while (roundQuestion(now)?.question.id !== missed.id) {
      now = answerRound(now, rightAnswer(roundQuestion(now)?.question as Question))
      between += 1
    }
    expect(between, `seed ${seed}`).toBeGreaterThanOrEqual(3)
  }
  expect(tried).toBeGreaterThan(5)
})

test('after the switch a miss comes back last when fewer than three questions are left', () => {
  const pool = questions(30)
  let now = startRound(pool, 10, seededRandom(9), SENTENCES)
  // Every listening question is missed, and so is the last written question but one.
  const writtenLeft = () => now.queue.filter((place) => !isMade(now.questions[place] as Question)).length
  let missed: Question | undefined
  while (!missed) {
    const question = roundQuestion(now)?.question as Question
    if (isMade(question)) now = answerRound(now, 'no such option')
    else if (writtenLeft() > 2) now = answerRound(now, rightAnswer(question))
    else {
      missed = question
      now = answerRound(now, 'no such option')
    }
  }

  const without = roundAsking(now, pool, [], seededRandom(1))

  expect(without.queue.map((place) => without.questions[place]?.id).at(-1)).toBe(missed.id)
  expect(without.queue).toHaveLength(2)
  expect(roundResult(play(without))).toMatchObject({ total: 10, rightAtFirstTry: 9 })
})

test('a kept round with listening questions goes on when the made questions are given with the pool', () => {
  const pool = questions(30)
  const round = answerRound(startRound(pool, 10, seededRandom(9), SENTENCES), 'right')
  const saved: unknown = JSON.parse(JSON.stringify(round))

  expect(keptRound(saved, [...pool, ...SENTENCES])).toEqual(round)
  // An example that changed since: the round asks a sentence its node does not have any more.
  expect(keptRound(saved, [...pool, ...hearAndChooseQuestions(EXAMPLES.slice(2))])).toBeUndefined()
})
