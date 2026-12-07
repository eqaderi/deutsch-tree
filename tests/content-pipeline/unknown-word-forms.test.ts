import { expect, test } from 'vitest'
import { compileContent, formatReport, type PipelineReport } from '../../src/content-pipeline/index.ts'
import {
  CONVERSATION,
  changeReviewedNode,
  conversationNode,
  fixtureContent,
  fixtureContentWith,
  PUBLISHED,
} from './fixture.ts'

/**
 * The warning for a word form in a line of a conversation that no earlier
 * node holds. The fixture's published conversation ends the first chapter,
 * after grammar-001 and grammar-010, and runs ahead of them in many forms.
 */
const ID = 'conversation-fixture-basics'

test('a form that no earlier node holds is listed as a warning, with its conversation and its line', async () => {
  const { report } = await compileContent(fixtureContent)

  // Tom, in line 6: "Du sprichst schon sehr gut! Trinken wir morgen einen Kaffee?"
  expect(report.warnings).toContainEqual({
    severity: 'warning',
    file: CONVERSATION,
    node: ID,
    where: 'lines[5].de',
    message: '"Kaffee" (line 6) stands in no earlier node and is no new word or name of this conversation',
  })
})

test('the list fails nothing: the content compiles, and the report prints the forms apart with their count', async () => {
  const { report, bundle } = await compileContent(fixtureContent)

  expect(report.ok).toBe(true)
  expect(report.errors).toEqual([])
  expect(bundle).not.toBeNull()
  // Line by line; "ich", "bin", "wohne", "wohnst", "du", "hier", "lerne", "Deutsch" and "wir" stand in the two grammar nodes.
  expect(report.warnings.map(({ where, message }) => `${where}: ${message.split('"')[1]}`)).toEqual([
    'lines[0].de: Hallo',
    'lines[0].de: auch',
    'lines[1].de: Ja',
    'lines[1].de: im',
    'lines[1].de: zweiten',
    'lines[1].de: heiße',
    'lines[2].de: ersten',
    'lines[2].de: Woher',
    'lines[2].de: kommst',
    'lines[3].de: komme',
    'lines[3].de: aus',
    'lines[3].de: Und',
    'lines[4].de: jetzt',
    'lines[5].de: sprichst',
    'lines[5].de: schon',
    'lines[5].de: sehr',
    'lines[5].de: gut',
    'lines[5].de: Trinken',
    'lines[5].de: einen',
    'lines[5].de: Kaffee',
    'lines[6].de: Gern',
    'lines[6].de: Bis',
  ])

  const printed = formatReport(report).split('\n')
  expect(printed).toHaveLength(24)
  expect(printed[0]).toBe(
    `WARNING node ${ID} (${CONVERSATION} at lines[0].de): "Hallo" (line 1) stands in no earlier node and is no new word or name of this conversation`,
  )
  expect(printed.slice(-2)).toEqual([
    'Content has 22 warnings. They fail nothing.',
    'Content OK. Nodes: 17 (12 published, 5 coming soon). Questions: 153.',
  ])
})

/** The forms that the report lists for the conversation `node`, in the order of the list. */
function formsListed(report: PipelineReport, node = ID): string[] {
  return report.warnings.filter((warning) => warning.node === node).map(({ message }) => message.split('"')[1] ?? '')
}

/** The forms listed for the fixture's conversation with the node changed. */
async function formsListedWith(change: Parameters<typeof changeReviewedNode>[0]): Promise<string[]> {
  const content = await fixtureContentWith({ [CONVERSATION]: changeReviewedNode(change) })
  const { report } = await compileContent(content, { requireAudio: false })
  return formsListed(report)
}

test("no warning for a new word of the conversation, a speaker's name or a name that it lists", async () => {
  const { report } = await compileContent(fixtureContent)

  const listed = formsListed(report)
  for (const form of ['Stock', 'morgen', 'Anna', 'Tom', 'Bremen', 'Porto']) expect(listed).not.toContain(form)
})

test('a word that is no longer given as a new word is listed', async () => {
  const listed = await formsListedWith((node) => {
    node.newWords = node.newWords.filter(({ word }: { word: string }) => word !== 'Stock')
  })

  expect(listed).toContain('Stock')
  expect(listed).not.toContain('morgen')
})

test('a name that is no longer listed under names is listed as a form', async () => {
  const listed = await formsListedWith((node) => {
    node.names = ['Porto']
  })

  expect(listed).toContain('Bremen')
  expect(listed).not.toContain('Porto')
})

// --- What an earlier node holds ---

/** The vocabulary chapter of the fixture, its third: a conversation that ends it has two chapters before it. */
const LATER = 'fixture-words'

/**
 * The forms listed for line 1 of a conversation that ends `chapter` and says
 * `line` first, in the fixture content with `edits`.
 */
async function formsListedFor(
  line: string,
  { chapter = LATER, edits = {} }: { chapter?: string; edits?: Parameters<typeof fixtureContentWith>[0] } = {},
): Promise<string[]> {
  const content = await fixtureContentWith({
    ...edits,
    [`nodes/conversation/conversation-${chapter}.yaml`]: () =>
      conversationNode({ chapter, level: chapter === LATER ? 'A1' : 'B2', status: 'coming-soon', says: [line] }),
  })
  const { report } = await compileContent(content, { requireAudio: false })
  return formsListed(ofLineOne(report), `conversation-${chapter}`)
}

/** The report with the warnings about the first line of a conversation only. */
function ofLineOne(report: PipelineReport): PipelineReport {
  return { ...report, warnings: report.warnings.filter(({ where }) => where === 'lines[0].de') }
}

// "Zitrone" stands in no fixture node: it shows that the line was read.
test.each([
  ['the example of a grammar node', 'sind'],
  ['the text of a question', 'Köln'],
  ['an option of a question', 'spielst'],
  ['an accepted answer of a typed question', 'lebst'],
  ['a piece of a word ordering question', 'wo'],
  ['a vocabulary word', 'schlafen'],
  ['a plural', 'Lampen'],
  ['the example of a vocabulary word', 'bequem'],
  ['a line of an earlier conversation', 'Kaffee'],
  ['a new word of an earlier conversation', 'Stock'],
])('no warning for a form that an earlier node holds in %s', async (_, form) => {
  expect(await formsListedFor(`Zitrone, ${form}.`)).toEqual(['Zitrone'])
})

test('no warning for a form that an earlier node holds in a pair of a matching question', async () => {
  const edits = {
    [PUBLISHED]: changeReviewedNode((node) => {
      node.questions.find(({ id }: { id: string }) => id === 'match-1').answer[2] = ['wir', 'tanzen']
    }),
  }

  expect(await formsListedFor('Zitrone, tanzen.')).toEqual(['Zitrone', 'tanzen'])
  expect(await formsListedFor('Zitrone, tanzen.', { edits })).toEqual(['Zitrone'])
})

// --- Tables ---

/** An edit that adds a row to the table of a grammar node of the fixture, which has two columns. */
const withRow = (file: string, row: [string, string]) => ({
  [file]: changeReviewedNode((node) => {
    node.table.rows.push(row)
  }),
})

/** A grammar node of the chapter after the vocabulary chapter: later than the conversation of these tests. */
const LATER_GRAMMAR = 'nodes/grammar/grammar-102.yaml'

test('no warning for a form that an earlier node holds in a cell of its table', async () => {
  const edits = withRow(PUBLISHED, ['wir', 'tanzen gern'])

  expect(await formsListedFor('Zitrone, tanzen.')).toEqual(['Zitrone', 'tanzen'])
  expect(await formsListedFor('Zitrone, tanzen.', { edits })).toEqual(['Zitrone'])
})

test('a form that only the table of a later node holds is listed', async () => {
  const edits = withRow(LATER_GRAMMAR, ['tanzen', 'tanzen gern'])

  expect(await formsListedFor('Zitrone, tanzen.', { edits })).toEqual(['Zitrone', 'tanzen'])
})

test('a part of a word in a cell, written with its hyphen, is no form; the words beside it are', async () => {
  const edits = withRow(PUBLISHED, ['-zen', 'ver- (untrennbar), mit -s-'])

  expect(await formsListedFor('Zitrone, zen, ver, s, untrennbar, mit.', { edits })).toEqual([
    'Zitrone',
    'zen',
    'ver',
    's',
  ])
})

test('the heading of a column is not read: it names the column and teaches no form', async () => {
  // "Form" heads the second column of the table of grammar-001, in German.
  expect(await formsListedFor('Zitrone, Form.')).toEqual(['Zitrone', 'Form'])
})

test('no warning for a form that an earlier node holds in a phrase or in the example of a phrase', async () => {
  // "Guten Tag!" is a phrase of the phrases node and "Tschüs und bis bald!" the example of another.
  const chapter = 'fixture-set-phrases'

  expect(await formsListedFor('Zitrone, Guten, Tschüs.', { chapter })).toEqual(['Zitrone'])
})

test('a form that only a later node holds is listed', async () => {
  // The phrases node comes after the vocabulary chapter.
  expect(await formsListedFor('Zitrone, Guten, Tschüs.')).toEqual(['Zitrone', 'Guten', 'Tschüs'])
})

test('a node that is coming soon holds its forms too: the list is read against the whole curriculum', async () => {
  // "Mutter" is a word of the vocabulary node that is coming soon, in the same chapter.
  expect(await formsListedFor('Zitrone, Mutter.')).toEqual(['Zitrone'])
})

test('the other nodes of its chapter stand before a conversation, and the later chapters after it', async () => {
  // The conversation of the first chapter, after grammar-001 ("Köln") and grammar-010 ("lebst"); the vocabulary comes later.
  const content = await fixtureContentWith({
    [CONVERSATION]: changeReviewedNode((node) => {
      node.lines[0].de = 'Zitrone, Köln, lebst, schlafen.'
    }),
  })

  const { report } = await compileContent(content, { requireAudio: false })

  expect(formsListed(ofLineOne(report))).toEqual(['Zitrone', 'schlafen'])
})

// --- Forms are compared as written ---

test('a capital at the start of a sentence gives no warning for a known form', async () => {
  // "lebst" is an accepted answer of grammar-010; "du" and "hier" stand in its questions.
  expect(await formsListedFor('Lebst du hier, Zitrone?')).toEqual(['Zitrone'])
  expect(await formsListedFor('Zitrone! Lebst du hier?')).toEqual(['Zitrone'])
  expect(await formsListedFor('Zitrone? „Lebst du hier?“')).toEqual(['Zitrone'])
})

test('a capital inside a sentence is part of the form', async () => {
  // "Kaffee" stands in the earlier conversation.
  expect(await formsListedFor('Zitrone, Lebst, kaffee.')).toEqual(['Zitrone', 'Lebst', 'kaffee'])
})

test('a form that an earlier node holds only at the start of a sentence is known without its capital', async () => {
  // "Vielen Dank für die Hilfe." is the example of a vocabulary word.
  expect(await formsListedFor('Zitrone, vielen Dank.')).toEqual(['Zitrone'])
})

test('a new word at the start of a sentence gives no warning', async () => {
  const listed = await formsListedWith((node) => {
    node.lines[6].de = 'Gern! Morgen trinken wir einen Kaffee, Tom.'
  })

  expect(listed).not.toContain('Morgen')
})

test('a form is listed once, at the first line that holds it, as it is written there', async () => {
  const content = await fixtureContentWith({
    [`nodes/conversation/conversation-${LATER}.yaml`]: () =>
      conversationNode({
        chapter: LATER,
        status: 'coming-soon',
        says: ['Zitronen sind gelb.', 'Ja, gelb. Ich kaufe Zitronen.', 'Gelb? Ich kaufe keine zitronen.'],
      }),
  })

  const { report } = await compileContent(content, { requireAudio: false })

  const ofTheseLines = report.warnings
    .filter(({ node, where }) => node === `conversation-${LATER}` && /lines\[[012]\]/.test(where ?? ''))
    .map(({ where, message }) => `${where}: ${message.split(' stands')[0]}`)
  expect(ofTheseLines).toEqual([
    'lines[0].de: "Zitronen" (line 1)',
    'lines[0].de: "gelb" (line 1)',
    'lines[1].de: "kaufe" (line 2)',
    'lines[2].de: "keine" (line 3)',
  ])
})
