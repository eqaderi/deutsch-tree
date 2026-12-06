import { expect, test } from 'vitest'
import { isConversation } from '../../src/content-model/scoring.ts'
import { bundleFiles, compileContent } from '../../src/content-pipeline/index.ts'
import { prepareSearch } from '../../src/search/index.ts'
import {
  changeNode,
  comingSoonNode,
  conversationNode,
  fixtureContent,
  fixtureContentWith,
  PUBLISHED,
} from './fixture.ts'

/**
 * A conversation: a short talk between two people that ends a chapter. The
 * fixture has a published one, of the chapter "fixture-basics", and one that
 * is coming soon. What the checks refuse is in conversation-rules.test.ts.
 */
const ID = 'conversation-fixture-basics'

test('a conversation is the last node of its chapter in the index, whatever the order numbers of the other nodes are', async () => {
  const content = await fixtureContentWith({
    // A node of the same chapter with a far higher order number than any other.
    'nodes/grammar/grammar-900.yaml': () => comingSoonNode('grammar-900', { chapter: 'fixture-basics' }),
    [PUBLISHED]: changeNode((node) => {
      node.order = 5000
    }),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.errors).toEqual([])
  const chapter = bundle?.index.nodes.filter((node) => node.chapter === 'fixture-basics').map((node) => node.id)
  expect(chapter).toEqual(['grammar-010', 'grammar-900', 'grammar-001', ID])
  // The chapters keep their order: the next chapter's first node comes right after the conversation.
  const ids = bundle?.index.nodes.map((node) => node.id) ?? []
  expect(ids[ids.indexOf(ID) + 1]).toBe('grammar-002')
})

test('the index holds a conversation’s summary and nothing of its text', async () => {
  const { bundle } = await compileContent(fixtureContent)

  expect(bundle?.index.nodes.find((node) => node.id === ID)).toEqual({
    id: ID,
    kind: 'conversation',
    level: 'A1',
    chapter: 'fixture-basics',
    order: 3,
    status: 'published',
    recogniseOnly: false,
    prerequisites: [],
    hasTest: false,
    title: {
      en: ['Fixture conversation with a new neighbour'],
      fa: ['گفت‌وگوی آزمایشی با همسایهٔ تازه'],
      de: ['Test-Gespräch mit dem neuen Nachbarn'],
    },
    // One of its lines is short enough to hear and type (conversation-practice.test.ts).
    lineToType: true,
  })
  const index = bundleFiles(bundle ?? raise()).find((file) => file.path === 'index.json')?.json
  expect(index).not.toContain('Wohnst du auch hier')
  expect(index).not.toContain('new neighbours')
})

test('a conversation compiles to one file of its own: where the people are, the speakers, the lines, the new words and the items', async () => {
  const { bundle } = await compileContent(fixtureContent)

  const files = bundleFiles(bundle ?? raise()).filter((file) => file.json.includes('Wohnst du auch hier'))
  // Its own file, the search data of each language (search-data.test.ts), and its practice file, which
  // holds the questions made from its lines (conversation-practice.test.ts).
  expect(files.map((file) => file.path).filter((path) => !path.startsWith('search/'))).toEqual([
    `nodes/${ID}.json`,
    `practice/${ID}.json`,
  ])

  const content = bundle?.nodes.find((node) => node.id === ID)?.content
  if (!content || !isConversation(content)) throw new Error('the fixture conversation has no content')
  expect(content.setting.en).toEqual(['Anna and Tom meet in front of their house. They are new neighbours.'])
  expect(content.speakers).toEqual([
    { name: 'Anna', voice: 'mia' },
    { name: 'Tom', voice: 'klaus' },
  ])
  expect(content.lines).toHaveLength(7)
  // The keys were worked out outside the code: the first 16 hex digits of
  // `printf '<voice>\n<spoken text>' | shasum -a 256`.
  expect(content.lines.slice(0, 2)).toEqual([
    {
      speaker: 'Anna',
      de: 'Hallo, ich bin Anna. Wohnst du auch hier?',
      en: 'Hello, I am Anna. Do you live here too?',
      fa: 'سلام، من آنا هستم. تو هم این‌جا زندگی می‌کنی؟',
      audio: { key: ANNA_FIRST_LINE, voice: 'mia', text: 'Hallo, ich bin Anna. Wohnst du auch hier?' },
    },
    {
      speaker: 'Tom',
      de: 'Ja, im zweiten Stock. Ich heiße Tom.',
      en: 'Yes, on the second floor. My name is Tom.',
      fa: 'بله، در طبقهٔ دوم. اسم من تام است.',
      audio: { key: TOM_FIRST_LINE, voice: 'klaus', text: 'Ja, im zweiten Stock. Ich heiße Tom.' },
    },
  ])
  expect(content.newWords).toEqual([
    { word: 'Stock', meaning: { en: 'floor (of a house)', fa: 'طبقه' }, definition: 'eine Etage in einem Haus' },
    { word: 'morgen', meaning: { en: 'tomorrow', fa: 'فردا' }, definition: 'am Tag nach heute' },
  ])
  expect(content.items).toHaveLength(4)
  // A statement: right or wrong, with the line that decides it (counted from 0, as the lines are listed).
  expect(content.items[0]).toEqual({
    id: 'i1',
    type: 'richtig-falsch',
    prompt: {
      en: ['Anna and Tom live in the same house.'],
      fa: ['آنا و تام در یک خانه زندگی می‌کنند.'],
      de: ['Anna und Tom wohnen im selben Haus.'],
    },
    answer: true,
    line: 1,
    explanation: {
      en: ['Anna asks ', { de: 'Wohnst du auch hier?' }, ' and Tom says ', { de: 'Ja' }, '.'],
      fa: ['آنا می‌پرسد ', { de: 'Wohnst du auch hier?' }, ' و تام می‌گوید ', { de: 'Ja' }, '.'],
      de: ['Anna fragt ', { de: 'Wohnst du auch hier?' }, ' und Tom sagt ', { de: 'Ja' }, '.'],
    },
  })
  // A choice of three: the answer is the place of the right option, from 0.
  expect(content.items[1]).toMatchObject({
    id: 'i2',
    type: 'multiple-choice',
    options: [
      { en: ['From Bremen'], fa: ['از برمن'], de: ['Aus Bremen'] },
      { en: ['From Porto'], fa: ['از پورتو'], de: ['Aus Porto'] },
      { en: ['From Berlin'], fa: ['از برلین'], de: ['Aus Berlin'] },
    ],
    answer: 0,
    line: 3,
  })
})

test('a conversation that is coming soon is in the index with its title, and has no text yet', async () => {
  const { report, bundle } = await compileContent(fixtureContent)

  expect(report.errors).toEqual([])
  const node = bundle?.nodes.find((one) => one.id === 'conversation-fixture-set-phrases')
  expect(node).toMatchObject({
    kind: 'conversation',
    chapter: 'fixture-set-phrases',
    status: 'coming-soon',
    hasTest: false,
    content: null,
  })
  // It is the last node of its chapter all the same.
  const chapter = bundle?.index.nodes.filter((one) => one.chapter === 'fixture-set-phrases').map((one) => one.id)
  expect(chapter).toEqual(['phrases-greeting', 'conversation-fixture-set-phrases'])
})

test('the items of a B1 conversation are German only, and compile to the same German in every language', async () => {
  const content = await fixtureContentWith({
    'nodes/conversation/conversation-fixture-unwritten.yaml': () =>
      conversationNode({ chapter: 'fixture-unwritten', level: 'B1', lines: 14, items: 6 }),
  })

  const { report, bundle } = await compileContent(content, { requireAudio: false })

  expect(report.errors).toEqual([])
  const compiled = bundle?.nodes.find((node) => node.id === 'conversation-fixture-unwritten')?.content
  if (!compiled || !isConversation(compiled)) throw new Error('the B1 conversation has no content')
  const german = (text: string) => ({ en: [{ de: text }], fa: [{ de: text }], de: [{ de: text }] })
  expect(compiled.items[0]?.prompt).toEqual(german('Anna sagt Satz eins.'))
  expect(compiled.items[1]).toMatchObject({
    type: 'multiple-choice',
    prompt: german('Wer sagt Satz zwei?'),
    options: [german('Tom'), german('Anna'), german('Niemand')],
    answer: 0,
  })
})

test('search finds a conversation by its title and by a line, in German and in the language of the page', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) raise()

  const search = prepareSearch(bundle.index.nodes, bundle.search.en, 'en')
  const found = (query: string) => search(query).map((result) => result.node.id)
  expect(found('new neighbour')).toEqual([ID])
  // The German title, for a learner who reads in English.
  expect(found('Nachbarn')).toEqual([ID])
  // A line, by its German and by its translation; the result shows the line.
  expect(found('zweiten Stock')).toEqual([ID])
  expect(found('second floor')).toEqual([ID])
  expect(search('zweiten Stock')[0]?.passage).toEqual([
    { de: 'Ja, im zweiten Stock. Ich heiße Tom.' },
    ' – Yes, on the second floor. My name is Tom.',
  ])

  const persian = prepareSearch(bundle.index.nodes, bundle.search.fa, 'fa')
  expect(persian('طبقهٔ دوم').map((result) => result.node.id)).toEqual([ID])
  // Simple German has no translation: a line is found by itself.
  expect(bundle.search.de.entries.find((entry) => entry.node === ID)?.passages[1]).toEqual([
    { de: 'Ja, im zweiten Stock. Ich heiße Tom.' },
  ])
})

test('search does not hold the items of a conversation, nor where the people are: a search must not show an answer', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) raise()

  const entry = bundle.search.en.entries.find((one) => one.node === ID)
  expect(entry?.passages).toHaveLength(7)
  const search = prepareSearch(bundle.index.nodes, bundle.search.en, 'en')
  // "the same house" stands only in an item, "That is tomorrow" only in an explanation.
  expect(search('same house')).toEqual([])
  expect(search('That is tomorrow')).toEqual([])
  // A conversation that is coming soon is found by its title alone.
  expect(search('at the door').map((result) => result.node.id)).toEqual(['conversation-fixture-set-phrases'])
})

const ANNA_FIRST_LINE = '61ebdf54f60e6b28'
const TOM_FIRST_LINE = '4c1c7eee447c6651'

function raise(): never {
  throw new Error('the fixture content did not compile')
}
