/**
 * Simulates the review load of a learner on the real tree and prints it.
 *
 *   node src/learning-engine/review-load-cli.ts                     the learner of spec #233, the settings in force
 *   node src/learning-engine/review-load-cli.ts --misses 0.25       another share of misses
 *   node src/learning-engine/review-load-cli.ts --sessions 1        one session of review a day, not all that is due
 *   node src/learning-engine/review-load-cli.ts --gaps 1,4,10,30,90 --after 180 --first 4
 *                                                                   other settings, to try them before changing them
 *
 * Other options: --days, --nodes (per day), --session-size, --check (questions per node check),
 * --seed, --content <folder>. The settings in force are `REVIEW_SETTINGS` in review.ts.
 *
 * Exits with status 1 when the content has errors.
 */
import { parseArgs } from 'node:util'
import { compileContent, formatReport } from '../content-pipeline/index.ts'
import { REVIEW_SETTINGS, type ReviewSettings } from './review.ts'
import {
  formatReviewLoad,
  type Learner,
  repeatableRandom,
  SIX_MONTH_LEARNER,
  simulatedTree,
  simulateReviewLoad,
} from './review-load.ts'

const { values } = parseArgs({
  options: {
    content: { type: 'string', default: process.env.CONTENT_DIR ?? 'content' },
    days: { type: 'string' },
    nodes: { type: 'string' },
    misses: { type: 'string' },
    sessions: { type: 'string' },
    gaps: { type: 'string' },
    after: { type: 'string' },
    first: { type: 'string' },
    check: { type: 'string' },
    'session-size': { type: 'string' },
    seed: { type: 'string', default: '1' },
  },
})

/** The number typed for an option, or `otherwise` when the option was not given. */
function numberOf(option: string | undefined, otherwise: number): number {
  if (option === undefined) return otherwise
  const number = Number(option)
  if (!Number.isFinite(number) || number < 0) throw new Error(`Not a number: ${option}`)
  return number
}

const gaps = values.gaps?.split(',').map((gap) => numberOf(gap, 0)) ?? REVIEW_SETTINGS.gaps
const firstGap = values.first === undefined ? undefined : numberOf(values.first, 0)
const firstStep = firstGap === undefined ? REVIEW_SETTINGS.firstStepWhenNotMissed : gaps.indexOf(firstGap)
if (firstStep < 0 || firstStep >= gaps.length) {
  throw new Error(
    `--first must be one of the gaps (${gaps.join(', ')}): the days until the first review of what was not missed.`,
  )
}

const settings: ReviewSettings = {
  ...REVIEW_SETTINGS,
  gaps,
  gapAfterLastStep: numberOf(values.after, REVIEW_SETTINGS.gapAfterLastStep),
  firstStepWhenNotMissed: firstStep,
  questionsPerCheck: numberOf(values.check, REVIEW_SETTINGS.questionsPerCheck),
  sessionSize: numberOf(values['session-size'], REVIEW_SETTINGS.sessionSize),
}

const learner: Learner = {
  days: numberOf(values.days, SIX_MONTH_LEARNER.days),
  nodesPerDay: numberOf(values.nodes, SIX_MONTH_LEARNER.nodesPerDay),
  missShare: numberOf(values.misses, SIX_MONTH_LEARNER.missShare),
  ...(values.sessions === undefined ? {} : { sessionsPerDay: numberOf(values.sessions, 0) }),
}

const { report, bundle } = await compileContent(values.content)
if (!bundle) {
  console.log(formatReport(report))
  process.exitCode = 1
} else {
  const tree = simulatedTree(bundle.nodes)
  const words = tree.reduce((total, node) => total + (node.kind === 'vocabulary' ? node.words : 0), 0)
  const load = simulateReviewLoad(tree, learner, repeatableRandom(numberOf(values.seed, 1)), settings)
  console.log(`The tree: ${tree.length} published nodes, ${words} words`)
  console.log(formatReviewLoad(load, learner, settings))
}
