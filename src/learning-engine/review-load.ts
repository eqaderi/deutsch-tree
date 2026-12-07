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
 * A conversation is done through `startConversation`, `answerConversation`
 * and `applyConversation`, and needs lines that say nothing, for the
 * questions that its check asks (`conversationQuestions`).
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
 *    of the day's nodes and puts nothing into review. So is a conversation:
 *    the learner answers its items until all are right, and it is done. A
 *    missed item is saved nowhere, so the simulation misses none.
 *
 * What the engine does with that, and the simulation therefore counts: a
 * missed word is due the next day and the other words of its node in 7
 * days; a grammar or phrases node has its node check, and so has a
 * conversation, whose check asks three questions made from its lines; a
 * question missed in a round or inside a node check is a missed question of
 * its own, due the next day, until it was answered right on two different
 * later days, and a miss starts that count again. A missed line of a
 * conversation is no such question: it only puts the check back.
 *
 * What it leaves out: the made questions of the other nodes (the check of a
 * grammar or phrases node asks three written questions, and a word is never
 * asked by ear), near misses and second tries, rounds that are left before
 * their end, and done nodes from before review existed. The learner hears
 * and reads a translation: no check is cut short by a switch.
 */
import type { ChapterSummary, CompiledNode, ConversationStatement, Question } from '../content-model/index.ts'
import { hasPool, isVocabulary } from '../content-model/scoring.ts'
import {
  type Answer,
  answerConversation,
  answerNodeRound,
  answerRound,
  applyConversation,
  applyRound,
  applyRoundAnswer,
  applySessionAnswer,
  conversationQuestions,
  conversationSource,
  drawSession,
  emptyProgress,
  isMarkedByLearner,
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
  startConversation,
  startRound,
  startSession,
  thingsInReview,
} from './index.ts'

/**
 * A node of the tree, as far as the simulation needs it. `roundSize` is how
 * many questions its round asks; a vocabulary node has `words`, and a
 * grammar or phrases node the `questions` of its pool. An exam part is never
 * in review. A conversation needs no number: whatever its size, its check
 * asks three of its lines.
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
  /**
   * The learner does a conversation beside the nodes of the day, on the day
   * the node before it is done: it takes none of the day's places. So the
   * learner gets as far through the grammar, the words and the phrases as on
   * a tree without conversations, and the conversations come on top. Absent:
   * a conversation is one of the day's nodes, like every node of the tree.
   */
  conversationsBeside?: boolean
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
  /**
   * The conversations among them: how many the learner did, and how much of
   * the average their node checks bring. It is part of
   * `averageOf['node-check']`, for a conversation has nothing else in review.
   */
  conversations: { done: number; average: number }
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
    return { first: !now.again, missed, answer: missed ? undefined : theRightAnswerTo(now.question) }
  }

  let progress: Progress = emptyProgress()
  const sources: Record<string, SessionSource> = {}
  const dueEachDay: number[] = []
  const answeredEachDay: number[] = []
  const dueOfKind: Record<ReviewKind, number> = { word: 0, 'node-check': 0, 'missed-question': 0 }
  let nodesDone = 0
  let missed = 0
  let leftOverAtTheEnd = 0
  /** The conversations the learner did, and what was due of them, added up over the days. */
  const conversations = new Set<string>()
  let dueOfConversations = 0

  for (let day = 1; day <= learner.days; day += 1) {
    const inReview = thingsInReview(progress)
    dueEachDay.push(questionsDue(inReview, day, settings))
    dueOfConversations += questionsDue(
      inReview.filter((thing) => conversations.has(thing.nodeId)),
      day,
      settings,
    )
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

    for (const node of nodesOfTheDay(tree.slice(nodesDone), learner)) {
      nodesDone += 1
      if (node.kind === 'exam-part') continue
      const id = `node-${nodesDone}`
      if (node.kind === 'conversation') {
        conversations.add(id)
        sources[id] = conversationSource(LINES_TO_ASK)
        // Every item right at once: a missed item comes back in the conversation and is saved nowhere.
        const run = answerConversation(startConversation([AN_ITEM], dice), AN_ITEM.answer)
        progress = applyConversation(progress, id, run, day, settings)
        continue
      }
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
    conversations: { done: conversations.size, average: dueOfConversations / learner.days },
    answered,
    missed,
    leftOverAtTheEnd,
  }
}

/**
 * The nodes that the learner does on one day, of the nodes still to do, in
 * their order: `nodesPerDay` of them. For a learner who does the
 * conversations beside (`conversationsBeside`), a conversation takes no
 * place, and the day goes on to the conversations that follow its last node.
 */
function nodesOfTheDay(toDo: readonly SimulatedNode[], learner: Learner): SimulatedNode[] {
  let places = learner.nodesPerDay
  const ofTheDay: SimulatedNode[] = []
  for (const node of toDo) {
    const takesAPlace = !(learner.conversationsBeside && node.kind === 'conversation')
    if (takesAPlace && places < 1) break
    if (takesAPlace) places -= 1
    ofTheDay.push(node)
  }
  return ofTheDay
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

/**
 * How many lines a simulated conversation has: the fewest that a
 * conversation may have. Its check asks three of them, whatever the number.
 */
const LINES_OF_A_CONVERSATION = 6

/**
 * The made questions of a simulated conversation, for the engine to draw its
 * check from: the questions that the pipeline makes of lines that say
 * nothing, each short enough to type. Every simulated conversation has the
 * same ones: the engine only needs three different lines and a right answer.
 */
const LINES_TO_ASK = conversationQuestions(
  Array.from({ length: LINES_OF_A_CONVERSATION }, (_, index) => {
    const line = `l${index + 1}`
    return { de: line, en: line, fa: line, audio: { key: line, voice: 'mia' as const, text: line } }
  }),
)

/** The one item of a simulated conversation: answered right, the conversation is done. */
const AN_ITEM: ConversationStatement = {
  id: 'i1',
  type: 'richtig-falsch',
  prompt: NO_REASON,
  answer: true,
  line: 0,
  explanation: NO_REASON,
}

/** The answer that is right at the first try: for a sentence to say in German, the learner's own mark "I had it". */
function theRightAnswerTo(question: Question): Answer {
  return isMarkedByLearner(question) ? 'had-it' : rightAnswer(question)
}

const sum = (numbers: readonly number[]) => numbers.reduce((total, number) => total + number, 0)
const average = (numbers: readonly number[]) => (numbers.length === 0 ? 0 : sum(numbers) / numbers.length)

/**
 * The tree as the simulation needs it, from the compiled nodes in curriculum
 * order: the kind of each published node, how many words a vocabulary node
 * has or how many questions the pool of another, and how many questions a
 * round asks. A node that is still to be
 * written is left out: the learner cannot do it.
 *
 * With `chapters`, the chapters of the content index, the tree is the tree
 * as spec #248 plans it: every chapter of grammar, vocabulary or phrases
 * ends with a conversation. A chapter whose conversation is not published
 * yet (coming soon, or not in the content at all) gets one all the same,
 * after its last published node: the simulation counts it as written. A
 * chapter without a published node gets none, for the learner cannot reach
 * it. `conversationsToCome` says how many were counted so.
 */
export function simulatedTree(
  nodes: readonly Pick<CompiledNode, 'kind' | 'content' | 'chapter'>[],
  chapters?: readonly Pick<ChapterSummary, 'id' | 'kind'>[],
): SimulatedNode[] {
  const written = nodes.filter((node) => node.content)
  const endsWithAConversationToCome = new Set(
    (chapters ?? [])
      .filter((chapter) => chapter.kind !== 'exam-part')
      .filter((chapter) => !written.some((node) => node.chapter === chapter.id && node.kind === 'conversation'))
      .map((chapter) => chapter.id),
  )
  return written.flatMap((node, place): SimulatedNode[] => {
    const lastOfItsChapter = written[place + 1]?.chapter !== node.chapter
    const toCome: SimulatedNode[] =
      lastOfItsChapter && endsWithAConversationToCome.has(node.chapter) ? [{ kind: 'conversation' }] : []
    return [simulatedNode(node), ...toCome]
  })
}

/** How many conversations of `tree` are still to be written: those that `simulatedTree` added to the published nodes. */
export function conversationsToCome(
  tree: readonly SimulatedNode[],
  nodes: readonly Pick<CompiledNode, 'kind' | 'content'>[],
): number {
  const ofKind = (kind: SimulatedNode['kind']) => tree.filter((node) => node.kind === kind).length
  return ofKind('conversation') - nodes.filter((node) => node.content && node.kind === 'conversation').length
}

function simulatedNode({ kind, content }: Pick<CompiledNode, 'kind' | 'content'>): SimulatedNode {
  if (content && isVocabulary(content)) {
    return { kind: 'vocabulary', words: content.words.length, roundSize: content.attemptSize }
  }
  if (content && hasPool(content) && (kind === 'grammar' || kind === 'phrases')) {
    return { kind, questions: content.questions.length, roundSize: content.attemptSize }
  }
  return { kind: kind === 'conversation' ? 'conversation' : 'exam-part' }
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
  // A tree without a conversation is reported as before there were any.
  const { done: conversations, average: ofConversations } = load.conversations
  const amongTheNodes = conversations > 0 ? `, ${conversations} of them conversations` : ''
  const amongTheChecks = conversations > 0 ? ` (${shown(ofConversations)} of that from conversations)` : ''
  const beside = learner.conversationsBeside ? ' and the conversations beside them' : ''
  const lines = [
    `Review load: ${learner.nodesPerDay} nodes a day${beside} for ${learner.days} days, ${Math.round(learner.missShare * 100)}% of answers missed`,
    `  Gaps in days: ${settings.gaps.join(', ')}, then every ${settings.gapAfterLastStep}; first review of what was not missed after ${settings.gaps[settings.firstStepWhenNotMissed] ?? settings.gapAfterLastStep}`,
    `  Questions per node check: ${settings.questionsPerCheck}; session size: ${settings.sessionSize}; sessions: ${sessions}`,
    `  Nodes done: ${load.nodesDone}${amongTheNodes}`,
    '',
    `  Questions due per day, average: ${averageAndBound(load)}`,
    `  Highest day: ${load.highest.questions} questions, on day ${load.highest.day}`,
    ...load.monthly.map((questions, month) => `  Month ${month + 1}: ${shown(questions)} a day`),
    `  Of the average: words ${shown(load.averageOf.word)}, node checks ${shown(load.averageOf['node-check'])}${amongTheChecks}, missed questions ${shown(load.averageOf['missed-question'])}`,
    '',
    `  Answered in review: ${load.answered} questions, ${load.missed} of them missed (${shown((100 * load.missed) / Math.max(1, load.answered))}%)`,
    `  Due and not answered on the last day: ${load.leftOverAtTheEnd}`,
  ]
  return lines.join('\n')
}

/** The average of a simulation as the report prints it, with where it stands to the bound. */
function averageAndBound(load: ReviewLoad): string {
  const under = load.average < REVIEW_LOAD_BOUND ? 'under' : 'not under'
  return `${shown(load.average)}, ${under} the bound of ${REVIEW_LOAD_BOUND}`
}

/**
 * The short report of the same learner with `conversationsBeside`, which the
 * command prints under the report of the learner of spec #233. That learner
 * keeps the old pace through the grammar, the words and the phrases and does
 * every conversation on top, so more is done and more comes back. The bound
 * is not held for it (no test does), and the report says what it found:
 * with the gaps in force it is at the bound, 99 to 102 by the dice.
 */
export function formatConversationsBeside(load: ReviewLoad): string {
  const { done, average } = load.conversations
  const lines = [
    'The same learner with every conversation beside the nodes of the day (--conversations-beside):',
    `  Nodes done: ${load.nodesDone}, ${done} of them conversations`,
    `  Questions due per day, average: ${averageAndBound(load)} (${shown(average)} of it from conversations)`,
    `  Highest day: ${load.highest.questions} questions, on day ${load.highest.day}`,
    '  The bound is held for the learner who does a conversation as one of the nodes of the day, not for this one.',
  ]
  return lines.join('\n')
}
