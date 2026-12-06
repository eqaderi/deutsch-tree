import { expect, test } from 'vitest'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { changeReviewedNode, fixtureContentWith, type LooseNode, warningsOfTheFixture } from './fixture.ts'

// An explanation may open a point, a label or a line with an emoji that pictures it (content/README.md,
// "A published grammar node"). The content checks read the emoji as neither a word, a sentence, German nor
// a misspelling. In the fixture, grammar-102 writes its rule as a main point plus points with lines.
const POINTS = 'nodes/grammar/grammar-102.yaml'

const withExplanations = (change: (node: LooseNode) => void) =>
  fixtureContentWith({ [POINTS]: changeReviewedNode(change) })

test('emoji at the start of points, labels and lines pass every check, in English and Persian', async () => {
  const content = await withExplanations((node) => {
    node.explanations.en.points[0] = '📍 Learn each noun together with its plural, as in *der Tisch, die Tische*.'
    node.explanations.en.points[1] = '⚠️ Some plurals also take an umlaut: *Buch* becomes *Bücher*.'
    node.explanations.en.points[3].lines[0].label = '👥 Mostly masculine'
    node.explanations.en.points[3].lines[2] = '📋 Each [[plural]] is also in the table below.'
    node.explanations.fa.points[0] = '📍 هر اسم را همراه با جمعش یاد بگیرید، مثل *der Tisch, die Tische*.'
    node.explanations.fa.points[1] = '⚠️ بعضی جمع‌ها دو نقطه (*Umlaut*) هم می‌گیرند: *Buch* می‌شود *Bücher*.'
    node.explanations.fa.points[2].lines[0].label = '👥 بیشتر اسم‌های مذکر'
    node.explanations.fa.points[2].lines[2] = '📋 هر [[plural]] در جدول پایین هم آمده است.'
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([])
  expect(report.warnings).toEqual(await warningsOfTheFixture())
})

test('an emoji is not counted as a sentence: three sentences with emoji between and after them are fine', async () => {
  const content = await withExplanations((node) => {
    node.explanations.en.rule = '⏰ A fixture noun has a plural. 🎯 Learn it. 🙋 Use it. ✅'
    node.explanations.fa.rule = '⏰ هر اسم جمعی دارد. 🎯 آن را یاد بگیرید. 🙋 از آن استفاده کنید. ✅'
    node.explanations.en.points[3].lines[1].text = '*-en*, as in *die Frau, die Frauen*. ✅'
    node.explanations.fa.points[2].lines[1].text = '*-en*، مثل *die Frau, die Frauen*. ✅'
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([])
})
