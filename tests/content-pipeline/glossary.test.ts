import { expect, test } from 'vitest'
import type { GrammarContent, PracticeContent } from '../../src/content-model/index.ts'
import { compileContent } from '../../src/content-pipeline/index.ts'
import {
  changeNode,
  changeReviewedNode,
  EXAM_PART,
  fixtureContent,
  fixtureContentWith,
  GLOSSARY,
  MARKS_TERMS,
} from './fixture.ts'

test('a term mark stays a reference to the glossary, also with a visible text, and the bundle has the entry', async () => {
  const { report, bundle } = await compileContent(fixtureContent)

  expect(report.errors).toEqual([])
  const node = bundle?.nodes.find((one) => one.id === 'grammar-010')
  const content = node?.content as GrammarContent
  expect(content.explanations.en.rule).toEqual([
    'A fixture word may hold ',
    { de: 'ä' },
    ', ',
    { de: 'ö' },
    ', ',
    { de: 'ü' },
    ' or ',
    { de: 'ß' },
    '. Many ',
    { term: 'plural', text: ['plurals'] },
    ' take an ',
    { term: 'umlaut' },
    ': ',
    { de: 'der Apfel' },
    ', ',
    { de: 'die Äpfel' },
    '.',
  ])
  expect(content.mistakes[0]?.why).toEqual({
    en: ['The ', { term: 'plural' }, ' of ', { de: 'der Apfel' }, ' takes an ', { term: 'umlaut' }, '.'],
    fa: [{ term: 'plural', text: ['جمعِ'] }, ' ', { de: 'der Apfel' }, ' ', { term: 'umlaut' }, ' می‌گیرد.'],
    de: ['Der Plural von ', { de: 'der Apfel' }, ' hat einen Umlaut.'],
  })

  expect(bundle?.glossary.en).toEqual({
    plural: { name: ['plural'], explanation: ['The form of a noun for more than one thing.'] },
    umlaut: {
      name: ['umlaut'],
      explanation: [
        'The two dots over ',
        { de: 'a' },
        ', ',
        { de: 'o' },
        ' or ',
        { de: 'u' },
        '. They change the sound.',
      ],
    },
    vowel: {
      name: ['vowel'],
      explanation: [
        'A letter that is a sound of its own, such as ',
        { de: 'a' },
        ', ',
        { de: 'o' },
        ' or ',
        { de: 'u' },
        '.',
      ],
    },
  })
  expect(bundle?.glossary.fa.umlaut?.name).toEqual([{ de: 'Umlaut' }])
  // There are no German entries yet: a mark is never allowed in simple German.
  expect(bundle?.glossary.de).toEqual({})
})

test('the Persian of the glossary is held to the spelling and to German in asterisks', async () => {
  const content = await fixtureContentWith({
    [GLOSSARY]: (text) =>
      text
        .replace('fa: "*Umlaut*"', 'fa: Umlaut')
        .replace('شکلِ اسم برای بیش از یک چیز.', 'شکلِ اسم برای بیش از يک چیز.'),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: GLOSSARY,
      where: '[1].name.fa',
      message: 'German outside asterisks: "Umlaut". A Persian page shows it in the wrong order; write *Umlaut*',
    },
    {
      file: GLOSSARY,
      where: '[0].explanation.fa',
      message: 'Arabic letter "ي" in Persian text: write the Persian "ی"',
    },
  ])
  expect(bundle).toBeNull()
})

test('a term mark in Persian is held to the rules by what it shows', async () => {
  const content = await fixtureContentWith({
    [MARKS_TERMS]: changeNode((node) => {
      // The id is Latin, but the page shows the name: no German outside asterisks.
      node.explanations.fa.rule = 'بسیاری از جمع‌ها [[umlaut]] می‌گیرند.'
      // What a mark shows instead is Persian text like any other.
      node.mistakes[0].why.fa = '[[plural|جمع ها]] *der Apfel* اوملاوت می‌گیرد.'
    }),
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: MARKS_TERMS,
      node: 'grammar-010',
      where: 'mistakes[0].why.fa',
      message: 'A space before "ها" in Persian text: join it with a half-space (U+200C), "‌ها"',
    },
  ])
})

test('search finds a marked term by what the page shows for it', async () => {
  const { bundle } = await compileContent(fixtureContent)

  const passages = (language: 'en' | 'fa') =>
    bundle?.search[language].entries.find((entry) => entry.node === 'grammar-010')?.passages
  expect(passages('en')?.[0]).toContain('. Many plurals take an umlaut: ')
  expect(passages('fa')?.at(-1)).toEqual([
    { de: 'Die Äpfel sind schön.' },
    ' – جمعِ ',
    { de: 'der Apfel' },
    ' ',
    { de: 'Umlaut' },
    ' می‌گیرد.',
  ])
})

test('a glossary entry with a language missing is rejected', async () => {
  const content = await fixtureContentWith({
    [GLOSSARY]: (text) => text.replace('    fa: دو نقطه روی', '    de: Zwei Punkte'),
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([
    { file: GLOSSARY, where: '[1].explanation.fa', message: 'is missing; this text is needed in fa' },
    { file: GLOSSARY, where: '[1].explanation', message: 'Unrecognized key: "de"' },
  ])
})

test('two glossary entries with one id are rejected', async () => {
  const content = await fixtureContentWith({
    [GLOSSARY]: (text) =>
      `${text}\n- id: plural\n  name: { en: plural, fa: جمع }\n  explanation: { en: More than one., fa: بیش از یکی. }\n`,
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([{ file: GLOSSARY, where: '[3].id', message: 'duplicated term id: "plural"' }])
})

test('a point of a rule may mark a term too, and search finds the point by the term name', async () => {
  const content = await fixtureContentWith({
    [MARKS_TERMS]: changeNode((node) => {
      node.explanations.en.points = ['Most [[plural|plurals]] end in *-e*.', 'Learn the [[plural]] with the noun.']
    }),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.errors).toEqual([])
  const node = bundle?.nodes.find((one) => one.id === 'grammar-010')
  expect((node?.content as GrammarContent | undefined)?.explanations.en.points).toEqual([
    ['Most ', { term: 'plural', text: ['plurals'] }, ' end in ', { de: '-e' }, '.'],
    ['Learn the ', { term: 'plural' }, ' with the noun.'],
  ])
  const passages = bundle?.search.en.entries.find((entry) => entry.node === 'grammar-010')?.passages
  expect(JSON.stringify(passages?.[0])).toContain('Learn the plural with the noun.')
})

test('the explanation of an exam part’s practice item may mark a term, and the bundle has the entry', async () => {
  const content = await fixtureContentWith({
    [EXAM_PART]: changeReviewedNode((node) => {
      node.practice[0].items[0].explanation.en = 'He writes *ich wohne* in the [[plural|plural]]? No: one [[vowel]].'
    }),
    // No other node marks a vowel, so the glossary ships it only for this item.
    [MARKS_TERMS]: changeNode((node) => {
      node.explanations.en.points = ['An [[umlaut]] stands over *a*, *o* or *u*.']
      node.explanations.fa.points = ['[[umlaut]] روی *a*، *o* یا *u* می‌آید.']
    }),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.errors).toEqual([])
  const part = bundle?.nodes.find((one) => one.id === 'exam-lesen-1')?.content as PracticeContent | undefined
  expect(part?.practice[0]?.items[0]?.explanation.en).toEqual([
    'He writes ',
    { de: 'ich wohne' },
    ' in the ',
    { term: 'plural', text: ['plural'] },
    '? No: one ',
    { term: 'vowel' },
    '.',
  ])
  expect(Object.keys(bundle?.glossary.en ?? {})).toEqual(['plural', 'umlaut', 'vowel'])
})

test('a term’s equivalent in a learner language ships with the term in that language only', async () => {
  const { report, bundle } = await compileContent(fixtureContent)

  expect(report.errors).toEqual([])
  // The fixture gives umlaut an equivalent in Persian, and none in English.
  expect(bundle?.glossary.fa.umlaut).toEqual({
    name: [{ de: 'Umlaut' }],
    equivalent: ['دو نقطه'],
    explanation: [
      'دو نقطه روی ',
      { de: 'a' },
      '، ',
      { de: 'o' },
      ' یا ',
      { de: 'u' },
      '. این دو نقطه صدا را عوض می‌کنند.',
    ],
  })
  expect(bundle?.glossary.en.umlaut).not.toHaveProperty('equivalent')
  expect(bundle?.glossary.fa.plural).not.toHaveProperty('equivalent')
})

test('an equivalent may hold German in asterisks, and its Persian is held to the same rules as the name', async () => {
  const marked = await fixtureContentWith({
    [GLOSSARY]: (text) => text.replace('    fa: دو نقطه', '    en: two dots over *a*\n    fa: دو نقطه روی *a*'),
  })
  const { report: markedReport, bundle } = await compileContent(marked)
  expect(markedReport.errors).toEqual([])
  expect(bundle?.glossary.en.umlaut?.equivalent).toEqual(['two dots over ', { de: 'a' }])

  const unmarked = await fixtureContentWith({
    [GLOSSARY]: (text) => text.replace('    fa: دو نقطه', '    fa: دو نقطه روي a'),
  })
  const { report } = await compileContent(unmarked)
  expect(report.errors).toEqual([
    {
      file: GLOSSARY,
      where: '[1].equivalent.fa',
      message: 'German outside asterisks: "a". A Persian page shows it in the wrong order; write *a*',
    },
    {
      file: GLOSSARY,
      where: '[1].equivalent.fa',
      message: 'Arabic letter "ي" in Persian text: write the Persian "ی"',
    },
  ])
})

test('an equivalent cannot mark a term, and simple German has none', async () => {
  const marking = await fixtureContentWith({
    [GLOSSARY]: (text) => text.replace('    fa: دو نقطه', '    fa: دو نقطه روی [[vowel]]'),
  })
  expect((await compileContent(marking)).report.errors).toEqual([
    {
      file: GLOSSARY,
      where: '[1].equivalent.fa',
      message: 'a glossary entry cannot mark a term: write the name of the other term in words',
    },
  ])

  const inGerman = await fixtureContentWith({
    [GLOSSARY]: (text) => text.replace('    fa: دو نقطه', '    fa: دو نقطه\n    de: zwei Punkte'),
  })
  expect((await compileContent(inGerman)).report.errors).toEqual([
    { file: GLOSSARY, where: '[1].equivalent', message: 'Unrecognized key: "de"' },
  ])
})
