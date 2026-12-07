/**
 * Today's practice: what one session asks, in which order and in which way,
 * and what each answer does to the thing in review. The day and the
 * randomness are passed in.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyAnswer,
  applyRound,
  applySessionAnswer,
  drawSession,
  emptyProgress,
  isDone,
  type Progress,
  questionsDue,
  REVIEW_SETTINGS,
  type Round,
  reviewable,
  rightAnswer,
  roundEnded,
  roundQuestion,
  roundResult,
  type Session,
  type SessionSource,
  startSession,
  takeOutOfReview,
  thingsInReview,
  vocabularyPool,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { curriculum } from './curriculum.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'
import { BETT, GROSS, KOCHEN, LAMPE, STUHL, TISCH, TUER, WOHNEN } from './words.ts'

const DAY = 1000
const { sessionSize, gaps, firstStepWhenNotMissed } = REVIEW_SETTINGS

/** The days until a missed thing is due, and until a word that was not missed is. */
const SOON = gaps[0] ?? 0
const LATER = gaps[firstStepWhenNotMissed] ?? 0

/** Two grammar nodes (q1 to q40 each, right answer "right") and two vocabulary nodes. */
const POOLS: Record<string, Question[]> = {
  'grammar-001': questions(40),
  'grammar-002': questions(40),
  'vocabulary-home': vocabularyPool([TISCH, LAMPE, STUHL, TUER, BETT]),
  'vocabulary-verbs': vocabularyPool([WOHNEN, KOCHEN, GROSS]),
}
const NODES = curriculum(
  'A1 grammar grammar-001',
  'A1 grammar grammar-002',
  'A1 vocabulary vocabulary-home',
  'A1 vocabulary vocabulary-verbs',
)
const sourcesOf = (pools: Record<string, Question[]>): Record<string, SessionSource> =>
  Object.fromEntries(Object.entries(pools).map(([id, pool]) => [id, { pool, recogniseOnly: false }]))
const SOURCES = sourcesOf(POOLS)

/** The question of a node's pool that asks for `word` in German. */
function intoGerman(nodeId: string, word: string): Question {
  const question = POOLS[nodeId]?.find((candidate) => candidate.type === 'word-for-meaning' && candidate.word === word)
  if (!question) throw new Error(`${word} is no word of ${nodeId}`)
  return question
}

/** Progress after the round of a vocabulary node ended on `day`: it asked `missed`, each wrong once, and nothing else. */
function vocabularyDone(nodeId: string, day: number, missed: string[], progress = emptyProgress()): Progress {
  const asked = (missed.length > 0 ? missed : [wordsOf(nodeId)[0] ?? '']).map((word) => intoGerman(nodeId, word))
  let round: Round = { of: 'node', questions: asked, queue: asked.map((_, place) => place), answered: [] }
  for (const _question of missed) round = answerRound(round, 'falsch')
  while (!roundEnded(round)) round = answerRound(round, rightAnswer(roundQuestion(round)?.question as Question))
  return applyRound(progress, nodeId, round, day, POOLS[nodeId])
}

const wordsOf = (nodeId: string) => [
  ...new Set((POOLS[nodeId] ?? []).flatMap((question) => ('word' in question ? [question.word] : []))),
]

/** Progress in which these questions of a grammar node were missed on `day`. */
function missedOn(day: number, nodeId: string, ids: string[], progress = emptyProgress()): Progress {
  return ids.reduce((now, id) => {
    const question = POOLS[nodeId]?.find((candidate) => candidate.id === id)
    if (!question) throw new Error(`${id} is no question of ${nodeId}`)
    return applyAnswer(now, nodeId, question, 'miss', day)
  }, progress)
}

/** The session of `day`, as the app starts it. */
function sessionOn(progress: Progress, day: number, sources = SOURCES, seed = 1): Session {
  const things = drawSession(reviewable(NODES, progress), day, seededRandom(seed))
  return startSession(things, sources, seededRandom(seed + 1))
}

const named = (session: Session) => session.asked.map((thing) => `${thing.nodeId}: ${thing.key}`)

/** What the session asks now: the question, and the thing in review it asks about. */
function asksNow(session: Session) {
  const now = roundQuestion(session.round)
  if (!now) throw new Error('the session has ended')
  return { ...now, thing: session.asked[now.place] }
}

/** The session and the progress after an answer to the question the session asks now, given on `day`: "right", or what is typed or chosen. */
function answer(session: Session, progress: Progress, day: number, given: string) {
  const now = asksNow(session)
  const after = { ...session, round: answerRound(session.round, given === 'right' ? rightAnswer(now.question) : given) }
  return { session: after, progress: applySessionAnswer(progress, after, day) }
}

/** Answers every question of the session of `day` right. Gives the progress after it. */
function allRight(progress: Progress, day: number, sources = SOURCES): Progress {
  let session = sessionOn(progress, day, sources)
  let now = progress
  while (!roundEnded(session.round)) ({ session, progress: now } = answer(session, now, day, 'right'))
  return now
}

test('today’s practice asks of what is in review of the published nodes of the curriculum, and counts what is due', () => {
  let progress = vocabularyDone('vocabulary-home', DAY, ['Tisch'])
  progress = missedOn(DAY, 'grammar-001', ['q3', 'q5'], progress)
  progress = missedOn(DAY, 'grammar-002', ['q1'], progress)
  // A curriculum that does not have "grammar-002" any more, and has not published the vocabulary node.
  const nodes = curriculum('A1 grammar grammar-001', 'A1 vocabulary vocabulary-home soon')

  expect(reviewable(NODES, progress)).toEqual(thingsInReview(progress))
  expect(reviewable(nodes, progress).map((thing) => `${thing.nodeId}: ${thing.key}`)).toEqual([
    'grammar-001: q3',
    'grammar-001: q5',
  ])
  expect(questionsDue(reviewable(NODES, progress), DAY)).toBe(0)
  expect(questionsDue(reviewable(NODES, progress), DAY + SOON)).toBe(4)
  expect(questionsDue(reviewable(NODES, progress), DAY + LATER)).toBe(8)
})

test('a session asks words and missed questions together, the most overdue first', () => {
  let progress = missedOn(DAY - 5, 'grammar-002', ['q9'])
  progress = vocabularyDone('vocabulary-home', DAY, ['Tisch', 'Lampe'], progress)
  progress = missedOn(DAY + SOON, 'grammar-001', ['q3'], progress)

  const session = sessionOn(progress, DAY + LATER)

  expect(named(session).slice(0, 1)).toEqual(['grammar-002: q9'])
  expect(named(session).slice(1, 3).sort()).toEqual(['vocabulary-home: Lampe', 'vocabulary-home: Tisch'])
  expect(named(session).slice(3, 4)).toEqual(['grammar-001: q3'])
  expect(named(session).slice(4).sort()).toEqual(['Bett', 'Stuhl', 'Tür'].map((word) => `vocabulary-home: ${word}`))
  // Each question of the round asks about the thing at its place.
  expect(session.round.questions.map((question) => ('word' in question ? question.word : question.id))).toEqual(
    session.asked.map((thing) => thing.key),
  )
  expect(session.round.queue).toEqual([0, 1, 2, 3, 4, 5, 6])
})

test('things that are equally overdue are mixed across their nodes', () => {
  let progress = vocabularyDone('vocabulary-home', DAY, [])
  progress = vocabularyDone('vocabulary-verbs', DAY, [], progress)
  progress = missedOn(DAY + LATER - SOON, 'grammar-001', ['q1', 'q2', 'q3', 'q4'], progress)

  const nodesInOrder = sessionOn(progress, DAY + LATER).asked.map((thing) => thing.nodeId)

  const changes = nodesInOrder.filter((nodeId, place) => place > 0 && nodeId !== nodesInOrder[place - 1]).length
  expect(nodesInOrder).toHaveLength(12)
  // Node by node there would be two changes.
  expect(changes).toBeGreaterThan(4)
})

test('a session holds 30 questions at most, and the next one takes what is still due', () => {
  const ids = questions(40).map((question) => question.id)
  let progress = missedOn(DAY, 'grammar-001', ids)
  progress = missedOn(DAY + 1, 'grammar-002', ids.slice(0, 5), progress)

  const first = sessionOn(progress, DAY + 2)
  expect(sessionSize).toBe(30)
  expect(first.asked).toHaveLength(sessionSize)
  expect(new Set(first.asked.map((thing) => thing.nodeId))).toEqual(new Set(['grammar-001']))

  const afterFirst = allRight(progress, DAY + 2)
  const second = sessionOn(afterFirst, DAY + 2)
  expect(second.asked).toHaveLength(15)
  expect(questionsDue(reviewable(NODES, allRight(afterFirst, DAY + 2)), DAY + 2)).toBe(0)
})

test('after a week away the session is the same size, and an answer then counts as on any day', () => {
  let progress = vocabularyDone('vocabulary-home', DAY, ['Tisch'])
  progress = missedOn(
    DAY,
    'grammar-001',
    questions(40).map((question) => question.id),
    progress,
  )
  const nextDay = sessionOn(progress, DAY + SOON)

  const aWeekLater = sessionOn(progress, DAY + SOON + 7)

  expect(aWeekLater.asked).toHaveLength(nextDay.asked.length)
  expect(aWeekLater.asked).toHaveLength(sessionSize)
  // No penalty: the missed word, answered right a week late, is one step on, and its next gap counts from that day.
  const tisch = thingsInReview(progress).filter((thing) => thing.key === 'Tisch')
  let session = startSession(tisch, SOURCES, seededRandom(1))
  ;({ session, progress } = answer(session, progress, DAY + SOON + 7, 'right'))
  expect(roundEnded(session.round)).toBe(true)
  const after = thingsInReview(progress).find((thing) => thing.key === 'Tisch')
  expect(after?.review).toMatchObject({ step: 1, due: DAY + SOON + 7 + (gaps[1] ?? 0), last: 'right' })
})

test('a word is asked by its meaning and into German in turn', () => {
  let progress = vocabularyDone('vocabulary-verbs', DAY, [])
  const ways: string[] = []

  for (let day = DAY; ways.length < 4; day += 1) {
    const session = sessionOn(progress, day)
    const wohnen = session.round.questions.find((question) => 'word' in question && question.word === 'wohnen')
    if (wohnen) ways.push(wohnen.type)
    progress = allRight(progress, day)
  }

  expect(ways).toEqual(['meaning-of-word', 'word-for-meaning', 'meaning-of-word', 'word-for-meaning'])
})

test('a word that was missed comes back into German, where its article and its spelling are asked for', () => {
  const progress = vocabularyDone('vocabulary-home', DAY, ['Tisch'])

  const session = sessionOn(progress, DAY + SOON)

  expect(named(session)).toEqual(['vocabulary-home: Tisch'])
  expect(session.round.questions[0]).toMatchObject({ type: 'word-for-meaning', word: 'Tisch' })
})

test('a recognise-only node is never asked into German', () => {
  const sources = { ...SOURCES, 'vocabulary-home': { pool: POOLS['vocabulary-home'] ?? [], recogniseOnly: true } }
  let progress = vocabularyDone('vocabulary-home', DAY, ['Tisch'])
  const ways = new Set<string>()
  let asked = 0

  for (let day = DAY; day < DAY + 200; day += 1) {
    const session = sessionOn(progress, day, sources)
    for (const question of session.round.questions) ways.add(question.type)
    asked += session.asked.length
    progress = allRight(progress, day, sources)
  }

  expect(asked).toBeGreaterThan(15)
  expect([...ways]).toEqual(['meaning-of-word'])
})

test('each answer is saved as it is given: stopping in the middle keeps what was answered', () => {
  let progress = missedOn(DAY, 'grammar-001', ['q1', 'q2', 'q3', 'q4', 'q5'])
  let session = sessionOn(progress, DAY + SOON)

  ;({ session, progress } = answer(session, progress, DAY + SOON, 'right'))
  ;({ session, progress } = answer(session, progress, DAY + SOON, 'right'))

  // The session is left here. What was answered is not due again; the rest is.
  expect(roundEnded(session.round)).toBe(false)
  expect(questionsDue(reviewable(NODES, progress), DAY + SOON)).toBe(3)
  expect(sessionOn(progress, DAY + SOON).asked).toHaveLength(3)
})

test('a word answered right is one step on: it is due again after the next gap, and not before', () => {
  let progress = vocabularyDone('vocabulary-verbs', DAY, [])
  const before = thingsInReview(progress).find((thing) => thing.key === 'wohnen')

  progress = allRight(progress, DAY + LATER)

  const after = thingsInReview(progress).find((thing) => thing.key === 'wohnen')
  const nextGap = gaps[firstStepWhenNotMissed + 1] ?? 0
  expect(after?.review.step).toBe((before?.review.step ?? 0) + 1)
  expect(questionsDue(reviewable(NODES, progress), DAY + LATER + nextGap - 1)).toBe(0)
  expect(questionsDue(reviewable(NODES, progress), DAY + LATER + nextGap)).toBe(3)
  // A word that only entered review and was answered right is no weak point.
  expect(weakPoints(progress)).toEqual([])
})

test('a miss is asked once more in the session, and the word is due the next day whatever the second answer is', () => {
  let progress = vocabularyDone('vocabulary-verbs', DAY, [])
  let session = sessionOn(progress, DAY + LATER)
  const missed = asksNow(session).thing

  ;({ session, progress } = answer(session, progress, DAY + LATER, 'falsch'))
  const order = [missed?.key]
  while (!roundEnded(session.round)) {
    order.push(asksNow(session).thing?.key)
    ;({ session, progress } = answer(session, progress, DAY + LATER, 'right'))
  }

  // Three words: the miss comes back last, once.
  expect(order).toHaveLength(4)
  expect(order.at(-1)).toBe(missed?.key)
  expect(roundResult(session.round)).toMatchObject({ total: 3, rightAtFirstTry: 2 })
  const after = thingsInReview(progress).find((thing) => thing.key === missed?.key)
  expect(after?.review).toMatchObject({ step: 0, due: DAY + LATER + SOON, last: 'miss' })
  expect(weakPoints(progress).map((point) => point.key)).toEqual([missed?.key])
})

test('a near miss gets its second try with a hint, and counts as a miss for review', () => {
  let progress = vocabularyDone('vocabulary-home', DAY, ['Tisch'])
  let session = sessionOn(progress, DAY + SOON)
  const before = progress

  ;({ session, progress } = answer(session, progress, DAY + SOON, 'Tisch'))
  expect(asksNow(session).secondTry).toEqual({ kind: 'article' })
  // Nothing is saved while the second try waits.
  expect(progress).toBe(before)

  ;({ session, progress } = answer(session, progress, DAY + SOON, 'der Tisch'))
  expect(roundEnded(session.round)).toBe(true)
  const tisch = thingsInReview(progress).find((thing) => thing.key === 'Tisch')
  expect(tisch?.review).toMatchObject({ step: 0, due: DAY + SOON + SOON, last: 'miss' })
})

test('a missed question answered right in the sessions of two days leaves review', () => {
  let progress = missedOn(DAY, 'grammar-001', ['q7'])

  progress = allRight(progress, DAY + SOON)
  expect(thingsInReview(progress).map((thing) => thing.key)).toEqual(['q7'])
  expect(questionsDue(reviewable(NODES, progress), DAY + SOON)).toBe(0)

  progress = allRight(progress, DAY + SOON + (gaps[1] ?? 0))
  expect(thingsInReview(progress)).toEqual([])
})

test('something saved without its last answer is reviewed like any other: answered right, it is not due again that day', () => {
  // A progress file may hold a thing in review with its step and due day only.
  const progress: Progress = {
    ...emptyProgress(),
    review: { 'grammar-001': { questions: { q4: { step: 0, due: DAY } } } },
  }
  expect(questionsDue(reviewable(NODES, progress), DAY)).toBe(1)

  const after = allRight(progress, DAY)

  expect(questionsDue(reviewable(NODES, after), DAY)).toBe(0)
  expect(thingsInReview(after).map((thing) => thing.key)).toEqual(['q4'])
})

test('what the node does not have any more is not asked: the session names it, and it can be taken out of review', () => {
  let progress = missedOn(DAY, 'grammar-001', ['q3', 'q5'])
  progress = vocabularyDone('vocabulary-home', DAY, ['Tisch', 'Lampe'], progress)
  const changed = sourcesOf({
    ...POOLS,
    'grammar-001': questions(40).filter((question) => question.id !== 'q3'),
    'vocabulary-home': vocabularyPool([TISCH, STUHL, TUER, BETT]),
  })

  const session = sessionOn(progress, DAY + SOON, changed)

  expect(named(session).sort()).toEqual(['grammar-001: q5', 'vocabulary-home: Tisch'])
  expect(session.gone.map((thing) => `${thing.nodeId}: ${thing.key}`).sort()).toEqual([
    'grammar-001: q3',
    'vocabulary-home: Lampe',
  ])
  const without = takeOutOfReview(progress, session.gone)
  expect(questionsDue(reviewable(NODES, without), DAY + SOON)).toBe(2)
  expect(thingsInReview(without)).toHaveLength(thingsInReview(progress).length - 2)
})

test('a session makes no node done and changes nothing but what is in review', () => {
  const progress = missedOn(DAY, 'grammar-001', ['q1'])

  const after = allRight(progress, DAY + SOON)

  expect(after.nodes).toEqual(progress.nodes)
  expect(isDone(after, 'grammar-001')).toBe(false)
})
