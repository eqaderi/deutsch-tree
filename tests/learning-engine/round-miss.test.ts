/**
 * Every miss is saved: a question missed at the first try in a round of a
 * node is saved when it is missed, so a round that never ends loses nothing.
 * What the end of a round does stays as it is. The day and the randomness
 * are passed in.
 */
import { expect, test } from 'vitest'
import type { HeardExample, Question } from '../../src/content-model/index.ts'
import {
  answerNodeRound,
  answerRound,
  applyRound,
  applyRoundAnswer,
  applySessionAnswer,
  checkpointRound,
  drawSession,
  emptyProgress,
  hearAndChooseQuestions,
  isDone,
  needsAnotherLook,
  olderNodesEntering,
  type Progress,
  REVIEW_SETTINGS,
  type Round,
  reviewable,
  rightAnswer,
  roundEnded,
  roundQuestion,
  startRound,
  startSession,
  thingsInReview,
  vocabularyPool,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { curriculum, doneWith } from './curriculum.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'
import { HOME } from './words.ts'

const DAY = 1000
const { gaps, firstStepWhenNotMissed } = REVIEW_SETTINGS
const SOON = gaps[0] ?? 0
const LATER = gaps[firstStepWhenNotMissed] ?? 0

const GRAMMAR = questions(10)
const WORDS = vocabularyPool(HOME)
const NODES = curriculum('A1 grammar grammar-001', 'A1 vocabulary vocabulary-home')

/** What a question is about, as a test names it: its word, or its id. */
const about = (question: Question) => ('word' in question ? question.word : question.id)

/** The question of the pool that asks for a word in German. */
const intoGerman = (word: string) =>
  WORDS.find((question) => question.type === 'word-for-meaning' && question.word === word) as Question

/** What stands where after a number of answers in a round of a node: the round, and the progress with every answer saved as it was given. */
interface Played {
  round: Round
  progress: Progress
}

/**
 * Answers the questions of a round as the app does, one after the other,
 * each miss saved as it is made, until the round ends or `answers` of them
 * are in. `missed` names what is answered wrong the first time it is asked.
 */
function play(
  nodeId: string,
  pool: Question[],
  from: Played,
  { missed = [], answers = Number.POSITIVE_INFINITY, day = DAY }: { missed?: string[]; answers?: number; day?: number },
): Played {
  const left = new Set(missed)
  let { round, progress } = from
  for (let given = 0; given < answers && !roundEnded(round); given += 1) {
    const question = roundQuestion(round)?.question as Question
    round = answerNodeRound(round, left.delete(about(question)) ? 'falsch' : rightAnswer(question))
    progress = applyRoundAnswer(progress, nodeId, round, day, pool)
  }
  return { round, progress }
}

/** The same round as a caller holds it that saved nothing while it ran: the end is then all that saves. */
const savedAtItsEndOnly = (round: Round): Round => ({
  ...round,
  answered: round.answered.map(({ saved: _saved, ...given }) => given),
})

/**
 * The progress after the session of `day` was played to its end: `wrong`
 * names what is answered wrong the first time it is asked.
 */
function sessionOn(progress: Progress, day: number, wrong: string[] = []): Progress {
  const sources = {
    'grammar-001': { pool: GRAMMAR, recogniseOnly: false },
    'vocabulary-home': { pool: WORDS, recogniseOnly: false },
  }
  const left = new Set(wrong)
  let now = progress
  let session = startSession(drawSession(reviewable(NODES, progress), day, seededRandom(day)), sources, seededRandom(1))
  while (!roundEnded(session.round)) {
    const question = roundQuestion(session.round)?.question as Question
    const answer = left.delete(about(question)) ? 'falsch' : rightAnswer(question)
    session = { ...session, round: answerRound(session.round, answer) }
    now = applySessionAnswer(now, session, day)
  }
  return now
}

const weak = (progress: Progress) => weakPoints(progress).map((point) => `${point.nodeId}: ${point.key}`)

test('a question missed at the first try in a round is saved at once, due the next day, and the node is not done', () => {
  const start = { round: startRound(GRAMMAR, 10, seededRandom(1)), progress: emptyProgress() }
  const first = roundQuestion(start.round)?.question as Question

  const { progress } = play('grammar-001', GRAMMAR, start, { missed: [first.id], answers: 1 })

  expect(weakPoints(progress)).toMatchObject([
    { nodeId: 'grammar-001', kind: 'missed-question', key: first.id, review: { step: 0, due: DAY + SOON } },
  ])
  expect(isDone(progress, 'grammar-001')).toBe(false)
  expect(progress.nodes).toEqual({})
})

test('a right answer saves nothing, and neither does a miss when the question comes back', () => {
  const start = { round: startRound(GRAMMAR, 4, seededRandom(1)), progress: emptyProgress() }
  const [first, second] = start.round.questions as [Question, Question]

  const afterMiss = play('grammar-001', GRAMMAR, start, { missed: [first.id], answers: 1 })
  const afterRight = play('grammar-001', GRAMMAR, afterMiss, { answers: 3 })
  expect(afterRight.progress).toBe(afterMiss.progress)
  // The missed question is asked again, on a later day, and missed again: it was saved when it was first missed.
  expect(roundQuestion(afterRight.round)?.question.id).toBe(first.id)
  const again = answerNodeRound(afterRight.round, 'falsch')
  expect(applyRoundAnswer(afterRight.progress, 'grammar-001', again, DAY + 5, GRAMMAR)).toBe(afterRight.progress)
  expect(weak(afterRight.progress)).toEqual([`grammar-001: ${first.id}`])
  expect(second.id).not.toBe(first.id)
})

test('a word right only at the second try is saved as a miss once the second try is in', () => {
  const tisch = intoGerman('Tisch')
  const round: Round = { of: 'node', questions: [tisch, intoGerman('Lampe')], queue: [0, 1], answered: [] }

  const nearMiss = answerNodeRound(round, 'Tisch')
  const waiting = applyRoundAnswer(emptyProgress(), 'vocabulary-home', nearMiss, DAY, WORDS)
  const secondTry = answerNodeRound(nearMiss, 'der Tisch')
  const decided = applyRoundAnswer(waiting, 'vocabulary-home', secondTry, DAY, WORDS)

  expect(waiting).toEqual(emptyProgress())
  expect(weakPoints(decided)).toMatchObject([{ kind: 'word', key: 'Tisch', review: { step: 0, due: DAY + SOON } }])
})

test('a round that ends leaves what its end alone leaves: saving the misses as they are made changes nothing in it', () => {
  for (const [nodeId, pool, missed] of [
    ['grammar-001', GRAMMAR, ['q2', 'q7']],
    ['vocabulary-home', WORDS, ['Tisch', 'wohnen', 'groß']],
  ] as const) {
    const start = { round: startRound([...pool], 8, seededRandom(3)), progress: emptyProgress() }

    const { round, progress } = play(nodeId, [...pool], start, { missed: [...missed] })
    const ended = applyRound(progress, nodeId, round, DAY, pool)

    expect(roundEnded(round)).toBe(true)
    expect(ended).toEqual(applyRound(emptyProgress(), nodeId, savedAtItsEndOnly(round), DAY, pool))
    expect(isDone(ended, nodeId)).toBe(true)
  }
})

test('the end of a round leaves a miss as it stands: the right answer given in review since the miss is kept', () => {
  // Day 1: a question is missed, and the round is left. It is kept on the device.
  const start = { round: startRound(GRAMMAR, 4, seededRandom(1)), progress: emptyProgress() }
  const missed = about(start.round.questions[0] as Question)
  const left = play('grammar-001', GRAMMAR, start, { missed: [missed], answers: 1 })

  // Day 2: today's practice asks the missed question, and the answer is right.
  const reviewed = sessionOn(left.progress, DAY + SOON)
  const afterReview = thingsInReview(reviewed).find((thing) => thing.key === missed)?.review
  expect(afterReview).toEqual({ step: 1, due: DAY + SOON + (gaps[1] ?? 0), last: 'right', lastOn: DAY + SOON })

  // Day 3: the learner finishes the round that was kept.
  const finished = play('grammar-001', GRAMMAR, { round: left.round, progress: reviewed }, { day: DAY + 2 })
  const ended = applyRound(finished.progress, 'grammar-001', finished.round, DAY + 2, GRAMMAR)

  // The question keeps its right day and its due day: the end does not make a miss of day 3 of it.
  expect(isDone(ended, 'grammar-001')).toBe(true)
  expect(thingsInReview(ended).find((thing) => thing.key === missed)?.review).toEqual(afterReview)
  // What the end itself decides is there: the node check, first due some days after the end.
  expect(thingsInReview(ended).find((thing) => thing.kind === 'node-check')?.review).toEqual({
    step: firstStepWhenNotMissed,
    due: DAY + 2 + LATER,
  })
})

test('a question that left the weak points before its round ended is not a miss again at the end', () => {
  const start = { round: startRound(GRAMMAR, 4, seededRandom(1)), progress: emptyProgress() }
  const missed = about(start.round.questions[0] as Question)
  const left = play('grammar-001', GRAMMAR, start, { missed: [missed], answers: 1 })
  // Right on two later days, in review: it is no weak point any more.
  const secondDay = DAY + SOON + (gaps[1] ?? 0)
  const reviewed = sessionOn(sessionOn(left.progress, DAY + SOON), secondDay)
  expect(weakPoints(reviewed)).toEqual([])

  const finished = play('grammar-001', GRAMMAR, { round: left.round, progress: reviewed }, { day: secondDay + 1 })
  const ended = applyRound(finished.progress, 'grammar-001', finished.round, secondDay + 1, GRAMMAR)

  expect(isDone(ended, 'grammar-001')).toBe(true)
  expect(weakPoints(ended)).toEqual([])
})

test('a missed word keeps what review made of it when its round ends later, and the other words enter then', () => {
  const start = { round: startRound(WORDS, 6, seededRandom(2)), progress: emptyProgress() }
  const [missed, missedAgain] = start.round.questions.map((question) => about(question)) as [string, string]
  const left = play('vocabulary-home', WORDS, start, { missed: [missed, missedAgain], answers: 2 })

  // The next day one of the two is right in review and the other is missed again.
  const reviewed = sessionOn(left.progress, DAY + SOON, [missedAgain])
  const finished = play('vocabulary-home', WORDS, { round: left.round, progress: reviewed }, { day: DAY + 2 })
  const ended = applyRound(finished.progress, 'vocabulary-home', finished.round, DAY + 2, WORDS)

  const reviewOf = Object.fromEntries(thingsInReview(ended).map((thing) => [thing.key, thing.review]))
  expect(reviewOf[missed]).toEqual({ step: 1, due: DAY + SOON + (gaps[1] ?? 0), last: 'right', lastOn: DAY + SOON })
  expect(reviewOf[missedAgain]).toEqual({ step: 0, due: DAY + SOON + SOON, last: 'miss', lastOn: DAY + SOON })
  // Every other word enters on the day the round ended, and no mark of a round is left on any word.
  expect(Object.keys(reviewOf)).toHaveLength(HOME.length)
  for (const word of HOME) {
    if (word.word !== missed && word.word !== missedAgain) expect(reviewOf[word.word]?.due).toBe(DAY + 2 + LATER)
    expect(reviewOf[word.word]).not.toHaveProperty('inRound')
  }
  // The round is no review, and it has ended: the miss in review of the day before it does not count either.
  expect(needsAnotherLook(ended, 'vocabulary-home')).toBe(false)
})

test('a round whose misses were not saved as they were made saves them at its end, as of that day', () => {
  const start = startRound(GRAMMAR, 4, seededRandom(1))
  const missed = about(start.questions[0] as Question)
  let round = answerRound(start, 'falsch')
  while (!roundEnded(round)) round = answerRound(round, rightAnswer(roundQuestion(round)?.question as Question))

  const ended = applyRound(emptyProgress(), 'grammar-001', round, DAY + 2, GRAMMAR)

  expect(weakPoints(ended)).toMatchObject([
    { key: missed, review: { step: 0, due: DAY + 2 + SOON, last: 'miss', lastOn: DAY + 2 } },
  ])
})

test('the words of a node enter review when its round ends: until then only the missed ones are there', () => {
  const start = { round: startRound(WORDS, 6, seededRandom(2)), progress: emptyProgress() }
  const missed = about(start.round.questions[0] as Question)

  const halfWay = play('vocabulary-home', WORDS, start, { missed: [missed], answers: 3 })
  expect(thingsInReview(halfWay.progress).map((thing) => thing.key)).toEqual([missed])

  const { round, progress } = play('vocabulary-home', WORDS, halfWay, {})
  const ended = applyRound(progress, 'vocabulary-home', round, DAY, WORDS)
  const dueOf = Object.fromEntries(thingsInReview(ended).map((thing) => [thing.key, thing.review.due]))
  expect(Object.keys(dueOf)).toHaveLength(HOME.length)
  for (const word of HOME) expect(dueOf[word.word]).toBe(DAY + (word.word === missed ? SOON : LATER))
})

test('the words missed by a round that has not ended do not count for "needs another look": a round is no review', () => {
  const done = play(
    'vocabulary-home',
    WORDS,
    { round: startRound(WORDS, 9, seededRandom(1)), progress: emptyProgress() },
    {},
  )
  let progress = applyRound(done.progress, 'vocabulary-home', done.round, DAY, WORDS)

  // A new round on a later day, left when five of its words were missed: each of the first four came back once.
  const all = HOME.map((word) => word.word)
  const left = play(
    'vocabulary-home',
    WORDS,
    { round: startRound(WORDS, 9, seededRandom(2)), progress },
    { missed: all, answers: 9, day: DAY + 10 },
  )
  progress = left.progress
  const missed = weakPoints(progress).map((point) => point.key)

  expect(missed).toHaveLength(5)
  expect(HOME).toHaveLength(9)
  expect(needsAnotherLook(progress, 'vocabulary-home')).toBe(false)

  // Three of them missed again the next day, in review: these count.
  const again = new Set(missed.slice(0, 3))
  const sources = { 'vocabulary-home': { pool: WORDS, recogniseOnly: false } }
  const day = DAY + 10 + SOON
  let session = startSession(drawSession(reviewable(NODES, progress), day, seededRandom(1)), sources, seededRandom(1))
  while (!roundEnded(session.round)) {
    const question = roundQuestion(session.round)?.question as Question
    const answer = again.delete(about(question)) ? 'falsch' : rightAnswer(question)
    session = { ...session, round: answerRound(session.round, answer) }
    progress = applySessionAnswer(progress, session, day)
  }
  expect(needsAnotherLook(progress, 'vocabulary-home')).toBe(true)
})

test('a miss in a new round of a node done before review existed lets the node into review, as the end of the round would', () => {
  const before = doneWith('grammar-001', 'vocabulary-home')
  expect(olderNodesEntering(NODES, before, DAY).map((node) => node.id)).toEqual(['grammar-001', 'vocabulary-home'])
  const start = { round: startRound(WORDS, 6, seededRandom(2)), progress: before }
  const missed = about(start.round.questions[0] as Question)

  const { progress } = play('vocabulary-home', WORDS, start, { missed: [missed], answers: 1 })

  const dueOf = Object.fromEntries(thingsInReview(progress).map((thing) => [thing.key, thing.review.due]))
  expect(Object.keys(dueOf)).toHaveLength(HOME.length)
  expect(dueOf[missed]).toBe(DAY + SOON)
  expect(olderNodesEntering(NODES, progress, DAY).map((node) => node.id)).toEqual(['grammar-001'])
})

test('a missed sentence is not saved, and a checkpoint or practice saves nothing through a round', () => {
  const example = (de: string): HeardExample => ({
    de,
    en: `English of ${de}`,
    fa: `فارسی ${de}`,
    audio: { key: de, voice: 'thorsten', text: de, byVoice: { thorsten: `t ${de}`, kerstin: `k ${de}` } },
  })
  const [sentence] = hearAndChooseQuestions(['Eins.', 'Zwei.', 'Drei.', 'Vier.'].map(example))
  const heard: Round = { of: 'node', questions: [sentence as Question, ...GRAMMAR], queue: [0, 1, 2], answered: [] }
  const checkpoint = checkpointRound({
    questions: GRAMMAR.map((question) => ({ nodeId: 'grammar-001', question })),
    nodeIds: ['grammar-001'],
  })

  for (const round of [heard, checkpoint, { ...checkpoint, of: 'practice' as const }]) {
    const after = applyRoundAnswer(emptyProgress(), 'grammar-001', answerNodeRound(round, 'falsch'), DAY, GRAMMAR)
    expect(after).toEqual(emptyProgress())
  }
})
