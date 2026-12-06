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

// --- A conversation does not decide whether its chapter is finished ---

/** Chapters that end with a conversation, written as "chapter node kind", with "soon" for a node that is coming soon. */
const withConversations = (...lines: string[]) =>
  lines.map((line) => {
    const [chapter = '', id = '', kind = '', soon] = line.split(' ')
    return {
      id,
      chapter,
      kind: kind as 'grammar' | 'conversation',
      status: soon ? ('coming-soon' as const) : ('published' as const),
    }
  })

const TALKS = withConversations(
  'verbs grammar-001 grammar',
  'verbs grammar-002 grammar',
  'verbs conversation-verbs conversation',
  'cases grammar-010 grammar',
  'cases conversation-cases conversation soon',
)

test('a chapter is finished without its conversation, whether that is published, coming soon or done', () => {
  // Published and not done.
  expect(finishedChapters(TALKS, doneWith('grammar-001', 'grammar-002'))).toEqual(['verbs'])
  // Coming soon.
  expect(finishedChapters(TALKS, doneWith('grammar-010'))).toEqual(['cases'])
  // Done.
  expect(finishedChapters(TALKS, doneWith('grammar-001', 'grammar-002', 'conversation-verbs'))).toEqual(['verbs'])
})

test('a done conversation finishes no chapter: the other nodes of the chapter decide', () => {
  expect(finishedChapters(TALKS, doneWith('conversation-verbs'))).toEqual([])
  expect(finishedChapters(TALKS, doneWith('grammar-001', 'conversation-verbs'))).toEqual([])
})

test('a conversation published into a finished chapter leaves the chapter finished', () => {
  const progress = doneWith('grammar-010')
  const published = TALKS.map((node) =>
    node.id === 'conversation-cases' ? { ...node, status: 'published' as const } : node,
  )

  expect(finishedChapters(TALKS, progress)).toEqual(['cases'])
  expect(finishedChapters(published, progress)).toEqual(['cases'])
})

test('a chapter with a node of another kind that is coming soon is still not finished', () => {
  const nodes = withConversations(
    'cases grammar-010 grammar',
    'cases grammar-011 grammar soon',
    'cases conversation-cases conversation',
  )

  expect(finishedChapters(nodes, doneWith('grammar-010', 'conversation-cases'))).toEqual([])
})

test('the test that makes the last other node done finishes the chapter, with its conversation still to do', () => {
  const progress = doneWith('grammar-001', 'grammar-002')

  expect(chapterFinishedWith(TALKS, progress, 'grammar-002', false)).toBe('verbs')
})

test('a conversation that becomes done finishes no chapter: its chapter was finished before, or is still not', () => {
  const after = doneWith('grammar-001', 'grammar-002', 'conversation-verbs')
  expect(chapterFinishedWith(TALKS, after, 'conversation-verbs', false)).toBeUndefined()
  // Done ahead of the chapter's other nodes.
  expect(chapterFinishedWith(TALKS, doneWith('conversation-verbs'), 'conversation-verbs', false)).toBeUndefined()
})
