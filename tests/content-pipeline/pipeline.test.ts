import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from 'vitest'
import { parse } from 'yaml'
import { compileContent, formatReport } from '../../src/content-pipeline/index.ts'
import { COMING_SOON, changeNode, errorsOf, fixtureContent, fixtureContentWith, PUBLISHED } from './fixture.ts'

test('the index says which nodes have a test, so the tree can offer it without loading the node', async () => {
  const { bundle } = await compileContent(fixtureContent)

  const hasTest = Object.fromEntries((bundle?.index.nodes ?? []).map((node) => [node.id, node.hasTest]))
  expect(hasTest['grammar-001']).toBe(true)
  // Not written yet: nothing to test.
  expect(hasTest['grammar-002']).toBe(false)
  // An exam part with a practice task: that task is its test, at the same address.
  expect(hasTest['exam-lesen-1']).toBe(true)
  // Published, but without a pool or a practice task: a score is typed in instead.
  expect(hasTest['exam-schreiben-1']).toBe(false)
  expect(hasTest['exam-sprechen-1']).toBe(false)
})

test('a draft pool inside a "coming soon" node is not a test', async () => {
  const published = await readFile(path.join(fixtureContent, PUBLISHED), 'utf8')
  const content = await fixtureContentWith({
    [COMING_SOON]: changeNode((node) => {
      node.questions = parse(published).questions
    }),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.errors).toEqual([])
  expect(bundle?.index.nodes.find((node) => node.id === 'grammar-002')?.hasTest).toBe(false)
})

test('valid content compiles and the report counts what was found', async () => {
  const { report, bundle } = await compileContent(fixtureContent)

  expect(report).toEqual({
    ok: true,
    errors: [],
    // The word forms of the conversation that no earlier node holds, each one named in unknown-word-forms.test.ts. They fail nothing.
    warnings: Array.from({ length: 22 }, () => expect.objectContaining({ node: 'conversation-fixture-basics' })),
    // The questions are the pools of the grammar and phrases nodes, the twenty-eight made from the fourteen words of the vocabulary node, the twelve items of the reading
    // part's two practice tasks, the fourteen of the listening part's two and the four items of the conversation. A writing or speaking part asks none that the app scores.
    nodes: { total: 17, published: 12, comingSoon: 5 },
    questions: 153,
  })
  expect(bundle).not.toBeNull()
})

test('a node file that breaks the content model is reported by file and place, and nothing is compiled', async () => {
  const content = await fixtureContentWith({
    'nodes/grammar/grammar-001.yaml': (text) => text.replace('kind: grammar', 'kind: grammer'),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.ok).toBe(false)
  expect(report.errors).toEqual([
    {
      file: 'nodes/grammar/grammar-001.yaml',
      node: 'grammar-001',
      where: 'kind',
      message: expect.stringContaining('"grammar"'),
    },
  ])
  expect(bundle).toBeNull()
})

test('the printed report names the node of every error and, inside a question, the question', async () => {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.questions[1].answer = 'wohnt'
    }),
    [COMING_SOON]: changeNode((node) => {
      node.prerequisites = ['grammar-099']
    }),
  })

  const { report } = await compileContent(content)

  expect(formatReport(errorsOf(report)).split('\n')).toEqual([
    'ERROR node grammar-001, question q2 (nodes/grammar/grammar-001.yaml at questions[1].answer): no correct answer: "wohnt" is not one of the options',
    'ERROR node grammar-002 (nodes/grammar/grammar-002.yaml at prerequisites[0]): points nowhere: there is no node "grammar-099"',
    'Content has 2 errors. Nothing was compiled.',
  ])
})

test('the printed report lists the warnings apart from the errors, with a count of each', () => {
  // No check warns at the moment, so the report is made by hand.
  const warning = {
    severity: 'warning' as const,
    file: PUBLISHED,
    node: 'grammar-001',
    where: 'explanations.en.rule',
    message: 'something to fix later',
  }
  const error = { file: COMING_SOON, node: 'grammar-002', where: 'prerequisites[0]', message: 'something wrong' }
  const counts = { nodes: { total: 15, published: 11, comingSoon: 4 }, questions: 143 }

  const printedWarning = `WARNING node grammar-001 (${PUBLISHED} at explanations.en.rule): something to fix later`
  expect(formatReport({ ok: true, errors: [], warnings: [warning], ...counts }).split('\n')).toEqual([
    printedWarning,
    'Content has 1 warning. They fail nothing.',
    'Content OK. Nodes: 15 (11 published, 4 coming soon). Questions: 143.',
  ])
  expect(formatReport({ ok: false, errors: [error], warnings: [warning], ...counts }).split('\n')).toEqual([
    `ERROR node grammar-002 (${COMING_SOON} at prerequisites[0]): something wrong`,
    printedWarning,
    'Content has 1 warning. They fail nothing.',
    'Content has 1 error. Nothing was compiled.',
  ])
})
