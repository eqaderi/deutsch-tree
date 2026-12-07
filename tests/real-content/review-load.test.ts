/**
 * The review load on the real tree: the simulation of spec #233, held under
 * its bound. A learner does two nodes a day for 180 days, in curriculum
 * order, and misses 15% of all answers (`SIX_MONTH_LEARNER`). The questions
 * due per day must stay under `REVIEW_LOAD_BOUND` on average.
 *
 * The bound is held on two trees. The tree with the conversations in is the
 * tree as spec #248 plans it: every chapter of grammar, vocabulary and
 * phrases ends with a conversation, 70 in all, and one that is not published
 * yet is counted as if it were (`simulatedTree` with the chapters). A
 * conversation is one of the learner's two nodes of a day, and comes back
 * as a node check. The tree as it is published is what a learner finds
 * today. Once every conversation is published, the two are the same tree.
 *
 * The bound is held for the learner of spec #233 and for no other. A learner
 * who does every conversation beside the two nodes of the day is at the
 * bound and not under it (99 to 102 questions a day, by the dice): the
 * simulation prints that learner too, and no test holds it.
 *
 * `pnpm simulate:review-load` prints the same numbers, with the conversations
 * in (`--written-only` leaves out those still to be written), and takes
 * other settings to try (`--gaps 1,3,7,21,60`).
 *
 * The numbers move a little when words or nodes are added, and with every
 * change to what the learning engine does in a round or a session: the
 * simulation drives the engine itself. They are no test of code: that is
 * tests/learning-engine/review-load.test.ts.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, expect, test } from 'vitest'
import type { ChapterSummary } from '../../src/content-model/index.ts'
import { compileContent, formatReport } from '../../src/content-pipeline/index.ts'
import { REVIEW_SETTINGS, type ReviewSettings } from '../../src/learning-engine/index.ts'
import {
  REVIEW_LOAD_BOUND,
  repeatableRandom,
  SIX_MONTH_LEARNER,
  type SimulatedNode,
  simulatedTree,
  simulateReviewLoad,
} from '../../src/learning-engine/review-load.ts'

const realContent = path.join(fileURLToPath(new URL('../..', import.meta.url)), 'content')

/**
 * The settings as spec #233 was written, with a gap of 3 days after the
 * first: what was not missed was first asked after 3 days. They were in force
 * until 2026-12-07. One test below keeps them, to say why they went.
 */
const WITH_THE_GAP_OF_3_DAYS: ReviewSettings = { ...REVIEW_SETTINGS, gaps: [1, 3, 7, 21, 60] }

/** The tree as it is published, and the tree with every conversation in, written or still to come. */
let published: SimulatedNode[]
let withConversations: SimulatedNode[]
let chapters: ChapterSummary[]

const loadOn = (tree: readonly SimulatedNode[], settings: ReviewSettings, seed = 1) =>
  simulateReviewLoad(tree, SIX_MONTH_LEARNER, repeatableRandom(seed), settings)

const conversationsOf = (tree: readonly SimulatedNode[]) => tree.filter((node) => node.kind === 'conversation').length

beforeAll(async () => {
  const { report, bundle } = await compileContent(realContent)
  if (!bundle) throw new Error(formatReport(report))
  chapters = bundle.index.chapters
  published = simulatedTree(bundle.nodes)
  withConversations = simulatedTree(bundle.nodes, chapters)
})

test('the bound is a hundred questions a day, for a learner of two nodes a day who misses 15% of the answers', () => {
  expect(REVIEW_LOAD_BOUND).toBe(100)
  expect(SIX_MONTH_LEARNER).toEqual({ days: 180, nodesPerDay: 2, missShare: 0.15 })
})

test('the tree with the conversations in has one for every chapter of grammar, vocabulary and phrases: 70', () => {
  // The sizes of spec #248: 21 conversations of A1, 20 of A2 and 29 of B1.
  const withOne = chapters.filter((chapter) => chapter.kind !== 'exam-part')
  const ofLevel = (level: string) => withOne.filter((chapter) => chapter.level === level).length
  expect([ofLevel('A1'), ofLevel('A2'), ofLevel('B1')]).toEqual([21, 20, 29])

  expect(conversationsOf(withConversations)).toBe(70)
  // Nothing else is added, and a conversation that is published is not counted twice.
  expect(withConversations.length - 70).toBe(published.length - conversationsOf(published))
})

test('in 180 days the learner does 360 nodes of the real tree, conversations among them', () => {
  expect(published.length).toBeGreaterThanOrEqual(360)
  expect(loadOn(published, REVIEW_SETTINGS).nodesDone).toBe(360)
  const load = loadOn(withConversations, REVIEW_SETTINGS)
  expect(load.nodesDone).toBe(360)
  // The learner reaches most of the 70, and each comes back as a check of three questions.
  expect(load.conversations.done).toBeGreaterThan(50)
  expect(load.conversations.average).toBeGreaterThan(0)
  expect(load.conversations.average).toBeLessThan(load.averageOf['node-check'])
})

// The gaps in force (1, 7, 21, 60, then every 120) bring, with the dice of seed 1, 81.3 questions a day with the
// conversations in (5.8 of them from the checks of conversations) and 91.3 on the tree as it was published on
// 2026-12-07, with three conversations. With the conversations in, the learner reaches fewer of the other nodes
// in 180 days, 305 in place of 360, which is why that number is the lower one. The second number comes down to
// the first as the conversations are published.
test('the settings in force hold the average of the questions due per day under the bound, whatever the dice', () => {
  expect(REVIEW_SETTINGS.gaps).toEqual([1, 7, 21, 60])
  for (const tree of [withConversations, published]) {
    for (const seed of [1, 2, 3]) {
      expect(loadOn(tree, REVIEW_SETTINGS, seed).average).toBeLessThan(REVIEW_LOAD_BOUND)
    }
  }
})

// Why the gap of 3 days went (the decision of 2026-12-07 on #233): with it, the same learner had 134.3 questions a
// day with the conversations in and 147.9 on the tree as it was published.
test('with the gap of 3 days that spec #233 was written with, the average is over the bound on both trees', () => {
  for (const tree of [withConversations, published]) {
    expect(loadOn(tree, WITH_THE_GAP_OF_3_DAYS).average).toBeGreaterThan(REVIEW_LOAD_BOUND)
  }
})
