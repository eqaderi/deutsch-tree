/**
 * The made questions of a conversation (spec #248): the pipeline makes them
 * from the lines of a published conversation, into its practice file, for
 * the node check of the conversation in review. Nobody writes them, and no
 * review record covers them.
 */
import { expect, test } from 'vitest'
import type { ConversationContent, MadeQuestion } from '../../src/content-model/index.ts'
import { bundleFiles, compileContent } from '../../src/content-pipeline/index.ts'
import {
  CONVERSATION,
  changeNode,
  changeReviewedNode,
  conversationNode,
  fixtureContent,
  fixtureContentWith,
} from './fixture.ts'

/** The fixture's published conversation: seven lines, of which the third and the sixth have more than eight words. */
const ID = 'conversation-fixture-basics'
const LINES = [
  'Hallo, ich bin Anna. Wohnst du auch hier?',
  'Ja, im zweiten Stock. Ich heiße Tom.',
  'Ich wohne im ersten Stock. Woher kommst du, Tom?',
  'Ich komme aus Bremen. Und du?',
  'Ich komme aus Porto. Ich lerne jetzt Deutsch.',
  'Du sprichst schon sehr gut! Trinken wir morgen einen Kaffee?',
  'Gern! Bis morgen, Tom.',
]

/** The made questions of one node of a content folder, and the conversation they were made from. */
async function practiceOf(contentDir: string, node = ID, options = {}) {
  const { report, bundle } = await compileContent(contentDir, options)
  expect(report.errors).toEqual([])
  return {
    questions: bundle?.practice.find((practice) => practice.node === node)?.questions,
    content: bundle?.nodes.find((one) => one.id === node)?.content as ConversationContent | undefined,
  }
}

const ofType = <Type extends MadeQuestion['type']>(questions: MadeQuestion[] = [], type: Type) =>
  questions.filter((question): question is Extract<MadeQuestion, { type: Type }> => question.type === type)

test('a conversation gets one "hear and choose" per line: its recording, its translation and those of three other lines', async () => {
  const { questions, content } = await practiceOf(fixtureContent)

  const heard = ofType(questions, 'hear-and-choose')
  expect(heard.map((question) => question.prompt)).toEqual(LINES)
  // Each names its line, from 0: a check asks three different lines, and a report names the line.
  expect(heard.map((question) => question.line)).toEqual([0, 1, 2, 3, 4, 5, 6])
  for (const question of heard) {
    expect(question.options).toHaveLength(4)
    expect(question.options.filter((option) => option.de === question.answer)).toHaveLength(1)
    // The other three are lines of the same conversation.
    for (const option of question.options) expect(LINES).toContain(option.de)
  }
  expect(heard[3]?.options.find((option) => option.de === heard[3]?.answer)).toEqual({
    de: 'Ich komme aus Bremen. Und du?',
    en: 'I come from Bremen. And you?',
    fa: 'من اهل برمن هستم. تو چطور؟',
  })
  // What plays is the recording the line already has.
  expect(heard.map((question) => question.audio)).toEqual(content?.lines.map((line) => line.audio))
})

test('a recording plays in the voice of the speaker of its line, and in no other', async () => {
  const { questions } = await practiceOf(fixtureContent)

  // Anna speaks in Mia's voice and Tom in Klaus's, line by line in turn.
  const voices = ['mia', 'klaus', 'mia', 'klaus', 'mia', 'klaus', 'mia']
  expect(ofType(questions, 'hear-and-choose').map((question) => question.audio.voice)).toEqual(voices)
  // No file in each voice a learner may choose: the play button has the speaker's file only.
  for (const question of questions ?? []) expect(question.audio.byVoice, question.id).toBeUndefined()
})

test('two translations that read alike are never offered together', async () => {
  const dir = await fixtureContentWith({
    [CONVERSATION]: changeNode((node) => {
      // The last line now reads as the fourth does in English, the capitals and the spaces aside.
      node.lines[6].en = 'i come  from Bremen. and you?'
    }),
  })

  const { questions } = await practiceOf(dir)

  const heard = ofType(questions, 'hear-and-choose')
  expect(heard).toHaveLength(7)
  for (const question of heard) {
    const meanings = question.options.map((option) => option.en.trim().replace(/\s+/g, ' ').toLowerCase())
    expect(question.options).toHaveLength(4)
    expect(new Set(meanings).size).toBe(4)
  }
})

test('a conversation gets a "hear and type" only for a line of eight words at most', async () => {
  const { questions, content } = await practiceOf(fixtureContent)

  const typed = ofType(questions, 'hear-and-type')
  // The third line has nine words and the sixth has ten.
  expect(typed.map((question) => question.prompt)).toEqual([LINES[0], LINES[1], LINES[3], LINES[4], LINES[6]])
  expect(typed.map((question) => question.line)).toEqual([0, 1, 3, 4, 6])
  expect(typed.map((question) => question.audio)).toEqual([0, 1, 3, 4, 6].map((line) => content?.lines[line]?.audio))
})

test('a conversation gets one "say it in German" per line, from its translation in each language that has one', async () => {
  const { questions } = await practiceOf(fixtureContent)

  const said = ofType(questions, 'say-it-in-german')
  expect(said.map((question) => question.prompt)).toEqual(LINES)
  expect(said.map((question) => question.line)).toEqual([0, 1, 2, 3, 4, 5, 6])
  expect(said[6]?.meaning).toEqual({ en: 'With pleasure! See you tomorrow, Tom.', fa: 'با کمال میل! تا فردا، تام.' })
  // Every made question of the conversation has an id of its own.
  expect(new Set(questions?.map((question) => question.id)).size).toBe(questions?.length)
})

test('a conversation without a line of eight words at most gets nothing to type', async () => {
  const says = Array.from({ length: 6 }, (_, line) => `Das ist heute Abend bei uns zu Hause Satz Nummer ${line + 1}.`)
  const dir = await fixtureContentWith({
    'nodes/conversation/conversation-fixture-later.yaml': () => conversationNode({ chapter: 'fixture-later', says }),
  })

  const { questions } = await practiceOf(dir, 'conversation-fixture-later', { requireAudio: false })

  expect(ofType(questions, 'hear-and-type')).toEqual([])
  expect(ofType(questions, 'hear-and-choose')).toHaveLength(6)
  expect(ofType(questions, 'say-it-in-german')).toHaveLength(6)
})

test('a published conversation has its practice file; a conversation that is coming soon has none', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) throw new Error('the fixture content does not compile')

  const files = bundleFiles(bundle)
  const practice = files.map((file) => file.path).filter((file) => file.startsWith('practice/conversation-'))
  expect(practice).toEqual(['practice/conversation-fixture-basics.json'])
  expect(bundle.practice.map((one) => one.node)).not.toContain('conversation-fixture-set-phrases')
  const file = files.find((one) => one.path === 'practice/conversation-fixture-basics.json')
  expect(JSON.parse(file?.json ?? '{}')).toEqual(bundle.practice.find((one) => one.node === ID))
})

test('the made questions of a conversation are in its practice file only: its page, the index and the search data do not hold them', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) throw new Error('the fixture content does not compile')
  const made = bundle.practice.find((one) => one.node === ID)?.questions ?? []
  expect(made.length).toBeGreaterThan(0)

  for (const file of bundleFiles(bundle)) {
    if (file.path.startsWith('practice/')) continue
    for (const question of made) expect(file.json, file.path).not.toContain(`"${question.id}"`)
  }
})

test('the review record of a conversation still matches, and a changed translation needs no new review', async () => {
  // The pipeline refuses a published conversation whose record does not fit its lines and items.
  const { report } = await compileContent(fixtureContent)
  expect(report.errors).toEqual([])

  // A translation is no part of what the review covers, and neither are the made questions.
  const dir = await fixtureContentWith({
    [CONVERSATION]: changeNode((node) => {
      node.lines[6].en = 'Gladly! See you tomorrow, Tom.'
    }),
  })
  const changed = await practiceOf(dir)
  expect(ofType(changed.questions, 'say-it-in-german')[6]?.meaning.en).toBe('Gladly! See you tomorrow, Tom.')

  // A changed line is new German to hear: the made questions follow it once the review is up to date.
  const respoken = await fixtureContentWith({
    [CONVERSATION]: changeReviewedNode((node) => {
      node.lines[6].de = 'Sehr gern! Bis morgen, Tom.'
    }),
  })
  const after = await practiceOf(respoken, ID, { requireAudio: false })
  expect(ofType(after.questions, 'hear-and-type').at(-1)?.prompt).toBe('Sehr gern! Bis morgen, Tom.')
})

test('the index says of a published conversation whether one of its lines can be typed, and of no other node', async () => {
  // Beside the fixture's conversation, one without a line of eight words at most.
  const says = Array.from({ length: 6 }, (_, line) => `Das ist heute Abend bei uns zu Hause Satz Nummer ${line + 1}.`)
  const dir = await fixtureContentWith({
    'nodes/conversation/conversation-fixture-later.yaml': () => conversationNode({ chapter: 'fixture-later', says }),
  })

  const { report, bundle } = await compileContent(dir, { requireAudio: false })
  expect(report.errors).toEqual([])
  const inIndex = (id: string) => bundle?.index.nodes.find((node) => node.id === id)

  // The tree counts what is due without the practice files: it knows from this what a check can ask.
  expect(inIndex(ID)?.lineToType).toBe(true)
  expect(inIndex('conversation-fixture-later')?.lineToType).toBe(false)
  expect(ofType(bundle?.practice.find((one) => one.node === ID)?.questions, 'hear-and-type')).not.toEqual([])
  expect(
    ofType(bundle?.practice.find((one) => one.node === 'conversation-fixture-later')?.questions, 'hear-and-type'),
  ).toEqual([])
  // A conversation that is coming soon has no questions, and a node of another kind no lines.
  expect(inIndex('conversation-fixture-set-phrases')).toBeDefined()
  expect(inIndex('conversation-fixture-set-phrases')).not.toHaveProperty('lineToType')
  expect(inIndex('grammar-001')).toBeDefined()
  expect(inIndex('grammar-001')).not.toHaveProperty('lineToType')
})
