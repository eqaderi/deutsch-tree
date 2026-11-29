import { expect, test } from 'vitest'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { changeNode, changeReviewedNode, EXAM_PART, fixtureContentWith, GLOSSARY, MARKS_TERMS } from './fixture.ts'

test('a term mark whose id is not in the glossary is rejected, wherever a mark may stand', async () => {
  const content = await fixtureContentWith({
    [MARKS_TERMS]: changeNode((node) => {
      node.explanations.en.rule = 'Many [[plurals]] take an [[umlaut]].'
      node.mistakes[0].why.fa = 'جمعِ *der Apfel* [[umlaut-sign|اوملاوت]] می‌گیرد.'
      node.questions[0].explanation.en = 'The game is *Fußball*, with [[eszett]].'
    }),
    [EXAM_PART]: changeReviewedNode((node) => {
      node.explanations.en.approach[0] = `${node.explanations.en.approach[0]} Mind the [[dativ]].`
      node.practice[0].items[1].explanation.fa = 'خانه *klein, aber hell* است، یک [[adjektiv]].'
    }),
  })

  const { report, bundle } = await compileContent(content)

  const unknown = (id: string) =>
    `the term mark [[${id}]] names no entry of ${GLOSSARY}: add the term there, or mark one that is in it`
  expect(report.errors).toEqual([
    { file: EXAM_PART, node: 'exam-lesen-1', where: 'explanations.en.approach[0]', message: unknown('dativ') },
    {
      file: EXAM_PART,
      node: 'exam-lesen-1',
      question: 't1/i2',
      where: 'practice[0].items[1].explanation.fa',
      message: unknown('adjektiv'),
    },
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
