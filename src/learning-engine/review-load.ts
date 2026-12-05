/**
 * The simulation of the review load: how many questions a day the review
 * schedule (`review.ts`) brings to a learner who goes through a tree at a
 * steady pace. It is a tool for choosing the settings of the schedule; the
 * app does not use it. `review-load-cli.ts` runs it on the real content.
 *
 * What the simulated learner does, each day:
 *
 * 1. Answers what is due, in sessions as `drawSession` draws them: all of it,
 *    or `sessionsPerDay` sessions. Every answer is a miss with the same
 *    chance, `missShare`. A node check is missed when one of its questions is.
 * 2. Then does the next `nodesPerDay` nodes of the tree, in its order. The
 *    round of a vocabulary node asks `roundSize` of its words; the missed ones
 *    are due the next day and all others in 3 days. A grammar or phrases node
 *    puts its node check into review, and every question its round missed. An
 *    exam part is one of the day's nodes and puts nothing into review.
 *
 * A missed question leaves review once it was answered right on two days. A
 * question missed inside a node check is not counted a second time as a
 * missed question: the check itself comes back the next day.
 */
import type { CompiledNode } from '../content-model/index.ts'
import { hasPool, isVocabulary } from '../content-model/scoring.ts'
import type { Random } from './index.ts'
import {
  drawSession,
  type InReview,
  missedQuestionEnteringReview,
  nodeCheckEnteringReview,
  questionsDue,
  questionsOf,
  REVIEW_SETTINGS,
  type ReviewKind,
  type ReviewSettings,
  reviewed,
  wordsEnteringReview,
} from './review.ts'

/** A node of the tree, as far as the simulation needs it. `roundSize` is how many questions its round asks. */
export type SimulatedNode =
  | { kind: 'vocabulary'; words: number; roundSize: number }
  | { kind: 'grammar' | 'phrases'; roundSize: number }
  | { kind: 'exam-part' }

/** The simulated learner. */
export interface Learner {
  /** How many days the learner learns. */
  days: number
  /** How many new nodes the learner does each day. */
  nodesPerDay: number
  /** The share of answers that are missed, from 0 to 1, in rounds and in review alike. */
  missShare: number
  /** How many sessions of review the learner does a day at most. Absent: until nothing is due. */
  sessionsPerDay?: number
}

/** The learner of spec #233: two nodes a day for 180 days, with 15% of all answers missed. */
export const SIX_MONTH_LEARNER: Learner = { days: 180, nodesPerDay: 2, missShare: 0.15 }

/**
 * The bound that the schedule is held to: the questions due per day of the
 * six-month learner, on the real tree, are fewer than this on average.
 */
export const REVIEW_LOAD_BOUND = 100

/** The days of one month of the report. */
const MONTH = 30

/** What the simulation reports. Days are counted from 1; `dueEachDay[0]` is day 1. */
export interface ReviewLoad {
  /** The questions due on each day, before the learner answers. What was left over the day before is in it. */
  dueEachDay: number[]
  /** The questions the learner answered in review on each day. */
  answeredEachDay: number[]
  /** The average of `dueEachDay`. */
  average: number
  /** How much of that average each kind of thing brings. The three add up to `average`. */
  averageOf: Record<ReviewKind, number>
  /** The day with the most questions due; the first of them when several have as many. */
  highest: { day: number; questions: number }
  /** The average of `dueEachDay` over each month of 30 days, in order. A shorter last month is averaged over its own days. */
  monthly: number[]
  /** How many nodes of the tree the learner did. */
  nodesDone: number
  /** How many questions the learner answered in review, and how many of them were missed. */
  answered: number
  missed: number
  /** The questions that were due on the last day and were not answered. */
  leftOverAtTheEnd: number
}

/** Something in review in the simulation. A missed question also counts the days it was answered right. */
type Simulated = InReview & { rightDays: number }

const KINDS: readonly ReviewKind[] = ['word', 'node-check', 'missed-question']

/** A missed question leaves review once it was answered right on this many days (spec #233). */
const RIGHT_DAYS_TO_LEAVE = 2

/**
 * The review load of `learner` on `tree`, with the schedule of `settings`.
 * The same randomness gives the same numbers.
 */
export function simulateReviewLoad(
  tree: readonly SimulatedNode[],
  learner: Learner,
  random: Random,
  settings: ReviewSettings = REVIEW_SETTINGS,
): ReviewLoad {
  if ([...settings.gaps, settings.gapAfterLastStep].some((gap) => gap < 1)) {
    throw new Error('Every gap of the review schedule must be one day or more.')
  }
  const misses = () => random() < learner.missShare
  const item = (kind: InReview['kind'], review: InReview['review']): Simulated => ({ kind, review, rightDays: 0 })

  let inReview: Simulated[] = []
  const dueEachDay: number[] = []
  const answeredEachDay: number[] = []
  const dueOfKind: Record<ReviewKind, number> = { word: 0, 'node-check': 0, 'missed-question': 0 }
  let nodesDone = 0
  let missed = 0

  for (let day = 1; day <= learner.days; day += 1) {
    dueEachDay.push(questionsDue(inReview, day, settings))
    for (const kind of KINDS) {
      dueOfKind[kind] += questionsDue(
        inReview.filter((thing) => thing.kind === kind),
        day,
        settings,
      )
    }

    let answeredToday = 0
    for (let session = 0; session < (learner.sessionsPerDay ?? Number.POSITIVE_INFINITY); session += 1) {
      const asked = drawSession(inReview, day, random, settings)
      if (asked.length === 0) break
      for (const thing of asked) {
        const questions = questionsOf(thing, settings)
        const missedQuestions = Array.from({ length: questions }, misses).filter(Boolean).length
        answeredToday += questions
        missed += missedQuestions
        thing.review = reviewed(thing.review, missedQuestions > 0 ? 'miss' : 'right', day, settings)
        if (thing.kind === 'missed-question' && missedQuestions === 0) thing.rightDays += 1
      }
      inReview = inReview.filter((thing) => thing.rightDays < RIGHT_DAYS_TO_LEAVE)
    }
    answeredEachDay.push(answeredToday)

    for (const node of tree.slice(nodesDone, nodesDone + learner.nodesPerDay)) {
      nodesDone += 1
      if (node.kind === 'exam-part') continue
      const missedInRound = Array.from({ length: node.roundSize }, misses)
      if (node.kind === 'vocabulary') {
        const words = Array.from({ length: node.words }, (_, index) => String(index))
        const missedWords = words.filter((_, index) => missedInRound[index])
        const reviews = wordsEnteringReview(words, missedWords, day, settings)
        inReview.push(...Object.values(reviews).map((review) => item('word', review)))
      } else {
        inReview.push(item('node-check', nodeCheckEnteringReview(day, settings)))
        const missedQuestions = missedInRound.filter(Boolean)
        inReview.push(
          ...missedQuestions.map(() => item('missed-question', missedQuestionEnteringReview(day, settings))),
        )
      }
    }
  }

  const answered = sum(answeredEachDay)
  const highestQuestions = Math.max(0, ...dueEachDay)
  const months = Array.from({ length: Math.ceil(dueEachDay.length / MONTH) }, (_, month) =>
    dueEachDay.slice(month * MONTH, (month + 1) * MONTH),
  )
  return {
    dueEachDay,
    answeredEachDay,
    average: average(dueEachDay),
    averageOf: {
      word: dueOfKind.word / learner.days,
      'node-check': dueOfKind['node-check'] / learner.days,
      'missed-question': dueOfKind['missed-question'] / learner.days,
    },
    highest: { day: dueEachDay.indexOf(highestQuestions) + 1, questions: highestQuestions },
    monthly: months.map(average),
    nodesDone,
    answered,
    missed,
    leftOverAtTheEnd: (dueEachDay.at(-1) ?? 0) - (answeredEachDay.at(-1) ?? 0),
  }
}

const sum = (numbers: readonly number[]) => numbers.reduce((total, number) => total + number, 0)
const average = (numbers: readonly number[]) => (numbers.length === 0 ? 0 : sum(numbers) / numbers.length)

/**
 * The tree as the simulation needs it, from the compiled nodes in curriculum
 * order: the kind of each published node, how many words a vocabulary node
 * has, and how many questions a round asks. A node that is still to be
 * written is left out: the learner cannot do it.
 */
export function simulatedTree(nodes: readonly Pick<CompiledNode, 'kind' | 'content'>[]): SimulatedNode[] {
  return nodes.flatMap(({ kind, content }): SimulatedNode[] => {
    if (!content) return []
    if (isVocabulary(content)) {
      return [{ kind: 'vocabulary', words: content.words.length, roundSize: content.attemptSize }]
    }
    if (hasPool(content) && (kind === 'grammar' || kind === 'phrases')) {
      return [{ kind, roundSize: content.attemptSize }]
    }
    return [{ kind: 'exam-part' }]
  })
}

/** Randomness that can be repeated: the same seed gives the same numbers. The command and the bound's test use it. */
export function repeatableRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A number of questions as the report prints it: one place after the point. */
const shown = (questions: number) => questions.toFixed(1)

/** The report of one simulation, as the command prints it. */
export function formatReviewLoad(
  load: ReviewLoad,
  learner: Learner,
  settings: ReviewSettings = REVIEW_SETTINGS,
): string {
  const sessions =
    learner.sessionsPerDay === undefined ? 'everything that is due' : `${learner.sessionsPerDay} a day at most`
  const lines = [
    `Review load: ${learner.nodesPerDay} nodes a day for ${learner.days} days, ${Math.round(learner.missShare * 100)}% of answers missed`,
    `  Gaps in days: ${settings.gaps.join(', ')}, then every ${settings.gapAfterLastStep}; first review of what was not missed after ${settings.gaps[settings.firstStepWhenNotMissed] ?? settings.gapAfterLastStep}`,
    `  Questions per node check: ${settings.questionsPerCheck}; session size: ${settings.sessionSize}; sessions: ${sessions}`,
    `  Nodes done: ${load.nodesDone}`,
    '',
    `  Questions due per day, average: ${shown(load.average)} (bound: under ${REVIEW_LOAD_BOUND})`,
    `  Highest day: ${load.highest.questions} questions, on day ${load.highest.day}`,
    ...load.monthly.map((questions, month) => `  Month ${month + 1}: ${shown(questions)} a day`),
    `  Of the average: words ${shown(load.averageOf.word)}, node checks ${shown(load.averageOf['node-check'])}, missed questions ${shown(load.averageOf['missed-question'])}`,
    '',
    `  Answered in review: ${load.answered} questions, ${load.missed} of them missed (${shown((100 * load.missed) / Math.max(1, load.answered))}%)`,
    `  Due and not answered on the last day: ${load.leftOverAtTheEnd}`,
  ]
  return lines.join('\n')
}
