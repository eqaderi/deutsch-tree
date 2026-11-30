import { expect, test } from 'vitest'
import type { GrammarContent } from '../../src/content-model/index.ts'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { changeNode, fixtureContentWith, PUBLISHED, VOCABULARY } from './fixture.ts'

// A slot has its German and its role only: the app shows the label of its role.
const subject = { de: 'Ich', role: 'subject' }
const verb = { de: 'habe', role: 'verb' }
const rest = { de: '…', role: 'other' }
const participle = { de: 'gewohnt', role: 'verb-end' }

/** The fixture's published node with these patterns. */
async function compileWithPatterns(patterns: unknown) {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.patterns = patterns
    }),
  })
  return compileContent(content)
}

test('a pattern is compiled into its slots, in order, each with its German and its role', async () => {
  const { report, bundle } = await compileWithPatterns([{ slots: [subject, verb, rest, participle] }])

  expect(report.errors).toEqual([])
  const content = bundle?.nodes.find((node) => node.id === 'grammar-001')?.content as GrammarContent | undefined
  expect(content?.patterns).toEqual([
    {
      slots: [
        { de: 'Ich', role: 'subject' },
        { de: 'habe', role: 'verb' },
        { de: '…', role: 'other' },
        { de: 'gewohnt', role: 'verb-end' },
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

test('a slot with a label of its own is rejected: the app shows the label of its role', async () => {
  const { report, bundle } = await compileWithPatterns([
    { slots: [subject, { ...verb, label: { en: 'verb', fa: 'فعل', de: 'Verb' } }] },
  ])

  expect(report.errors).toEqual([
    {
      file: PUBLISHED,
      node: 'grammar-001',
      where: 'patterns[0].slots[1].label',
      message:
        'a slot has no label of its own: the page shows the label of its role, the same on every page; write only its de and its role',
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
