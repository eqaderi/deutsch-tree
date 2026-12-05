/**
 * Finished chapters: a chapter is finished when every one of its nodes is
 * done. The progress page lists the "you can now" lines of the finished
 * chapters, and a test's result shows the line of the chapter it finished.
 */
import { expect, test } from 'vitest'
import {
  applyAttempt,
  chapterFinishedWith,
  emptyProgress,
  finishedChapters,
  unmarkDone,
} from '../../src/learning-engine/index.ts'

/** A curriculum of three chapters, written as "chapter node" with "soon" for a node that is coming soon. */
const NODES = [
  'verbs grammar-001',
  'verbs grammar-002',
  'words vocabulary-home',
  'cases grammar-010',
  'cases grammar-011 soon',
].map((line) => {
  const [chapter = '', id = '', soon] = line.split(' ')
  return { id, chapter, status: soon ? ('coming-soon' as const) : ('published' as const) }
})

const doneWith = (...ids: string[]) =>
  ids.reduce((progress, id) => applyAttempt(progress, id, { passed: true }), emptyProgress())

test('a learner who has done nothing has finished no chapter', () => {
  expect(finishedChapters(NODES, emptyProgress())).toEqual([])
})

test('a chapter is finished when every one of its nodes is done, and not before', () => {
  expect(finishedChapters(NODES, doneWith('grammar-001'))).toEqual([])
  expect(finishedChapters(NODES, doneWith('grammar-001', 'grammar-002'))).toEqual(['verbs'])
})

test('the finished chapters come in curriculum order, whatever the order they were finished in', () => {
  const progress = doneWith('vocabulary-home', 'grammar-002', 'grammar-001')

  expect(finishedChapters(NODES, progress)).toEqual(['verbs', 'words'])
})

test('a chapter with a node that is still to be written is not finished: there is more of it to learn', () => {
  expect(finishedChapters(NODES, doneWith('grammar-010'))).toEqual([])
})

test('un-marking a node of a finished chapter makes the chapter unfinished again', () => {
  const progress = unmarkDone(doneWith('grammar-001', 'grammar-002'), 'grammar-002')

  expect(finishedChapters(NODES, progress)).toEqual([])
})

test('a done node that the curriculum does not have finishes nothing', () => {
  expect(finishedChapters(NODES, doneWith('grammar-999'))).toEqual([])
})

test('the test that makes the last node of a chapter done finishes the chapter', () => {
  const progress = doneWith('grammar-001', 'grammar-002')

  expect(chapterFinishedWith(NODES, progress, 'grammar-002', false)).toBe('verbs')
})

test('a test of a node that was done before finishes no chapter: the chapter was finished already', () => {
  const progress = doneWith('grammar-001', 'grammar-002')

  expect(chapterFinishedWith(NODES, progress, 'grammar-002', true)).toBeUndefined()
})

test('a test that leaves a node of the chapter to do finishes no chapter, and neither does one that did not make its node done', () => {
  expect(chapterFinishedWith(NODES, doneWith('grammar-001'), 'grammar-001', false)).toBeUndefined()
  // A practice task that was not passed: the node is not done.
  const failed = applyAttempt(doneWith('grammar-001'), 'grammar-002', { passed: false })
  expect(chapterFinishedWith(NODES, failed, 'grammar-002', false)).toBeUndefined()
  expect(chapterFinishedWith(NODES, doneWith('grammar-999'), 'grammar-999', false)).toBeUndefined()
})
