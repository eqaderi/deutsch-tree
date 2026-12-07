/**
 * The real content in `content/`, held against the plan of spec #248 and the
 * approved list `docs/approvals/conversations.md`: every chapter of grammar,
 * vocabulary and phrases ends with one conversation, written or still coming
 * soon, and an exam-part chapter has none. The pipeline refuses a second
 * conversation in a chapter; that a chapter has one at all is a fact of the
 * plan, which only this test holds.
 *
 * The three samples were written first. The others are written in batches,
 * so the last test holds no count of the published ones. Once all 70 are
 * written, it becomes: every conversation is published, 21, 20 and 29 by level.
 */
import { fileURLToPath } from 'node:url'
import { beforeAll, expect, test } from 'vitest'
import { type ContentIndex, conversationNodeId, type NodeSummary } from '../../src/content-model/index.ts'
import { compileContent, formatReport } from '../../src/content-pipeline/index.ts'

const realContent = fileURLToPath(new URL('../../content', import.meta.url))

/** The samples of the approved list, rows 1, 22 and 42: the first chapter of each level. */
const SAMPLES = ['a1-verbs-present', 'a2-past', 'b1-tenses'].map(conversationNodeId)

let index: ContentIndex
let conversations: NodeSummary[]

beforeAll(async () => {
  const { report, bundle } = await compileContent(realContent)
  if (!bundle) throw new Error(formatReport(report))
  index = bundle.index
  conversations = index.nodes.filter((node) => node.kind === 'conversation')
})

test('every chapter of grammar, vocabulary and phrases has exactly one conversation, published or coming soon', () => {
  const withOne = index.chapters.filter((chapter) => chapter.kind !== 'exam-part')

  expect(conversations.map((node) => [node.id, node.chapter, node.level])).toEqual(
    withOne.map((chapter) => [conversationNodeId(chapter.id), chapter.id, chapter.level]),
  )
})

test('there are 70 conversations: 21 of A1, 20 of A2 and 29 of B1', () => {
  const ofLevel = (level: string) => conversations.filter((node) => node.level === level).length

  expect(conversations).toHaveLength(70)
  expect([ofLevel('A1'), ofLevel('A2'), ofLevel('B1')]).toEqual([21, 20, 29])
})

test('no exam-part chapter has a conversation', () => {
  const examChapters = index.chapters.filter((chapter) => chapter.kind === 'exam-part').map((chapter) => chapter.id)

  expect(examChapters).toHaveLength(4)
  expect(conversations.filter((node) => examChapters.includes(node.chapter))).toEqual([])
})

test('the three samples are published, and every other conversation is published or still coming soon', () => {
  const published = conversations.filter((node) => node.status === 'published').map((node) => node.id)

  expect(published).toEqual(expect.arrayContaining(SAMPLES))
  expect(conversations.filter((node) => node.status !== 'published' && node.status !== 'coming-soon')).toEqual([])
})
