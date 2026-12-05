/**
 * Node checks: a done grammar or phrases node comes back in today's practice
 * as three of its questions. What a check draws, what its answers do to it,
 * and when it leaves review. The day and the randomness are passed in.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyAttempt,
  applyRound,
  applySessionAnswer,
  drawSession,
  emptyProgress,
  enterReview,
  isDone,
  type Progress,
  questionsDue,
  REVIEW_SETTINGS,
  type Round,
  reviewable,
  roundEnded,
  roundQuestion,
  type Session,
  type SessionSource,
  startSession,
  takeOutOfReview,
  thingsInReview,
  unmarkDone,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { curriculum } from './curriculum.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'

const DAY = 1000
const { gaps, firstStepWhenNotMissed, questionsPerCheck } = REVIEW_SETTINGS

/** The days until a missed thing is due, until a check is first due, and from a first passed check to the next. */
const SOON = gaps[0] ?? 0
const LATER = gaps[firstStepWhenNotMissed] ?? 0
const AFTER_ONE_PASS = gaps[firstStepWhenNotMissed + 1] ?? 0

/** A grammar node and a phrases node of ten questions each (q1 to q10, right answer "right"), and an exam part. */
const POOLS: Record<string, Question[]> = {
  'grammar-001': questions(10),
  'phrases-greeting': questions(10),
}
const NODES = curriculum('A1 grammar grammar-001', 'A1 phrases phrases-greeting', 'B1 exam-part exam-lesen-1')
const SOURCES: Record<string, SessionSource> = Object.fromEntries(
  Object.entries(POOLS).map(([id, pool]) => [id, { pool, recogniseOnly: false }]),
)

const numbered = (count: number, from = 1) => Array.from({ length: count }, (_, index) => `q${from + index}`)

/**
 * Progress after the round of a node ended on `day`: it asked the questions
 * `asked` of the node's pool, and `missed` names those answered wrong the
 * first time.
 */
function doneOn(
  day: number,
  nodeId: string,
  { asked = numbered(3), missed = [] as string[] } = {},
  progress = emptyProgress(),
): Progress {
  const pool = POOLS[nodeId] ?? []
  const drawn = asked.map((id) => pool.find((question) => question.id === id) as Question)
  const left = new Set(missed)
  let round: Round = { of: 'node', questions: drawn, queue: drawn.map((_, place) => place), answered: [] }
  while (!roundEnded(round)) {
    const id = roundQuestion(round)?.question.id ?? ''
    round = answerRound(round, left.delete(id) ? 'wrong' : 'right')
  }
  return applyRound(progress, nodeId, round, day, pool)
}

/** The session of `day`, as the app starts it. */
function sessionOn(progress: Progress, day: number, seed = 1): Session {
  const things = drawSession(reviewable(NODES, progress), day, seededRandom(seed))
  return startSession(things, SOURCES, seededRandom(seed + 1))
}

/** What the session asks, in its order, as "kind of thing: question". */
const asks = (session: Session) =>
  session.round.questions.map((question, place) => `${session.asked[place]?.kind}: ${question.id}`)

/** The ids of the questions that the checks of the session ask, in the order of the session. */
const checked = (session: Session) =>
  session.round.questions.filter((_, place) => session.asked[place]?.kind === 'node-check').map(({ id }) => id)

/**
 * Plays the session of `day` to its end. `wrong` names the questions
 * answered wrong the first time they are asked; every other answer is
 * right. Gives the progress after it, and the session.
 */
function played(progress: Progress, day: number, wrong: string[] = [], seed = 1) {
  let session = sessionOn(progress, day, seed)
  let now = progress
  const left = new Set(wrong)
  while (!roundEnded(session.round)) {
    const id = roundQuestion(session.round)?.question.id ?? ''
    session = { ...session, round: answerRound(session.round, left.delete(id) ? 'wrong' : 'right') }
    now = applySessionAnswer(now, session, day)
  }
  return { progress: now, session }
}

/** The node check of a node, as it stands in review. */
const checkOf = (progress: Progress, nodeId: string) =>
  thingsInReview(progress).find((thing) => thing.nodeId === nodeId && thing.kind === 'node-check')

test('a done grammar or phrases node is in review as a node check, due after the first gap of a thing that was not missed', () => {
  let progress = doneOn(DAY, 'grammar-001')
  progress = doneOn(DAY, 'phrases-greeting', {}, progress)

  expect(thingsInReview(progress)).toMatchObject([
    { nodeId: 'grammar-001', kind: 'node-check' },
    { nodeId: 'phrases-greeting', kind: 'node-check' },
  ])
  expect(questionsDue(reviewable(NODES, progress), DAY + LATER - 1)).toBe(0)
  // A check counts as its three questions.
  expect(questionsPerCheck).toBe(3)
  expect(questionsDue(reviewable(NODES, progress), DAY + LATER)).toBe(2 * questionsPerCheck)
})

test('on the due day today’s practice asks three different questions of the node', () => {
  const progress = doneOn(DAY, 'grammar-001')

  expect(sessionOn(progress, DAY + LATER - 1).asked).toEqual([])
  const session = sessionOn(progress, DAY + LATER)

  expect(session.asked.map((thing) => `${thing.nodeId} ${thing.kind}`)).toEqual(
    Array.from({ length: questionsPerCheck }, () => 'grammar-001 node-check'),
  )
  expect(new Set(checked(session)).size).toBe(questionsPerCheck)
  expect(checked(session).every((id) => numbered(10).includes(id))).toBe(true)
})

test('a check draws the questions the learner was never asked before any other', () => {
  // The round asked eight of the ten questions: two were never asked.
  const progress = doneOn(DAY, 'grammar-001', { asked: numbered(8) })

  for (const seed of [1, 2, 3, 4, 5]) {
    const drawn = checked(sessionOn(progress, DAY + LATER, seed))
    expect(drawn.slice(0, 2).sort()).toEqual(['q10', 'q9'])
    expect(numbered(8)).toContain(drawn[2])
  }
})

test('a check draws the missed questions first, then the ones never asked, then any', () => {
  // q2 was missed in the round and has been answered right once since: it is still in review, and not due.
  let progress = doneOn(DAY, 'grammar-001', { asked: numbered(9), missed: ['q2'] })
  progress = played(progress, DAY + SOON).progress
  expect(weakPoints(progress).map((point) => point.key)).toEqual(['q2'])

  for (const seed of [1, 2, 3, 4, 5]) {
    const session = sessionOn(progress, DAY + LATER, seed)
    expect(asks(session).slice(0, 2)).toEqual(['node-check: q2', 'node-check: q10'])
    expect(numbered(9)).toContain(checked(session)[2])
    expect(checked(session)[2]).not.toBe('q2')
  }
})

test('the questions that checks asked count as asked: over its checks a node’s whole pool is used', () => {
  let progress = doneOn(DAY, 'grammar-001', { asked: numbered(4) })
  const drawn: string[] = []

  // Six questions were never asked: the first two checks take them, three each.
  let day = DAY + LATER
  for (const _check of [1, 2]) {
    const { progress: after, session } = played(progress, day)
    drawn.push(...checked(session))
    progress = after
    day = checkOf(progress, 'grammar-001')?.review.due ?? 0
  }

  expect(drawn.sort()).toEqual(numbered(6, 5).sort())
})

test('a question that the session asks by itself is not asked again by the check of its node', () => {
  // q1 to q3 were missed three days ago and are due, and so is the check.
  const progress = doneOn(DAY, 'grammar-001', { asked: numbered(10), missed: numbered(3) })

  const session = sessionOn(progress, DAY + LATER)

  expect(
    asks(session)
      .filter((asked) => asked.startsWith('missed-question'))
      .sort(),
  ).toEqual(numbered(3).map((id) => `missed-question: ${id}`))
  expect(checked(session)).toHaveLength(questionsPerCheck)
  expect(checked(session).filter((id) => numbered(3).includes(id))).toEqual([])
})

test('a check with all three right is one step on: the next one comes after a longer gap', () => {
  const progress = doneOn(DAY, 'grammar-001')
  const before = checkOf(progress, 'grammar-001')

  const { progress: after } = played(progress, DAY + LATER)

  expect(checkOf(after, 'grammar-001')?.review).toMatchObject({
    step: (before?.review.step ?? 0) + 1,
    due: DAY + LATER + AFTER_ONE_PASS,
    last: 'right',
  })
  expect(questionsDue(reviewable(NODES, after), DAY + LATER + AFTER_ONE_PASS - 1)).toBe(0)
  expect(questionsDue(reviewable(NODES, after), DAY + LATER + AFTER_ONE_PASS)).toBe(questionsPerCheck)
  expect(weakPoints(after)).toEqual([])
})

test('a check is not decided before its last answer is in, when none was a miss', () => {
  const progress = doneOn(DAY, 'grammar-001')
  let session = sessionOn(progress, DAY + LATER)
  let now = progress

  for (const _answer of [1, 2]) {
    session = { ...session, round: answerRound(session.round, 'right') }
    now = applySessionAnswer(now, session, DAY + LATER)
  }

  // The session is left here: the check is still due, with three questions.
  expect(checkOf(now, 'grammar-001')?.review).toEqual(checkOf(progress, 'grammar-001')?.review)
  expect(questionsDue(reviewable(NODES, now), DAY + LATER)).toBe(questionsPerCheck)
})

test('any miss moves a check back to the first step, and the missed question is in review by itself', () => {
  const progress = doneOn(DAY, 'grammar-001')
  const [first, second] = checked(sessionOn(progress, DAY + LATER))

  const { progress: after, session } = played(progress, DAY + LATER, [second ?? ''])

  // The miss is asked once more in the session; right then does not undo it.
  expect(session.round.answered).toHaveLength(questionsPerCheck + 1)
  expect(checkOf(after, 'grammar-001')?.review).toMatchObject({ step: 0, due: DAY + LATER + SOON, last: 'miss' })
  expect(weakPoints(after)).toMatchObject([{ nodeId: 'grammar-001', kind: 'missed-question', key: second }])
  expect(first).not.toBe(second)
  // The next day both are due: the check and the missed question.
  expect(questionsDue(reviewable(NODES, after), DAY + LATER + SOON)).toBe(questionsPerCheck + 1)
})

test('a check is back at the first step as soon as one of its questions is missed, also when the session is left then', () => {
  const progress = doneOn(DAY, 'grammar-001')
  let session = sessionOn(progress, DAY + LATER)

  session = { ...session, round: answerRound(session.round, 'wrong') }
  const after = applySessionAnswer(progress, session, DAY + LATER)

  expect(checkOf(after, 'grammar-001')?.review).toMatchObject({ step: 0, due: DAY + LATER + SOON, last: 'miss' })
  expect(questionsDue(reviewable(NODES, after), DAY + LATER)).toBe(0)
})

test('a check never makes a weak point of itself', () => {
  const progress = doneOn(DAY, 'grammar-001')
  const [first] = checked(sessionOn(progress, DAY + LATER))

  const { progress: after } = played(progress, DAY + LATER, [first ?? ''])

  expect(weakPoints(after).map((point) => point.kind)).toEqual(['missed-question'])
})

test('un-marking a node takes its check and its missed questions out of review', () => {
  let progress = doneOn(DAY, 'grammar-001', { missed: ['q1'] })
  progress = doneOn(DAY, 'phrases-greeting', {}, progress)
  expect(thingsInReview(progress).map((thing) => `${thing.nodeId} ${thing.kind}`)).toEqual([
    'grammar-001 missed-question',
    'grammar-001 node-check',
    'phrases-greeting node-check',
  ])

  progress = unmarkDone(progress, 'grammar-001')

  expect(thingsInReview(progress).map((thing) => `${thing.nodeId} ${thing.kind}`)).toEqual([
    'phrases-greeting node-check',
  ])
  expect(questionsDue(reviewable(NODES, progress), DAY + LATER)).toBe(questionsPerCheck)
})

test('a node that is done again after it was un-marked starts its check afresh', () => {
  let progress = doneOn(DAY, 'grammar-001')
  progress = played(progress, DAY + LATER).progress
  progress = unmarkDone(progress, 'grammar-001')

  progress = doneOn(DAY + 20, 'grammar-001', {}, progress)

  expect(checkOf(progress, 'grammar-001')?.review).toEqual({
    step: firstStepWhenNotMissed,
    due: DAY + 20 + LATER,
  })
})

test('a new round of a done node leaves its check where it stands', () => {
  let progress = doneOn(DAY, 'grammar-001')
  progress = played(progress, DAY + LATER).progress
  const before = checkOf(progress, 'grammar-001')?.review

  progress = doneOn(DAY + LATER + 1, 'grammar-001', { asked: numbered(3, 4) }, progress)

  expect(checkOf(progress, 'grammar-001')?.review).toEqual(before)
})

test('an exam-part node is never in review', () => {
  // The practice task of an exam part is passed: the node is done. It has no pool.
  const progress = applyAttempt(emptyProgress(), 'exam-lesen-1', { passed: true })

  const after = enterReview(progress, 'exam-lesen-1', [], DAY)

  expect(isDone(after, 'exam-lesen-1')).toBe(true)
  expect(thingsInReview(after)).toEqual([])
  expect(questionsDue(reviewable(NODES, after), DAY + 400)).toBe(0)
})

test('a check whose node has no questions any more is not asked: the session names it, and it can be taken out of review', () => {
  const progress = doneOn(DAY, 'grammar-001')
  const things = drawSession(reviewable(NODES, progress), DAY + LATER, seededRandom(1))

  const session = startSession(things, { 'grammar-001': { pool: [], recogniseOnly: false } }, seededRandom(2))

  expect(session.asked).toEqual([])
  expect(session.gone).toMatchObject([{ nodeId: 'grammar-001', kind: 'node-check' }])
  expect(thingsInReview(takeOutOfReview(progress, session.gone))).toEqual([])
})

test('a session with a check makes no node done and changes nothing but what is in review', () => {
  const progress = doneOn(DAY, 'grammar-001')

  const { progress: after } = played(progress, DAY + LATER, ['q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10'])

  expect(after.nodes).toEqual(progress.nodes)
  expect(isDone(after, 'grammar-001')).toBe(true)
})
