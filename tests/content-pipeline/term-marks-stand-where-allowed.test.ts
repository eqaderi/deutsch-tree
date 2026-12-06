import { expect, test } from 'vitest'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { changeNode, fixtureContentWith, MARKS_TERMS } from './fixture.ts'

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
    'a term mark is allowed only in a rule and its points, the reason of a mistake, the explanation of a question, of a practice item or of an item of a conversation, and the explanations of an exam part; anywhere else it shows as written'
  expect(report.errors).toEqual([
    { file: MARKS_TERMS, node: 'grammar-010', where: 'title.en', message },
    { file: MARKS_TERMS, node: 'grammar-010', where: 'examples[1].en', message },
  ])
})
