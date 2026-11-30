import { expect, test } from 'vitest'
import type { CompiledNode, GrammarContent } from '../../src/content-model/index.ts'
import { textOf } from '../../src/content-model/rich-text.ts'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { prepareSearch } from '../../src/search/index.ts'
import { changeNode, EXAM_PART, fixtureContent, fixtureContentWith } from './fixture.ts'

// In the fixture, grammar-102 "Fixture plurals" ends its English and its Persian points with a point
// that has lines: two with a label, then one without, which marks the term "plural".
const LINES = 'nodes/grammar/grammar-102.yaml'

/** Where each error is, without its message. */
const places = (errors: { file?: string; node?: string; where?: string }[]) =>
  errors.map(({ file, node, where }) => ({ file, node, where }))

const explanationsOf = (nodes: CompiledNode[] | undefined, id: string) =>
  (nodes?.find((node) => node.id === id)?.content as GrammarContent | undefined)?.explanations

test('a point with lines compiles to its text and its lines in order, each with its label, its German and its term marks', async () => {
  const { report, bundle } = await compileContent(fixtureContent)

  expect(report.errors).toEqual([])
  const explanations = explanationsOf(bundle?.nodes, 'grammar-102')
  expect(explanations?.en.points?.[3]).toEqual({
    text: ['Two forms are common:'],
    lines: [
      { label: ['Mostly masculine'], text: [{ de: '-e' }, ', as in ', { de: 'der Hund, die Hunde' }, '.'] },
      { label: ['Mostly feminine'], text: [{ de: '-en' }, ', as in ', { de: 'die Frau, die Frauen' }, '.'] },
      { text: ['Each ', { term: 'plural' }, ' is also in the table below.'] },
    ],
  })
  // The Persian has lines of its own.
  expect(explanations?.fa.points?.[2]).toEqual({
    text: ['دو شکل جمع رایج‌تر است:'],
    lines: [
      { label: ['بیشتر اسم‌های مذکر'], text: [{ de: '-e' }, '، مثل ', { de: 'der Hund, die Hunde' }, '.'] },
      { label: ['بیشتر اسم‌های مؤنث'], text: [{ de: '-en' }, '، مثل ', { de: 'die Frau, die Frauen' }, '.'] },
      { text: ['هر ', { term: 'plural' }, ' در جدول پایین هم آمده است.'] },
    ],
  })
})

test('search finds a node by a word that stands only in a label or in the text of a line', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) throw new Error('the fixture content did not compile')

  const search = prepareSearch(bundle.index.nodes, bundle.search.en, 'en')
  // "feminine" stands only in a label of grammar-102, and "table below" only in a line.
  expect(search('feminine').map((result) => result.node.id)).toEqual(['grammar-102'])
  expect(search('table below').map((result) => result.node.id)).toEqual(['grammar-102'])
  // The marked term in a line is found by its name, as in a point.
  expect(textOf(search('table below')[0]?.passage ?? [])).toContain(
    'Two forms are common: Mostly masculine -e, as in der Hund, die Hunde. Mostly feminine -en, as in die Frau, die Frauen. Each plural is also in the table below.',
  )

  const persian = prepareSearch(bundle.index.nodes, bundle.search.fa, 'fa')
  expect(persian('اسم‌های مؤنث').map((result) => result.node.id)).toEqual(['grammar-102'])
})

test('a point with a single line is rejected: one line is no tree, so it belongs in the point', async () => {
  const content = await fixtureContentWith({
    [LINES]: changeNode((node) => {
      node.explanations.en.points[3].lines = ['Each plural is also in the table below.']
    }),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: LINES,
      node: 'grammar-102',
      where: 'explanations.en.points[3].lines',
      message: 'a point has at least 2 lines; write a single line as part of the point',
    },
  ])
  expect(bundle).toBeNull()
})

test('a line of two sentences is rejected, with its label counted as part of it', async () => {
  const content = await fixtureContentWith({
    [LINES]: changeNode((node) => {
      node.explanations.en.points[3].lines[0].text = '*-e*, as in *die Hunde*. Learn it.'
      node.explanations.fa.points[2].lines[1].label = 'بیشتر اسم‌های مؤنث.'
    }),
  })

  const { report, bundle } = await compileContent(content)

  const twoSentences = { severity: 'error', file: LINES, node: 'grammar-102' }
  expect(report.errors).toEqual([
    {
      ...twoSentences,
      where: 'explanations.en.points[3].lines[0]',
      message: expect.stringContaining('2 sentences in one line'),
    },
    {
      ...twoSentences,
      where: 'explanations.fa.points[2].lines[1]',
      message: expect.stringContaining('2 sentences in one line'),
    },
  ])
  expect(bundle).toBeNull()
})

test('lines under the main point are rejected: the main point stays a short lead', async () => {
  const content = await fixtureContentWith({
    [LINES]: changeNode((node) => {
      node.explanations.en.rule = {
        text: 'A fixture noun has its own plural form.',
        lines: ['Many end in *-e*.', 'Some end in *-en*.'],
      }
    }),
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: LINES,
      node: 'grammar-102',
      where: 'explanations.en.rule',
      message: 'is the main point: one short text, with no lines under it; lines go under a point',
    },
  ])
})

test('lines in an exam-part node are rejected: points and their lines belong to a grammar rule', async () => {
  const content = await fixtureContentWith({
    [EXAM_PART]: changeNode((node) => {
      node.explanations.en.points = [{ text: 'Read the texts:', lines: ['First the short one.', 'Then the long one.'] }]
    }),
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: EXAM_PART,
      node: 'exam-lesen-1',
      where: 'explanations.en.points',
      message: 'belongs to a grammar node; an exam-part node explains task, scoring and approach',
    },
  ])
})

test('unmarked German or a misspelling in a Persian label or line is rejected', async () => {
  const content = await fixtureContentWith({
    [LINES]: changeNode((node) => {
      node.explanations.fa.points[2].lines[0].label = 'بیشتر اسم‌های der'
      node.explanations.fa.points[2].lines[2] = 'هر [[plural]] در جدول پایین هم آمده است، با کلمه ها.'
    }),
  })

  const { report } = await compileContent(content)

  expect(places(report.errors)).toEqual([
    { file: LINES, node: 'grammar-102', where: 'explanations.fa.points[2].lines[0].label' },
    { file: LINES, node: 'grammar-102', where: 'explanations.fa.points[2].lines[2]' },
  ])
  expect(report.errors[0]?.message).toContain('German outside asterisks: "der"')
})

test('a term marked in a line counts like a term in a point: it may stand there, and must name a term of the glossary', async () => {
  // grammar-102 marks "plural" in a line, and compiles (the first test above).
  const content = await fixtureContentWith({
    [LINES]: changeNode((node) => {
      node.explanations.en.points[3].lines[0].label = 'Mostly [[gender]]'
    }),
  })

  const { report } = await compileContent(content)

  expect(places(report.errors)).toEqual([
    { file: LINES, node: 'grammar-102', where: 'explanations.en.points[3].lines[0].label' },
  ])
  expect(report.errors[0]?.message).toContain('gender')
})
