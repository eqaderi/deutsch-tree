/**
 * "Needs another look": the mark of a done node that the learner keeps
 * missing in review. When a node gets it, and what takes it away. The day
 * and the randomness are passed in.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyRound,
  applySessionAnswer,
  drawSession,
  emptyProgress,
  isDone,
  needsAnotherLook,
  type Progress,
  REVIEW_SETTINGS,
  type Round,
  reviewable,
  rightAnswer,
  roundEnded,
  roundQuestion,
  type SessionSource,
  startSession,
  thingsInReview,
  unmarkDone,
  vocabularyPool,
} from '../../src/learning-engine/index.ts'
import { curriculum } from './curriculum.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'
import { HOME } from './words.ts'

const DAY = 1000
const { gaps, firstStepWhenNotMissed } = REVIEW_SETTINGS

/** The days until a missed thing is due, and until what was not missed is first due. */
const SOON = gaps[0] ?? 0
const LATER = gaps[firstStepWhenNotMissed] ?? 0

/** A grammar node of ten questions (q1 to q10, right answer "right") and a vocabulary node of nine words. */
const POOLS: Record<string, Question[]> = {
  'grammar-001': questions(10),
  'vocabulary-home': vocabularyPool(HOME),
}
const NODES = curriculum('A1 grammar grammar-001', 'A1 vocabulary vocabulary-home')
const SOURCES: Record<string, SessionSource> = Object.fromEntries(
  Object.entries(POOLS).map(([id, pool]) => [id, { pool, recogniseOnly: false }]),
)
const WORDS = HOME.map((word) => word.word)

/** What a question is about, as a test names it: its word, or its id. */
const about = (question: Question | undefined) =>
  question && 'word' in question ? question.word : (question?.id ?? '')

/**
 * Progress after a round of a node ended on `day`: it asked one question
 * about each of `asked` (words, or question ids), and `missed` names those
 * answered wrong the first time.
 */
function roundOn(
  day: number,
  nodeId: string,
  { asked, missed = [] }: { asked: string[]; missed?: string[] },
  progress = emptyProgress(),
): Progress {
  const pool = POOLS[nodeId] ?? []
  const drawn = asked.map((name) => pool.find((question) => about(question) === name) as Question)
  const left = new Set(missed)
  let round: Round = { of: 'node', questions: drawn, queue: drawn.map((_, place) => place), answered: [] }
  while (!roundEnded(round)) {
    const question = roundQuestion(round)?.question as Question
    round = answerRound(round, left.delete(about(question)) ? 'falsch' : rightAnswer(question))
  }
  return applyRound(progress, nodeId, round, day, pool)
}

/**
 * The progress after the session of `day`, played to its end. `wrong` says
 * which questions are answered wrong the first time they are asked: the
 * words or question ids named, every question of a node check ("checks"),
 * or only the first question of a node check ("one of a check").
 */
function sessionOn(progress: Progress, day: number, wrong: string[] | 'checks' | 'one of a check' = []): Progress {
  const things = drawSession(reviewable(NODES, progress), day, seededRandom(day))
  let session = startSession(things, SOURCES, seededRandom(day + 1))
  let now = progress
  const answered = new Set<number>()
  const isWrong = (place: number, question: Question | undefined) => {
    if (typeof wrong !== 'string') return wrong.includes(about(question))
    const thing = session.asked[place]
    return thing?.kind === 'node-check' && (wrong === 'checks' || session.asked.indexOf(thing) === place)
  }
  while (!roundEnded(session.round)) {
    const { place = -1, question } = roundQuestion(session.round) ?? {}
    const given = isWrong(place, question) && !answered.has(place) ? 'falsch' : rightAnswer(question as Question)
    answered.add(place)
    session = { ...session, round: answerRound(session.round, given) }
    now = applySessionAnswer(now, session, day)
  }
  return now
}

/** The day the check of the grammar node is due. */
const checkDue = (progress: Progress) =>
  thingsInReview(progress).find((thing) => thing.kind === 'node-check')?.review.due ?? 0

/** The grammar node, done on DAY, after its first check was missed and then its second. */
function missedTwice(): Progress {
  let progress = roundOn(DAY, 'grammar-001', { asked: ['q1', 'q2', 'q3'] })
  progress = sessionOn(progress, DAY + LATER, 'checks')
  expect(needsAnotherLook(progress, 'grammar-001')).toBe(false)
  return sessionOn(progress, DAY + LATER + SOON, 'checks')
}

test('a node that was just done needs no other look', () => {
  let progress = roundOn(DAY, 'grammar-001', { asked: ['q1', 'q2', 'q3'], missed: ['q1', 'q2', 'q3'] })
  progress = roundOn(DAY, 'vocabulary-home', { asked: WORDS, missed: WORDS }, progress)

  expect(needsAnotherLook(progress, 'grammar-001')).toBe(false)
  expect(needsAnotherLook(progress, 'vocabulary-home')).toBe(false)
  expect(needsAnotherLook(progress, 'grammar-never-opened')).toBe(false)
})

test('a node needs another look after two node checks in a row with a miss, and it stays done', () => {
  const progress = missedTwice()

  expect(needsAnotherLook(progress, 'grammar-001')).toBe(true)
  expect(isDone(progress, 'grammar-001')).toBe(true)
})

test('one missed question in each of the two checks is enough', () => {
  let progress = roundOn(DAY, 'grammar-001', { asked: ['q1', 'q2', 'q3'] })

  progress = sessionOn(progress, DAY + LATER, 'one of a check')
  expect(needsAnotherLook(progress, 'grammar-001')).toBe(false)
  progress = sessionOn(progress, DAY + LATER + SOON, 'one of a check')

  expect(needsAnotherLook(progress, 'grammar-001')).toBe(true)
})

test('two checks with a miss and a passed one between them are not two in a row', () => {
  let progress = roundOn(DAY, 'grammar-001', { asked: ['q1', 'q2', 'q3'] })

  progress = sessionOn(progress, DAY + LATER, 'checks')
  progress = sessionOn(progress, checkDue(progress))
  progress = sessionOn(progress, checkDue(progress), 'checks')

  expect(needsAnotherLook(progress, 'grammar-001')).toBe(false)
})

test('passing its next check clears the mark', () => {
  let progress = missedTwice()

  progress = sessionOn(progress, checkDue(progress))

  expect(needsAnotherLook(progress, 'grammar-001')).toBe(false)
  expect(isDone(progress, 'grammar-001')).toBe(true)
})

test('finishing a new round clears the mark, and the next missed check is the first again', () => {
  let progress = missedTwice()
  const dueBefore = checkDue(progress)

  progress = roundOn(dueBefore, 'grammar-001', { asked: ['q4', 'q5', 'q6'], missed: ['q4'] }, progress)

  expect(needsAnotherLook(progress, 'grammar-001')).toBe(false)
  // The round is no check: the check is still due.
  expect(checkDue(progress)).toBe(dueBefore)
  progress = sessionOn(progress, dueBefore, 'checks')
  expect(needsAnotherLook(progress, 'grammar-001')).toBe(false)
})

test('a vocabulary node needs another look when a third of its words were missed at their last review', () => {
  const done = roundOn(DAY, 'vocabulary-home', { asked: WORDS.slice(0, 5) })
  expect(WORDS).toHaveLength(9)

  const twoMissed = sessionOn(done, DAY + LATER, ['Tisch', 'Lampe'])
  const threeMissed = sessionOn(done, DAY + LATER, ['Tisch', 'Lampe', 'wohnen'])
  const fiveMissed = sessionOn(done, DAY + LATER, ['Tisch', 'Lampe', 'wohnen', 'Bett', 'groß'])

  expect(needsAnotherLook(twoMissed, 'vocabulary-home')).toBe(false)
  expect(needsAnotherLook(threeMissed, 'vocabulary-home')).toBe(true)
  expect(needsAnotherLook(fiveMissed, 'vocabulary-home')).toBe(true)
  expect(isDone(fiveMissed, 'vocabulary-home')).toBe(true)
})

test('the words a round missed do not count: a round is no review', () => {
  const progress = roundOn(DAY, 'vocabulary-home', { asked: WORDS, missed: WORDS.slice(0, 5) })

  expect(needsAnotherLook(progress, 'vocabulary-home')).toBe(false)
  // Missed again the next day, in review, they do.
  expect(needsAnotherLook(sessionOn(progress, DAY + SOON, WORDS.slice(0, 3)), 'vocabulary-home')).toBe(true)
})

test('the mark of a vocabulary node goes when fewer than a third of its words are missed at their last review', () => {
  let progress = roundOn(DAY, 'vocabulary-home', { asked: WORDS.slice(0, 5) })
  progress = sessionOn(progress, DAY + LATER, ['Tisch', 'Lampe', 'wohnen'])

  // The next day the three are asked again: two right, one missed again.
  progress = sessionOn(progress, DAY + LATER + SOON, ['wohnen'])

  expect(needsAnotherLook(progress, 'vocabulary-home')).toBe(false)
})

test('finishing a new round clears the mark of a vocabulary node, whatever the round asked', () => {
  let progress = roundOn(DAY, 'vocabulary-home', { asked: WORDS.slice(0, 5) })
  progress = sessionOn(progress, DAY + LATER, ['Tisch', 'Lampe', 'wohnen', 'Bett'])
  expect(needsAnotherLook(progress, 'vocabulary-home')).toBe(true)

  progress = roundOn(DAY + LATER, 'vocabulary-home', { asked: ['Stuhl', 'kochen'], missed: ['kochen'] }, progress)

  expect(needsAnotherLook(progress, 'vocabulary-home')).toBe(false)
  // Words missed in review after that round count again.
  progress = sessionOn(progress, DAY + LATER + SOON, ['Tisch', 'Lampe', 'wohnen'])
  expect(needsAnotherLook(progress, 'vocabulary-home')).toBe(true)
})

test('a node that was un-marked has no mark, and none when it is done again', () => {
  let progress = unmarkDone(missedTwice(), 'grammar-001')
  expect(needsAnotherLook(progress, 'grammar-001')).toBe(false)

  progress = roundOn(DAY + 30, 'grammar-001', { asked: ['q1', 'q2', 'q3'] }, progress)

  expect(needsAnotherLook(progress, 'grammar-001')).toBe(false)
})
