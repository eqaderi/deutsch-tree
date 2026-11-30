import { expect, test } from 'vitest'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { changeNode, fixtureContent, fixtureContentWith } from './fixture.ts'

// In the fixture, grammar-102 ends its English and its Persian points with a point that has lines:
// two with a label, then one without.
const POINTS = 'nodes/grammar/grammar-102.yaml'

test('the lines of the fixture, each one sentence with its label, pass', async () => {
  const { report } = await compileContent(fixtureContent)

  expect(report.errors).toEqual([])
})

test('a line of two sentences is rejected, with its label counted as part of it', async () => {
  const content = await fixtureContentWith({
    [POINTS]: changeNode((node) => {
      node.explanations.en.points[3].lines[0].text = '*-e*, as in *die Hunde*. Learn it.'
      node.explanations.fa.points[2].lines[1].label = 'بیشتر اسم‌های مؤنث.'
    }),
  })

  const { report, bundle } = await compileContent(content)

  const twoSentences = { severity: 'error', file: POINTS, node: 'grammar-102' }
  expect(report.errors).toEqual([
    {
      ...twoSentences,
      where: 'explanations.en.points[3].lines[0]',
      message:
        '2 sentences in one line; a line under a point, with its label, is at most 1 sentence. Shorten it, or make it a point of its own',
    },
    {
      ...twoSentences,
      where: 'explanations.fa.points[2].lines[1]',
      message: expect.stringContaining('2 sentences in one line'),
    },
  ])
  expect(bundle).toBeNull()
})
