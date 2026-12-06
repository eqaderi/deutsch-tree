/**
 * The simulation of the review load: how many questions a day review brings
 * to a learner who goes through a tree at a steady pace. It is a tool for
 * choosing the settings of the schedule; the app does not use it.
 * `review-load-cli.ts` runs it on the real content.
 *
 * It holds no rule of review. The simulated learner takes rounds and
 * sessions through the learning engine's own functions, on a progress of
 * the engine's own shape, so the numbers follow whatever the app does:
 * `startRound`, `answerNodeRound`, `applyRoundAnswer` and `applyRound` for a
 * new node, and `thingsInReview`, `drawSession`, `startSession` and
 * `applySessionAnswer` for what is due. What a node needs for that is a pool
 * of questions that say nothing: the right number of words, or of questions.
 *
 * What the simulated learner does, each day:
 *
 * 1. Answers what is due, in sessions as the app draws them: all of it, or
 *    `sessionsPerDay` sessions. Every answer is a miss with the same chance,
 *    `missShare`. A miss that a session asks once more is answered right,
 *    which changes nothing, as in the app.
 * 2. Then does the next `nodesPerDay` nodes of the tree, in its order: the
 *    round of each, with every question missed at the first try with the
 *    same chance, and answered right when it comes back. An exam part is one
 *    of the day's nodes and puts nothing into review.
 *
 * What the engine does with that, and the simulation therefore counts: a
 * missed word is due the next day and the other words of its node in 3
 * days; a grammar or phrases node has its node check; a question missed in
 * a round or inside a node check is a missed question of its own, due the
 * next day, until it was answered right on two different later days, and a
 * miss starts that count again.
 *
 * What it leaves out: the made questions (a check asks three written
 * questions, and a word is never asked by ear), near misses and second
 * tries, rounds that are left before their end, and done nodes from before
 * review existed.
 */
import type { CompiledNode, Question } from '../content-model/index.ts'
import { hasPool, isVocabulary } from '../content-model/scoring.ts'
import {
  answerNodeRound,
  answerRound,
  applyRound,
  applyRoundAnswer,
  applySessionAnswer,
  drawSession,
  emptyProgress,
  type Progress,
  questionsDue,
  type Random,
  REVIEW_SETTINGS,
  type ReviewKind,
  type ReviewSettings,
  type Round,
  rightAnswer,
  roundEnded,
  roundQuestion,
  type SessionSource,
  startRound,
  startSession,
  thingsInReview,
} from './index.ts'

/**
 * A node of the tree, as far as the simulation needs it. `roundSize` is how
 * many questions its round asks; a vocabulary node has `words`, and a
 * grammar or phrases node the `questions` of its pool. An exam part is never
 * in review. A conversation is not simulated yet: until its check is built
 * (spec #248), the learner does it and nothing of it comes back.
 */
export type SimulatedNode =
  | { kind: 'vocabulary'; words: number; roundSize: number }
  | { kind: 'grammar' | 'phrases'; questions: number; roundSize: number }
  | { kind: 'exam-part' }
  | { kind: 'conversation' }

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

const KINDS: readonly ReviewKind[] = ['word', 'node-check', 'missed-question']

/** The seed of the dice that the engine draws with in a simulation: which questions, in which order. */
const SEED_OF_THE_DRAWS = 233

/**
 * The review load of `learner` on `tree`, with the schedule of `settings`.
 *
 * `random` decides the misses and nothing else: one number for each answer
 * that can be missed, in the order the answers are given (on each day the
 * sessions, then the rounds of the new nodes). What the engine draws has
 * dice of its own, the same in every simulation. So the same randomness
 * gives the same numbers, and a test can say which answer is missed.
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
  const dice = repeatableRandom(SEED_OF_THE_DRAWS)
  /** The answer of the learner to the question a round asks now, and whether it could be missed and was. */
  const answerTo = (round: Round) => {
    const now = roundQuestion(round)
    if (!now) throw new Error('A round that has not ended asks a question.')
    // Only the first time: what comes back is answered right. No answer is a wrong answer, and no near miss.
    const missed = !now.again && misses()
    return { first: !now.again, missed, answer: missed ? undefined : rightAnswer(now.question) }
  }

  let progress: Progress = emptyProgress()
  const sources: Record<string, SessionSource> = {}
  const dueEachDay: number[] = []
  const answeredEachDay: number[] = []
  const dueOfKind: Record<ReviewKind, number> = { word: 0, 'node-check': 0, 'missed-question': 0 }
  let nodesDone = 0
  let missed = 0
  let leftOverAtTheEnd = 0

  for (let day = 1; day <= learner.days; day += 1) {
    const inReview = thingsInReview(progress)
    dueEachDay.push(questionsDue(inReview, day, settings))
    for (const kind of KINDS) {
      dueOfKind[kind] += questionsDue(
        inReview.filter((thing) => thing.kind === kind),
        day,
        settings,
      )
    }

    let answeredToday = 0
    for (let sessions = 0; sessions < (learner.sessionsPerDay ?? Number.POSITIVE_INFINITY); sessions += 1) {
      let session = startSession(drawSession(thingsInReview(progress), day, dice, settings), sources, dice, settings)
      if (session.asked.length === 0) break
      while (!roundEnded(session.round)) {
        const given = answerTo(session.round)
        answeredToday += given.first ? 1 : 0
        missed += given.missed ? 1 : 0
        session = { ...session, round: answerRound(session.round, given.answer) }
        progress = applySessionAnswer(progress, session, day, settings)
      }
    }
    answeredEachDay.push(answeredToday)
    leftOverAtTheEnd = questionsDue(thingsInReview(progress), day, settings)

    for (const node of tree.slice(nodesDone, nodesDone + learner.nodesPerDay)) {
      nodesDone += 1
      if (node.kind === 'exam-part' || node.kind === 'conversation') continue
      const id = `node-${nodesDone}`
      const pool = poolOf(node)
      sources[id] = { pool, recogniseOnly: false }
      let round = startRound(pool, node.roundSize, dice)
      while (!roundEnded(round)) {
        round = answerNodeRound(round, answerTo(round).answer)
        progress = applyRoundAnswer(progress, id, round, day, pool, settings)
      }
      progress = applyRound(progress, id, round, day, pool, settings)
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
    leftOverAtTheEnd,
  }
}

/** What every question of a simulated pool says by way of a reason: nothing. No page shows it. */
const NO_REASON = { en: [], fa: [], de: [] }

/**
 * The pool of a simulated node, for the engine to draw and check: for a
 * vocabulary node the two questions of each word (from German and into
 * German), for a grammar or phrases node as many questions as its pool has.
 * They say nothing: the engine only needs to tell a word from a question,
 * and a right answer from none.
 */
function poolOf(node: Exclude<SimulatedNode, { kind: 'exam-part' | 'conversation' }>): Question[] {
  if (node.kind !== 'vocabulary') {
    return Array.from(
      { length: node.questions },
      (_, index): Question => ({
        id: `q${index + 1}`,
        type: 'true-false',
        prompt: '',
        answer: true,
        explanation: NO_REASON,
      }),
    )
  }
  return Array.from({ length: node.words }, (_, index): Question[] => {
    const word = `w${index + 1}`
    const meaning = { en: word, fa: word, de: word }
    return [
      {
        id: `${word}-meaning`,
        type: 'meaning-of-word',
        word,
        prompt: word,
        options: [{ word, meaning }],
        answer: word,
        explanation: NO_REASON,
      },
      {
        id: `${word}-word`,
        type: 'word-for-meaning',
        word,
        prompt: meaning,
        answers: [word],
        explanation: NO_REASON,
        class: 'noun',
        siblings: [],
        lookalikes: [],
      },
    ]
  }).flat()
}

const sum = (numbers: readonly number[]) => numbers.reduce((total, number) => total + number, 0)
const average = (numbers: readonly number[]) => (numbers.length === 0 ? 0 : sum(numbers) / numbers.length)

/**
 * The tree as the simulation needs it, from the compiled nodes in curriculum
 * order: the kind of each published node, how many words a vocabulary node
 * has or how many questions the pool of another, and how many questions a
 * round asks. A node that is still to be
 * written is left out: the learner cannot do it.
 */
export function simulatedTree(nodes: readonly Pick<CompiledNode, 'kind' | 'content'>[]): SimulatedNode[] {
  return nodes.flatMap(({ kind, content }): SimulatedNode[] => {
    if (!content) return []
    if (isVocabulary(content)) {
      return [{ kind: 'vocabulary', words: content.words.length, roundSize: content.attemptSize }]
    }
    if (hasPool(content) && (kind === 'grammar' || kind === 'phrases')) {
      return [{ kind, questions: content.questions.length, roundSize: content.attemptSize }]
    }
    return [{ kind: kind === 'conversation' ? 'conversation' : 'exam-part' }]
  })
}

/**
 * Randomness that can be repeated: the same seed gives the same numbers. The
 * command, the bound's test and the tests of the learning engine use it
 * (`tests/learning-engine/random.ts`).
 */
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
