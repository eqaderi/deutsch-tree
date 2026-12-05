/**
 * The review load on the real tree: the simulation of spec #233, held under
 * its bound. A learner does two nodes a day for 180 days, in curriculum
 * order, and misses 15% of all answers (`SIX_MONTH_LEARNER`). The questions
 * due per day must stay under `REVIEW_LOAD_BOUND` on average.
 *
 * `pnpm simulate:review-load` prints the same numbers, and takes other
 * settings to try (`--gaps 1,7,21,60`).
 *
 * The numbers move a little when words or nodes are added, and with every
 * change to what the learning engine does in a round or a session: the
 * simulation drives the engine itself. They are no test of code: that is
 * tests/learning-engine/review-load.test.ts.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeAll, expect, test } from 'vitest'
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
 * The settings proposed in the comment on #233, because the gaps of the spec
 * do not meet the bound: the same settings without the gap of 3 days. What
 * was not missed is then first asked after 7 days.
 */
const PROPOSED: ReviewSettings = { ...REVIEW_SETTINGS, gaps: [1, 7, 21, 60] }

let tree: SimulatedNode[]

const loadWith = (settings: ReviewSettings, seed = 1) =>
  simulateReviewLoad(tree, SIX_MONTH_LEARNER, repeatableRandom(seed), settings)

beforeAll(async () => {
  const { report, bundle } = await compileContent(realContent)
  if (!bundle) throw new Error(formatReport(report))
  tree = simulatedTree(bundle.nodes)
})

test('the bound is a hundred questions a day, for a learner of two nodes a day who misses 15% of the answers', () => {
  expect(REVIEW_LOAD_BOUND).toBe(100)
  expect(SIX_MONTH_LEARNER).toEqual({ days: 180, nodesPerDay: 2, missShare: 0.15 })
})

test('in 180 days the learner does 360 nodes of the real tree', () => {
  expect(tree.length).toBeGreaterThanOrEqual(360)
  expect(loadWith(REVIEW_SETTINGS).nodesDone).toBe(360)
})

// The gaps of spec #233 (1, 3, 7, 21, 60) bring about 150 questions a day (147.9 with these dice; the proposed
// gaps 91.2). They stay in force until the proposal on #233 is decided; this test then loses its `.fails`, and
// the test of the proposal below goes.
test.fails('the settings in force hold the average of the questions due per day under the bound', () => {
  expect(loadWith(REVIEW_SETTINGS).average).toBeLessThan(REVIEW_LOAD_BOUND)
})

test('the proposed settings, without the gap of 3 days, hold the average under the bound, whatever the dice', () => {
  for (const seed of [1, 2, 3]) {
    expect(loadWith(PROPOSED, seed).average).toBeLessThan(REVIEW_LOAD_BOUND)
  }
})
