/** The tree that the simulation of the review load walks, read from the compiled fixture content. */
import { expect, test } from 'vitest'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { simulatedTree } from '../../src/learning-engine/review-load.ts'
import { fixtureContent } from '../content-pipeline/fixture.ts'

test('the simulated tree is the published nodes in curriculum order, with the words or the questions and the round size of each', async () => {
  const { bundle } = await compileContent(fixtureContent)

  expect(simulatedTree(bundle?.nodes ?? [])).toEqual([
    { kind: 'grammar', questions: 19, roundSize: 10 }, // grammar-001
    { kind: 'grammar', questions: 16, roundSize: 15 }, // grammar-010 draws 15 of its 16
    { kind: 'conversation' }, // conversation-fixture-basics; grammar-002 after it is coming soon
    { kind: 'vocabulary', words: 14, roundSize: 10 }, // vocabulary-fixture-home; -family before it is coming soon
    { kind: 'grammar', questions: 15, roundSize: 10 }, // grammar-101
    { kind: 'grammar', questions: 15, roundSize: 10 }, // grammar-102
    { kind: 'grammar', questions: 15, roundSize: 10 }, // grammar-103; grammar-201 after it is coming soon
    { kind: 'exam-part' }, // exam-lesen-1
    { kind: 'exam-part' }, // exam-schreiben-1
    { kind: 'exam-part' }, // exam-sprechen-1
    { kind: 'phrases', questions: 15, roundSize: 10 }, // phrases-greeting; exam-schreiben-3 after it is coming soon
    { kind: 'exam-part' }, // exam-hoeren-3
  ])
})
