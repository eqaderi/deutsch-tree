/** The tree that the simulation of the review load walks, read from the compiled fixture content. */
import { expect, test } from 'vitest'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { conversationsToCome, simulatedTree } from '../../src/learning-engine/review-load.ts'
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
  expect(conversationsToCome(simulatedTree(bundle?.nodes ?? []), bundle?.nodes ?? [])).toBe(0)
})

test('with the chapters, every chapter of grammar, vocabulary or phrases that the learner can reach ends with a conversation, written or still to come', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) throw new Error('the fixture content does not compile')

  const tree = simulatedTree(bundle.nodes, bundle.index.chapters)

  expect(tree).toEqual([
    { kind: 'grammar', questions: 19, roundSize: 10 }, // grammar-001
    { kind: 'grammar', questions: 16, roundSize: 15 }, // grammar-010
    { kind: 'conversation' }, // conversation-fixture-basics, published: counted once
    // "fixture-later" has no published node: the learner cannot reach it, and it gets no conversation.
    { kind: 'vocabulary', words: 14, roundSize: 10 }, // vocabulary-fixture-home
    { kind: 'conversation' }, // of "fixture-words", which has none in the content
    { kind: 'grammar', questions: 15, roundSize: 10 }, // grammar-101
    { kind: 'grammar', questions: 15, roundSize: 10 }, // grammar-102
    { kind: 'grammar', questions: 15, roundSize: 10 }, // grammar-103
    { kind: 'conversation' }, // of "fixture-nouns", which has none in the content
    { kind: 'exam-part' }, // exam-lesen-1: a chapter of exam parts has no conversation
    { kind: 'exam-part' }, // exam-schreiben-1
    { kind: 'exam-part' }, // exam-sprechen-1
    { kind: 'phrases', questions: 15, roundSize: 10 }, // phrases-greeting
    { kind: 'conversation' }, // conversation-fixture-set-phrases, which is coming soon
    { kind: 'exam-part' }, // exam-hoeren-3
  ])
  expect(conversationsToCome(tree, bundle.nodes)).toBe(3)
})
