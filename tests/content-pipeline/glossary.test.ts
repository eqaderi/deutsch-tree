import { expect, test } from 'vitest'
import type { GrammarContent } from '../../src/content-model/index.ts'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { changeNode, EXAM_PART, fixtureContent, fixtureContentWith, GLOSSARY, MARKS_TERMS } from './fixture.ts'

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
  })
  expect(bundle?.glossary.fa.umlaut?.name).toEqual([{ de: 'Umlaut' }])
  // There are no German entries yet: a mark is never allowed in simple German.
  expect(bundle?.glossary.de).toEqual({})
})

test('a term mark whose id is not in the glossary is rejected, wherever a mark may stand', async () => {
  const content = await fixtureContentWith({
    [MARKS_TERMS]: changeNode((node) => {
      node.explanations.en.rule = 'Many [[plurals]] take an [[umlaut]].'
      node.mistakes[0].why.fa = 'جمعِ *der Apfel* [[umlaut-sign|اوملاوت]] می‌گیرد.'
      node.questions[0].explanation.en = 'The game is *Fußball*, with [[eszett]].'
    }),
    [EXAM_PART]: changeNode((node) => {
      node.explanations.en.approach[0] = `${node.explanations.en.approach[0]} Mind the [[dativ]].`
    }),
  })

  const { report, bundle } = await compileContent(content)

  const unknown = (id: string) =>
    `the term mark [[${id}]] names no entry of ${GLOSSARY}: add the term there, or mark one that is in it`
  expect(report.errors).toEqual([
    { file: EXAM_PART, node: 'exam-lesen-1', where: 'explanations.en.approach[0]', message: unknown('dativ') },
    { file: MARKS_TERMS, node: 'grammar-010', where: 'explanations.en.rule', message: unknown('plurals') },
    { file: MARKS_TERMS, node: 'grammar-010', where: 'mistakes[0].why.fa', message: unknown('umlaut-sign') },
    {
      file: MARKS_TERMS,
      node: 'grammar-010',
      question: 'q1',
      where: 'questions[0].explanation.en',
      message: unknown('eszett'),
    },
  ])
  expect(bundle).toBeNull()
})

test('a term mark in simple German is rejected, even when the glossary has the term', async () => {
  const content = await fixtureContentWith({
    [MARKS_TERMS]: changeNode((node) => {
      node.explanations.de.rule = 'Viele Pluralformen bekommen einen [[umlaut]].'
      node.questions[1].explanation.de = 'Das Test-Wetter ist immer *schön*, mit [[umlaut|Umlaut]].'
    }),
  })

  const { report, bundle } = await compileContent(content)

  const message =
    'a term mark in simple German: the glossary has no German explanations yet, so simple German names the term in words'
  expect(report.errors).toEqual([
    { file: MARKS_TERMS, node: 'grammar-010', where: 'explanations.de.rule', message },
    { file: MARKS_TERMS, node: 'grammar-010', question: 'q2', where: 'questions[1].explanation.de', message },
  ])
  expect(bundle).toBeNull()
})

test('a term mark outside the texts that explain is rejected: it would show as written', async () => {
  const content = await fixtureContentWith({
    [MARKS_TERMS]: changeNode((node) => {
      node.title.en = 'Fixture [[umlaut]]s'
      node.examples[1].en = 'The apples ([[plural]]) are lovely.'
    }),
  })

  const { report } = await compileContent(content)

  const message =
    'a term mark is allowed only in a rule and its points, the reason of a mistake, the explanation of a question and the explanations of an exam part; anywhere else it shows as written'
  expect(report.errors).toEqual([
    { file: MARKS_TERMS, node: 'grammar-010', where: 'title.en', message },
    { file: MARKS_TERMS, node: 'grammar-010', where: 'examples[1].en', message },
  ])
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
    [GLOSSARY]: (text) => text.replace('    fa: دو نقطه', '    de: Zwei Punkte'),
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

  expect(report.errors).toEqual([{ file: GLOSSARY, where: '[2].id', message: 'duplicated term id: "plural"' }])
})
