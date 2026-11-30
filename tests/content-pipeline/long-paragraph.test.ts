import { expect, test } from 'vitest'
import { compileContent, formatReport } from '../../src/content-pipeline/index.ts'
import {
  COMING_SOON,
  changeNode,
  changeReviewedNode,
  EXAM_PART,
  fixtureContentWith,
  GLOSSARY,
  type LooseNode,
  PUBLISHED,
} from './fixture.ts'

// In the fixture, grammar-102 writes its rule as a main point plus points.
const POINTS = 'nodes/grammar/grammar-102.yaml'

const FOUR_SENTENCES = 'A fixture verb takes an ending. The ending shows the person. It is short. Learn it.'
const FOUR_PERSIAN_SENTENCES = 'فعل آزمایشی پایانه می‌گیرد. پایانه شخص را نشان می‌دهد. کوتاه است. آن را یاد بگیرید.'

test('a rule of four sentences is a warning, not an error: the content still compiles', async () => {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.explanations.en.rule = FOUR_SENTENCES
    }),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.ok).toBe(true)
  expect(report.errors).toEqual([])
  expect(report.warnings).toEqual([
    {
      severity: 'warning',
      file: PUBLISHED,
      node: 'grammar-001',
      where: 'explanations.en.rule',
      message: expect.stringContaining('4 sentences'),
    },
  ])
  expect(bundle).not.toBeNull()
})

test('three sentences are fine', async () => {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.explanations.en.rule = 'A fixture verb takes an ending. The ending shows the person. Learn it'
    }),
  })

  expect((await compileContent(content)).report.warnings).toEqual([])
})

test('the printed report lists the warnings apart from the errors, with a count of each', async () => {
  const longRule = changeNode((node) => {
    node.explanations.en.rule = FOUR_SENTENCES
  })
  const passing = await fixtureContentWith({ [PUBLISHED]: longRule })
  const failing = await fixtureContentWith({
    [PUBLISHED]: longRule,
    [COMING_SOON]: changeNode((node) => {
      node.prerequisites = ['grammar-099']
    }),
  })

  const warning = `WARNING node grammar-001 (${PUBLISHED} at explanations.en.rule): 4 sentences in one paragraph; a paragraph or point has at most 3. Keep the main point short and put the details in points of their own`
  expect(formatReport((await compileContent(passing)).report).split('\n')).toEqual([
    warning,
    'Content has 1 warning. They fail nothing.',
    'Content OK. Nodes: 15 (11 published, 4 coming soon). Questions: 143.',
  ])
  expect(formatReport((await compileContent(failing)).report).split('\n')).toEqual([
    `ERROR node grammar-002 (${COMING_SOON} at prerequisites[0]): points nowhere: there is no node "grammar-099"`,
    warning,
    'Content has 1 warning. They fail nothing.',
    'Content has 1 error. Nothing was compiled.',
  ])
})

test('German in asterisks is an example, not a sentence of the explanation', async () => {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.explanations.en.rule =
        'The verb takes the ending of its person: *Ich wohne hier. Du wohnst dort. Er wohnt da.* Learn the endings. They are short.'
    }),
  })

  expect((await compileContent(content)).report.warnings).toEqual([])
})

test('a term mark counts as the text it shows, not as its brackets', async () => {
  const marked = (rule: string) =>
    fixtureContentWith({
      [PUBLISHED]: changeNode((node) => {
        node.explanations.en.rule = rule
      }),
    })

  // Three sentences: a mark that shows the glossary name is one word.
  const three = await marked('The [[plural]] takes an ending. The [[umlaut|dots]] change the sound. Learn [[plural]]')
  expect((await compileContent(three)).report.warnings).toEqual([])

  // Four: the sentence end inside the shown text ends a sentence on the page.
  const four = await marked(
    'The [[plural|plural.]] It takes an ending. The [[umlaut|dots]] change the sound. Learn it.',
  )
  expect((await compileContent(four)).report.warnings).toEqual([
    expect.objectContaining({ where: 'explanations.en.rule', message: expect.stringContaining('4 sentences') }),
  ])
})

test('a Persian «؟» ends a sentence', async () => {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.explanations.fa.rule = 'پایانه چیست؟ پایانه شخص را نشان می‌دهد. کوتاه است. آن را یاد بگیرید.'
    }),
  })

  expect((await compileContent(content)).report.warnings).toEqual([
    expect.objectContaining({ where: 'explanations.fa.rule', message: expect.stringContaining('4 sentences') }),
  ])
})

const withRule = (language: 'en' | 'fa', rule: string) =>
  fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.explanations[language].rule = rule
    }),
  })

test('an end mark inside Persian quotes or brackets ends no sentence', async () => {
  // Three sentences: the «؟» of the quoted phrases and of the translations
  // in brackets belong to the quote, not to the sentence around it.
  const three = await withRule(
    'fa',
    'در فارسی «چه جور ماشینی؟» با «کدام ماشین؟» فرق دارد. با *Was für ein Auto hast du?* (چه جور ماشینی داری؟) نوع ماشین را می‌پرسید. با *Könnten Sie mir bitte kurz antworten?* (ممکن است لطفاً کوتاه جوابم را بدهید؟) مؤدبانه می‌پرسید.',
  )
  expect((await compileContent(three)).report.warnings).toEqual([])

  // A real fourth sentence still warns.
  const four = await withRule(
    'fa',
    'در فارسی «چه جور ماشینی؟» با «کدام ماشین؟» فرق دارد. با *Was für ein Auto hast du?* (چه جور ماشینی داری؟) نوع ماشین را می‌پرسید. کوتاه است. آن را یاد بگیرید.',
  )
  expect((await compileContent(four)).report.warnings).toEqual([
    expect.objectContaining({ where: 'explanations.fa.rule', message: expect.stringContaining('4 sentences') }),
  ])
})

test('an end mark inside English quotes ends no sentence, unless a new sentence follows', async () => {
  // Three sentences: the quoted questions stand inside them.
  const three = await withRule(
    'en',
    'English asks “what kind of car?” or "which car?", and German makes the same difference. The German „which one?“ is *welch-*. Learn it.',
  )
  expect((await compileContent(three)).report.warnings).toEqual([])

  // Four: a quote that ends its sentence, before a capital letter, still ends it.
  const four = await withRule(
    'en',
    'English can ask "Do you know where she lives?" German does the same. The verb goes to the end. Learn it.',
  )
  expect((await compileContent(four)).report.warnings).toEqual([
    expect.objectContaining({ where: 'explanations.en.rule', message: expect.stringContaining('4 sentences') }),
  ])
})

const everyText: Array<[string, string, (node: LooseNode) => void, { where: string; question?: string }]> = [
  [
    'a point',
    POINTS,
    (node) => (node.explanations.fa.points[1] = FOUR_PERSIAN_SENTENCES),
    { where: 'explanations.fa.points[1]' },
  ],
  [
    'the reason of a mistake',
    PUBLISHED,
    (node) => (node.mistakes[0].why.en = FOUR_SENTENCES),
    { where: 'mistakes[0].why.en' },
  ],
  [
    'the explanation of a question',
    PUBLISHED,
    (node) => (node.questions[2].explanation.fa = FOUR_PERSIAN_SENTENCES),
    { where: 'questions[2].explanation.fa', question: 'q3' },
  ],
  [
    'the task of an exam part',
    EXAM_PART,
    (node) => (node.explanations.en.task = FOUR_SENTENCES),
    { where: 'explanations.en.task' },
  ],
  [
    'the scoring of an exam part',
    EXAM_PART,
    (node) => (node.explanations.fa.scoring = FOUR_PERSIAN_SENTENCES),
    { where: 'explanations.fa.scoring' },
  ],
  [
    'an approach step',
    EXAM_PART,
    (node) => (node.explanations.en.approach[1] = FOUR_SENTENCES),
    { where: 'explanations.en.approach[1]' },
  ],
  [
    'the explanation of a practice item',
    EXAM_PART,
    (node) => (node.practice[0].items[0].explanation.en = FOUR_SENTENCES),
    { where: 'practice[0].items[0].explanation.en', question: 't1/i1' },
  ],
]

test.each(everyText)('%s of four sentences is a warning', async (_, file, change, place) => {
  const content = await fixtureContentWith({ [file]: changeReviewedNode(change) })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([])
  expect(report.warnings).toEqual([
    expect.objectContaining({ severity: 'warning', file, ...place, message: expect.stringContaining('4 sentences') }),
  ])
})

test('a glossary explanation of four sentences is a warning, in English and in Persian', async () => {
  const content = await fixtureContentWith({
    [GLOSSARY]: (text) =>
      text
        .replace('The form of a noun for more than one thing.', FOUR_SENTENCES)
        .replace('حرفی مثل *a*، *o* یا *u* که خودش صدا دارد.', FOUR_PERSIAN_SENTENCES),
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([])
  expect(report.warnings).toEqual([
    {
      severity: 'warning',
      file: GLOSSARY,
      where: '[0].explanation.en',
      message: expect.stringContaining('4 sentences'),
    },
    {
      severity: 'warning',
      file: GLOSSARY,
      where: '[2].explanation.fa',
      message: expect.stringContaining('4 sentences'),
    },
  ])
})

test('the simple German is left as it is for now', async () => {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.explanations.de.rule = 'Ein Test-Verb hat eine Endung. Die Endung zeigt die Person. Sie ist kurz. Lerne sie.'
    }),
  })

  expect((await compileContent(content)).report.warnings).toEqual([])
})
