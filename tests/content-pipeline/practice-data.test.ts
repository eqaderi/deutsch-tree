/**
 * The made questions: the questions that the pipeline makes from the
 * examples and words a node already has (hear and choose, hear a word, hear
 * and type, say it in German), into one practice file per node. They belong
 * to no pool, so no page, no index and no review record changes with them.
 */
import { expect, test } from 'vitest'
import { spokenItems } from '../../src/audio/index.ts'
import { MADE_QUESTION_TYPES, type MadeQuestion } from '../../src/content-model/index.ts'
import { bundleFiles, compileContent } from '../../src/content-pipeline/index.ts'
import { changeNode, fixtureContent, fixtureContentWith, VOCABULARY } from './fixture.ts'

/** The fixture's grammar node with four examples, and its phrases node with three phrases. */
const NEGATION = 'nodes/grammar/grammar-103.yaml'
const PHRASES = 'nodes/phrases/phrases-greeting.yaml'
/** The fixture's published recognise-only node: two examples. */
const RECOGNISE_ONLY = 'nodes/grammar/grammar-102.yaml'

/** The made questions of each node of a content folder, by node id. */
async function practiceOf(contentDir: string, options = {}): Promise<Record<string, MadeQuestion[]>> {
  const { report, bundle } = await compileContent(contentDir, options)
  expect(report.errors).toEqual([])
  return Object.fromEntries((bundle?.practice ?? []).map(({ node, questions }) => [node, questions]))
}

const ofType = <Type extends MadeQuestion['type']>(questions: MadeQuestion[] = [], type: Type) =>
  questions.filter((question): question is Extract<MadeQuestion, { type: Type }> => question.type === type)

const heardSentences = (questions: MadeQuestion[] = []) => ofType(questions, 'hear-and-choose')

test('a grammar node gets one "hear and choose" per example: its audio, its translation and those of three other examples', async () => {
  const practice = await practiceOf(fixtureContent)

  const questions = heardSentences(practice['grammar-103'])
  expect(questions.map((question) => question.prompt)).toEqual([
    'Ich habe kein Auto.',
    'Er ist nicht müde.',
    'Sie hat keine Katze.',
    'Wir sind nicht alt.',
  ])
  const [first] = questions
  // What plays is the recording the example already has, in each voice a learner may choose.
  const { bundle } = await compileContent(fixtureContent)
  const node = bundle?.nodes.find((one) => one.id === 'grammar-103')?.content
  expect(first?.audio).toEqual(node && 'examples' in node ? node.examples[0]?.audio : null)
  // The four meanings to choose from, the right one named by its German sentence.
  expect(first?.answer).toBe('Ich habe kein Auto.')
  expect(first?.options.map((option) => option.en).sort()).toEqual([
    'He is not tired.',
    'I have no car.',
    'She has no cat.',
    'We are not old.',
  ])
  expect(first?.options.find((option) => option.de === first.answer)).toEqual({
    de: 'Ich habe kein Auto.',
    en: 'I have no car.',
    fa: 'من ماشین ندارم.',
  })
  expect(new Set(questions.map((question) => question.id)).size).toBe(4)
})

test('an example without three other meanings gets no question that offers meanings to choose from', async () => {
  const practice = await practiceOf(fixtureContent)

  // Two examples, and three phrases with an example each: too few to choose from.
  expect(heardSentences(practice['grammar-001'])).toEqual([])
  expect(heardSentences(practice['phrases-greeting'])).toEqual([])
})

test('a grammar node gets one "hear and type" per example of eight words at most, with the recording of the example', async () => {
  const dir = await fixtureContentWith({
    [NEGATION]: changeNode((node) => {
      // Eight words, and nine words.
      node.examples.push(
        {
          de: 'Ich habe heute kein Auto und kein Rad.',
          en: 'I have no car and no bike today.',
          fa: 'امروز نه ماشین دارم نه دوچرخه.',
        },
        {
          de: 'Ich habe heute leider kein Auto und kein Rad.',
          en: 'Sadly I have no car and no bike today.',
          fa: 'متأسفانه امروز نه ماشین دارم نه دوچرخه.',
        },
      )
    }),
  })

  const { report, bundle } = await compileContent(dir, { requireAudio: false })
  expect(report.errors).toEqual([])
  const made = bundle?.practice.find((one) => one.node === 'grammar-103')?.questions
  const node = bundle?.nodes.find((one) => one.id === 'grammar-103')?.content
  if (!node || !('examples' in node)) throw new Error('the fixture has no grammar-103')

  const questions = ofType(made, 'hear-and-type')
  expect(questions.map((question) => question.prompt)).toEqual([
    'Ich habe kein Auto.',
    'Er ist nicht müde.',
    'Sie hat keine Katze.',
    'Wir sind nicht alt.',
    'Ich habe heute kein Auto und kein Rad.',
  ])
  expect(questions.map((question) => question.audio)).toEqual(node.examples.slice(0, 5).map((one) => one.audio))
  // The sentence has one name in the count of sentences understood by ear, whichever question plays it.
  expect(questions.map((question) => question.sentence)).toEqual(
    heardSentences(made)
      .slice(0, 5)
      .map((question) => question.sentence),
  )
})

test('a node gets one "say it in German" per example, from its translation in each language that has one', async () => {
  const practice = await practiceOf(fixtureContent)

  const questions = ofType(practice['grammar-001'], 'say-it-in-german')
  expect(questions.map(({ prompt, meaning }) => ({ prompt, meaning }))).toEqual([
    { prompt: 'Ich wohne in Berlin.', meaning: { en: 'I live in Berlin.', fa: 'من در برلین زندگی می‌کنم.' } },
    { prompt: 'Wohnst du hier?', meaning: { en: 'Do you live here?', fa: 'تو این‌جا زندگی می‌کنی؟' } },
  ])
  // A phrases node gives the examples of its phrases, here too.
  expect(ofType(practice['phrases-greeting'], 'say-it-in-german').map((question) => question.prompt)).toEqual([
    'Guten Tag, Frau Test!',
    'Hallo Tom, wie geht es dir?',
    'Tschüs und bis bald!',
  ])
  expect(ofType(practice['phrases-greeting'], 'hear-and-type')).toHaveLength(3)
  // Every made question of a node has an id of its own.
  for (const questions of Object.values(practice)) {
    expect(new Set(questions.map((question) => question.id)).size).toBe(questions.length)
  }
})

test('a recognise-only node gets no question that asks to produce: it is asked by ear and by meaning only', async () => {
  const practice = await practiceOf(fixtureContent)
  expect(practice['grammar-102']).toEqual([])

  // With four examples it has sentences to hear and choose the meaning of, and still nothing to type or say.
  const dir = await fixtureContentWith({
    [RECOGNISE_ONLY]: changeNode((node) => {
      node.examples.push(
        { de: 'Hier sind zwei Bücher.', en: 'Here are two books.', fa: 'این‌جا دو کتاب هست.' },
        { de: 'Hier sind zwei Stühle.', en: 'Here are two chairs.', fa: 'این‌جا دو صندلی هست.' },
      )
    }),
  })
  const changed = await practiceOf(dir, { requireAudio: false })

  expect(changed['grammar-102']?.map((question) => question.type)).toEqual(
    Array.from({ length: 4 }, () => 'hear-and-choose'),
  )
})

test('a vocabulary node, which has no node check, gets no sentence to type or to say', async () => {
  const practice = await practiceOf(fixtureContent)

  expect(new Set(practice['vocabulary-fixture-home']?.map((question) => question.type))).toEqual(
    new Set(['hear-a-word']),
  )
})

test('a phrases node gets its questions from the examples of its phrases', async () => {
  const dir = await fixtureContentWith({
    [PHRASES]: changeNode((node) => {
      node.phrases.push({
        de: 'Gute Nacht!',
        meaning: { en: 'Good night.', fa: 'شب بخیر.', de: 'Das sagt man am Abend, vor dem Schlafen.' },
        examTasks: ['exam-sprechen-1'],
        example: { de: 'Gute Nacht, Tom!', en: 'Good night, Tom!', fa: 'شب بخیر، تام!' },
      })
    }),
  })

  const practice = await practiceOf(dir, { requireAudio: false })

  expect(heardSentences(practice['phrases-greeting']).map((question) => question.prompt)).toEqual([
    'Guten Tag, Frau Test!',
    'Hallo Tom, wie geht es dir?',
    'Tschüs und bis bald!',
    'Gute Nacht, Tom!',
  ])
})

test('two meanings that read alike are never offered together', async () => {
  const dir = await fixtureContentWith({
    [NEGATION]: changeNode((node) => {
      // Another sentence with the meaning of the first example, the capitals and spaces aside, in English only.
      node.examples.push({ de: 'Ich habe keinen Wagen.', en: 'i have  no car.', fa: 'من خودرو ندارم.' })
    }),
  })

  const practice = await practiceOf(dir, { requireAudio: false })

  const questions = heardSentences(practice['grammar-103'])
  expect(questions).toHaveLength(5)
  for (const question of questions) {
    const meanings = question.options.map((option) => option.en.trim().replace(/\s+/g, ' ').toLowerCase())
    expect(question.options).toHaveLength(4)
    expect(new Set(meanings).size).toBe(4)
    expect(question.options.filter((option) => option.de === question.answer)).toHaveLength(1)
  }
})

test('an example whose other meanings read alike gets no question, and neither does a sentence that stands twice', async () => {
  const dir = await fixtureContentWith({
    [NEGATION]: changeNode((node) => {
      // Four examples, of which two mean the same in Persian: no example has three other meanings.
      node.examples[3] = { de: 'Sie hat keine Katzen.', en: 'She has no cats.', fa: 'او گربه ندارد.' }
      // The first sentence once more: it is one sentence, and no option beside itself.
      node.examples.push({ de: 'Ich habe kein Auto.', en: 'I do not have a car.', fa: 'من ماشینی ندارم.' })
    }),
  })

  const practice = await practiceOf(dir, { requireAudio: false })

  expect(heardSentences(practice['grammar-103'])).toEqual([])
})

test('a vocabulary node gets one "hear a word" per word, with the meanings its pool offers for that word', async () => {
  const { bundle } = await compileContent(fixtureContent)
  const node = bundle?.nodes.find((one) => one.id === 'vocabulary-fixture-home')?.content
  if (!node || !('words' in node)) throw new Error('the fixture has no vocabulary node')
  const made = bundle?.practice.find((practice) => practice.node === 'vocabulary-fixture-home')?.questions ?? []

  expect(made.map((question) => question.type)).toEqual(node.words.map(() => 'hear-a-word'))
  for (const [index, word] of node.words.entries()) {
    const written = node.questions.find(
      (question) => question.type === 'meaning-of-word' && question.word === word.word,
    )
    if (written?.type !== 'meaning-of-word') throw new Error(`the pool does not ask what ${word.word} means`)
    // The word is heard as it is learned, with its article, in the recording its page already plays.
    expect(made[index]).toMatchObject({
      type: 'hear-a-word',
      word: word.word,
      prompt: written.prompt,
      audio: word.audio,
      options: written.options,
      answer: written.answer,
    })
    // In simple German the meanings are the German definitions.
    expect(
      made[index]?.type === 'hear-a-word' && made[index].options.find((option) => option.word === word.word),
    ).toEqual({
      word: word.word,
      meaning: { ...word.meaning, de: word.definition },
    })
  }
  expect(new Set([...made, ...node.questions].map((question) => question.id)).size).toBe(node.words.length * 3)
})

test('every published node with a pool, and every published conversation, has its practice file; a node that is coming soon and an exam part have none', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) throw new Error('the fixture content does not compile')

  const files = bundleFiles(bundle)
  expect(
    files
      .map((file) => file.path)
      .filter((file) => file.startsWith('practice/'))
      .sort(),
  ).toEqual([
    // Made from the lines of the conversation (conversation-practice.test.ts).
    'practice/conversation-fixture-basics.json',
    'practice/grammar-001.json',
    'practice/grammar-010.json',
    'practice/grammar-101.json',
    'practice/grammar-102.json',
    'practice/grammar-103.json',
    'practice/phrases-greeting.json',
    'practice/vocabulary-fixture-home.json',
  ])
  const negation = files.find((file) => file.path === 'practice/grammar-103.json')
  expect(JSON.parse(negation?.json ?? '{}')).toEqual(bundle.practice.find((one) => one.node === 'grammar-103'))
})

test('the made questions are in the practice files only: the index, the pages and the search data do not hold them', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) throw new Error('the fixture content does not compile')
  const made = bundle.practice.flatMap((practice) => practice.questions)
  expect(made.length).toBeGreaterThan(0)

  for (const file of bundleFiles(bundle)) {
    if (file.path.startsWith('practice/')) continue
    for (const type of MADE_QUESTION_TYPES) expect(file.json, file.path).not.toContain(type)
    for (const question of made) expect(file.json, file.path).not.toContain(`"${question.id}"`)
  }
  // The index says of a node what it said before: nothing about its practice.
  expect(Object.keys(bundle.index.nodes[0] ?? {}).sort()).toEqual(
    ['chapter', 'hasTest', 'id', 'kind', 'level', 'order', 'prerequisites', 'recogniseOnly', 'status', 'title'].sort(),
  )
})

test('no recording is made for them: each plays a file its node already has', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) throw new Error('the fixture content does not compile')

  for (const { node, questions } of bundle.practice) {
    const ofNode = new Set(
      spokenItems(bundle.nodes)
        .filter((item) => item.node === node)
        .map((item) => item.key),
    )
    for (const question of questions) {
      for (const key of Object.values(question.audio.byVoice ?? {})) expect(ofNode.has(key), question.id).toBe(true)
    }
  }
})

test('the review records of the fixture nodes still match, also with a word more to hear', async () => {
  // Every fixture node is reviewed, and the pipeline refuses a published node whose record does not fit its questions.
  const { report } = await compileContent(fixtureContent)
  expect(report.errors).toEqual([])

  // The made questions are no part of what a review covers: a new example needs no new review.
  const dir = await fixtureContentWith({
    [NEGATION]: changeNode((node) => {
      node.examples.push({ de: 'Das ist kein Tisch.', en: 'That is no table.', fa: 'این میز نیست.' })
    }),
    [VOCABULARY]: changeNode((node) => {
      node.words[0].example.en = 'The meal is on the table.'
    }),
  })
  const changed = await compileContent(dir, { requireAudio: false })
  expect(changed.report.errors).toEqual([])
  const made = changed.bundle?.practice.find((one) => one.node === 'grammar-103')?.questions
  for (const type of ['hear-and-choose', 'hear-and-type', 'say-it-in-german'] as const) {
    expect(ofType(made, type), type).toHaveLength(5)
  }
})
