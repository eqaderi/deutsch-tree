import { expect, test } from 'vitest'
import type { CompiledNode, GrammarContent } from '../../src/content-model/index.ts'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { prepareSearch } from '../../src/search/index.ts'
import { changeNode, EXAM_PART, fixtureContent, fixtureContentWith } from './fixture.ts'

// In the fixture, grammar-102 "Fixture plurals" writes its rule as a main point plus points:
// four in English, three in Persian, none in simple German; the last point of each has lines under it
// (rule-lines.test.ts). grammar-001 is written the old way.
const POINTS = 'nodes/grammar/grammar-102.yaml'

const explanationsOf = (nodes: CompiledNode[] | undefined, id: string) =>
  (nodes?.find((node) => node.id === id)?.content as GrammarContent | undefined)?.explanations

test('a rule written as a main point plus points compiles, with the points in order, and each language has its own number of points', async () => {
  const { report, bundle } = await compileContent(fixtureContent)

  expect(report.errors).toEqual([])
  const explanations = explanationsOf(bundle?.nodes, 'grammar-102')
  expect(explanations?.en.points).toHaveLength(4)
  expect(explanations?.fa.points).toHaveLength(3)
  // A point without lines compiles as it always has: as rich text.
  expect({ ...explanations?.en, points: explanations?.en.points?.slice(0, 3) }).toEqual({
    rule: [
      'A fixture noun has its own plural form. Many end in ',
      { de: '-e' },
      ', ',
      { de: '-en' },
      ' or ',
      { de: '-er' },
      '.',
    ],
    points: [
      ['Learn each noun together with its plural, as in ', { de: 'der Tisch, die Tische' }, '.'],
      ['Some plurals also take an umlaut: ', { de: 'Buch' }, ' becomes ', { de: 'Bücher' }, '.'],
      ['Many words from other languages end in ', { de: '-s' }, ', as in ', { de: 'Autos' }, '.'],
    ],
  })
  expect(explanations?.fa.points?.slice(0, 2)).toEqual([
    ['هر اسم را همراه با جمعش یاد بگیرید، مثل ', { de: 'der Tisch, die Tische' }, '.'],
    ['بعضی جمع‌ها دو نقطه (', { de: 'Umlaut' }, ') هم می‌گیرند: ', { de: 'Buch' }, ' می‌شود ', { de: 'Bücher' }, '.'],
  ])
})

test('simple German may keep its rule alone, and a rule written the old way, with no points, still passes', async () => {
  const { bundle } = await compileContent(fixtureContent)

  expect(explanationsOf(bundle?.nodes, 'grammar-102')?.de).toEqual({
    rule: [
      'Ein Test-Nomen hat eine eigene Pluralform. Viele enden auf ',
      { de: '-e' },
      ', ',
      { de: '-en' },
      ' oder ',
      { de: '-er' },
      '.',
    ],
  })
  expect(explanationsOf(bundle?.nodes, 'grammar-001')?.en).toEqual({
    rule: ['A fixture verb takes the ending of its person. With ', { de: 'ich' }, ' the ending is ', { de: '-e' }, '.'],
  })
})

test('a list of points is never empty', async () => {
  const content = await fixtureContentWith({
    [POINTS]: changeNode((node) => {
      node.explanations.fa.points = []
    }),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.errors.map(({ file, node, where }) => ({ file, node, where }))).toEqual([
    { file: POINTS, node: 'grammar-102', where: 'explanations.fa.points' },
  ])
  expect(bundle).toBeNull()
})

test('points belong to the rule of a grammar node: an exam-part node writes none', async () => {
  const content = await fixtureContentWith({
    [EXAM_PART]: changeNode((node) => {
      node.explanations.en.points = ['A point is part of a grammar rule.']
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

test('search finds a node by a word that stands only in one of its points, and shows the rule with its points', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) throw new Error('the fixture content did not compile')

  // "umlaut" stands in no other part of grammar-102 (grammar-010 is about umlauts, and is found too).
  const results = prepareSearch(bundle.index.nodes, bundle.search.en, 'en')('umlaut')
  expect(results.find((result) => result.node.id === 'grammar-102')?.passage).toEqual([
    'A fixture noun has its own plural form. Many end in ',
    { de: '-e' },
    ', ',
    { de: '-en' },
    ' or ',
    { de: '-er' },
    '. Learn each noun together with its plural, as in ',
    { de: 'der Tisch, die Tische' },
    '. Some plurals also take an umlaut: ',
    { de: 'Buch' },
    ' becomes ',
    { de: 'Bücher' },
    '. Many words from other languages end in ',
    { de: '-s' },
    ', as in ',
    { de: 'Autos' },
    '. Two forms are common: Mostly masculine ',
    { de: '-e' },
    ', as in ',
    { de: 'der Hund, die Hunde' },
    '. Mostly feminine ',
    { de: '-en' },
    ', as in ',
    { de: 'die Frau, die Frauen' },
    '. Each plural is also in the table below.',
  ])

  const persian = prepareSearch(bundle.index.nodes, bundle.search.fa, 'fa')('همراه با جمعش')
  expect(persian.map((result) => result.node.id)).toEqual(['grammar-102'])
})
