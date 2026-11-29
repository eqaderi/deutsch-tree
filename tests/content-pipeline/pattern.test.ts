import { expect, test } from 'vitest'
import type { GrammarContent } from '../../src/content-model/index.ts'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { changeNode, fixtureContentWith, PUBLISHED, VOCABULARY } from './fixture.ts'

const subject = { de: 'Ich', label: { en: 'subject', fa: 'فاعل', de: 'Subjekt' }, role: 'subject' }
const verb = { de: 'habe', label: { en: 'verb', fa: 'فعل', de: 'Verb' }, role: 'verb' }
const rest = { de: '…', label: { en: 'the rest', fa: 'بقیهٔ جمله', de: 'der Rest' }, role: 'other' }
const participle = {
  de: 'gewohnt',
  label: { en: '*Partizip II*', fa: '*Partizip II*', de: 'Partizip II' },
  role: 'verb-end',
}

/** The fixture's published node with these patterns. */
async function compileWithPatterns(patterns: unknown) {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.patterns = patterns
    }),
  })
  return compileContent(content)
}

test('a pattern is compiled into its slots, in order, each with its German, its label and its role', async () => {
  const { report, bundle } = await compileWithPatterns([{ slots: [subject, verb, rest, participle] }])

  expect(report.errors).toEqual([])
  const content = bundle?.nodes.find((node) => node.id === 'grammar-001')?.content as GrammarContent | undefined
  expect(content?.patterns).toEqual([
    {
      slots: [
        { de: 'Ich', label: { en: ['subject'], fa: ['فاعل'], de: ['Subjekt'] }, role: 'subject' },
        { de: 'habe', label: { en: ['verb'], fa: ['فعل'], de: ['Verb'] }, role: 'verb' },
        { de: '…', label: { en: ['the rest'], fa: ['بقیهٔ جمله'], de: ['der Rest'] }, role: 'other' },
        {
          de: 'gewohnt',
          label: { en: [{ de: 'Partizip II' }], fa: [{ de: 'Partizip II' }], de: ['Partizip II'] },
          role: 'verb-end',
        },
      ],
    },
  ])
})

test('a node may show more than one pattern, such as a verb with haben and with sein', async () => {
  const withSein = { ...verb, de: 'bin' }
  const { report, bundle } = await compileWithPatterns([
    { slots: [subject, verb, rest, participle] },
    { slots: [subject, withSein, rest, participle] },
  ])

  expect(report.errors).toEqual([])
  const content = bundle?.nodes.find((node) => node.id === 'grammar-001')?.content as GrammarContent | undefined
  expect(content?.patterns?.map((pattern) => pattern.slots.map((slot) => slot.de))).toEqual([
    ['Ich', 'habe', '…', 'gewohnt'],
    ['Ich', 'bin', '…', 'gewohnt'],
  ])
})

test('a slot with a role that is not one of the roles is rejected, and the report names the roles', async () => {
  const { report, bundle } = await compileWithPatterns([{ slots: [subject, { ...verb, role: 'adverb' }] }])

  expect(report.errors).toEqual([
    {
      file: PUBLISHED,
      node: 'grammar-001',
      where: 'patterns[0].slots[1].role',
      message: 'must be one of the roles: subject, verb, verb-end, object or other',
    },
  ])
  expect(bundle).toBeNull()
})

test('a slot missing its label in one language is rejected, and the report names the language', async () => {
  const { report, bundle } = await compileWithPatterns([
    { slots: [subject, { ...verb, label: { en: 'verb', de: 'Verb' } }] },
  ])

  expect(report.errors).toEqual([
    {
      file: PUBLISHED,
      node: 'grammar-001',
      where: 'patterns[0].slots[1].label.fa',
      message: 'is missing; this text is needed in fa',
    },
  ])
  expect(bundle).toBeNull()
})

test('only a grammar node has patterns', async () => {
  const content = await fixtureContentWith({
    [VOCABULARY]: changeNode((node) => {
      node.patterns = [{ slots: [subject, verb] }]
    }),
  })

  const { report } = await compileContent(content)

  // The node's words are lost with it, so the scope list reports them too.
  expect(report.errors).toContainEqual({
    file: VOCABULARY,
    node: 'vocabulary-fixture-home',
    where: 'patterns',
    message: 'only a grammar node has this',
  })
})

test('the Persian label of a slot is held to the Persian rules: German in asterisks, and the spelling', async () => {
  const { report } = await compileWithPatterns([
    {
      slots: [
        { ...subject, label: { ...subject.label, fa: 'فاعل يا Subjekt' } },
        { ...participle, label: { ...participle.label, fa: 'Partizip II' } },
      ],
    },
  ])

  expect(report.errors.map(({ where, message }) => [where, message])).toEqual([
    ['patterns[0].slots[0].label.fa', expect.stringContaining('"Subjekt"')],
    ['patterns[0].slots[1].label.fa', expect.stringContaining('"Partizip"')],
    ['patterns[0].slots[0].label.fa', 'Arabic letter "ي" in Persian text: write the Persian "ی"'],
  ])
})

test('search finds a node by the German of its pattern slots, right after its rule, in every language', async () => {
  const { bundle } = await compileWithPatterns([
    { slots: [subject, verb, rest, participle] },
    { slots: [subject, { ...verb, de: 'bin' }, rest, participle] },
  ])

  for (const language of ['en', 'fa', 'de'] as const) {
    const passages = bundle?.search[language].entries.find((entry) => entry.node === 'grammar-001')?.passages
    expect(passages?.slice(1, 3)).toEqual([[{ de: 'Ich habe … gewohnt' }], [{ de: 'Ich bin … gewohnt' }]])
  }
})

test('a slot label marks no term: a pattern is not one of the texts that explain', async () => {
  const marked = { ...subject, label: { en: 'the [[plural]]', fa: '[[umlaut|فاعل]]', de: 'Subjekt' } }

  const { report, bundle } = await compileWithPatterns([{ slots: [marked, verb] }])

  const message =
    'a term mark is allowed only in a rule and its points, the reason of a mistake, the explanation of a question or practice item and the explanations of an exam part; anywhere else it shows as written'
  expect(report.errors).toEqual([
    { file: PUBLISHED, node: 'grammar-001', where: 'patterns[0].slots[0].label.en', message },
    { file: PUBLISHED, node: 'grammar-001', where: 'patterns[0].slots[0].label.fa', message },
  ])
  expect(bundle).toBeNull()
})
