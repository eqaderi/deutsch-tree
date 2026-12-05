import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyAttempt,
  applyRound,
  drawQuestions,
  emptyProgress,
  isDone,
  nodeProgress,
  nodeState,
  type Round,
  roundEnded,
  roundQuestion,
  roundResult,
  startRound,
} from '../../src/learning-engine/index.ts'
import { questions, typedAnswer } from './questions.ts'
import { seededRandom } from './random.ts'

/** The day of every round here: these tests are not about days. */
const DAY = 1000

/**
 * Plays a round to its end. `how` says, for each time a question is asked,
 * the answer given: the questions of `questions()` are answered right with
 * "right". Returns the ids in the order asked, and the round as it ended.
 */
function play(round: Round, how: (question: Question, time: number) => 'right' | 'wrong') {
  const order: string[] = []
  const times = new Map<string, number>()
  let now = round
  while (!roundEnded(now)) {
    const question = roundQuestion(now)?.question
    if (!question) throw new Error('a round that has not ended asks a question')
    const time = (times.get(question.id) ?? 0) + 1
    times.set(question.id, time)
    order.push(question.id)
    now = answerRound(now, how(question, time))
    if (order.length > 1000) throw new Error('the round does not end')
  }
  return { order, round: now }
}

test('a round draws its questions as an attempt does, and with no miss it asks each of them once', () => {
  const pool = questions(30)
  const round = startRound(pool, 10, seededRandom(7))

  expect(round.questions).toEqual(drawQuestions(pool, 10, seededRandom(7)))
  const { order } = play(round, () => 'right')
  expect(order).toEqual(round.questions.map((question) => question.id))
})

test('a missed question comes back after three other questions, and the round goes on from there', () => {
  const round = startRound(questions(10), 10, seededRandom(3))
  const [first, second, third, fourth, fifth, ...rest] = round.questions.map((question) => question.id)

  const { order } = play(round, (question, time) => (question.id === first && time === 1 ? 'wrong' : 'right'))

  expect(order).toEqual([first, second, third, fourth, first, fifth, ...rest])
})

test('with fewer than three questions left, a missed question comes back last', () => {
  const round = startRound(questions(10), 10, seededRandom(4))
  const ids = round.questions.map((question) => question.id)
  const [eighth, ninth, tenth] = ids.slice(7)

  const { order } = play(round, (question, time) => (question.id === eighth && time === 1 ? 'wrong' : 'right'))

  expect(order).toEqual([...ids.slice(0, 7), eighth, ninth, tenth, eighth])
})

test('a question is asked until it is answered right: missed again, it comes back again, and the only one left is asked at once', () => {
  const round = startRound(questions(6), 6, seededRandom(5))
  const [a, b, c, d, e, f] = round.questions.map((question) => question.id)

  // The first question is missed three times, and so is the last.
  const { order } = play(round, (question, time) =>
    (question.id === a || question.id === f) && time <= 3 ? 'wrong' : 'right',
  )

  expect(order).toEqual([a, b, c, d, a, e, f, a, f, a, f, f])
})

test('a round ends only when every question has been answered right', () => {
  let round = startRound(questions(3), 3, seededRandom(6))

  // Every question answered once, the second one wrong: the round is not over.
  round = answerRound(round, 'right')
  round = answerRound(round, 'wrong')
  const missed = round.answered.at(-1)
  round = answerRound(round, 'right')
  expect(roundEnded(round)).toBe(false)
  expect(roundQuestion(round)?.place).toBe(missed?.place)

  round = answerRound(round, 'wrong')
  expect(roundEnded(round)).toBe(false)

  round = answerRound(round, 'right')
  expect(roundEnded(round)).toBe(true)
  expect(roundQuestion(round)).toBeUndefined()
  // An ended round takes no more answers.
  expect(answerRound(round, 'wrong')).toBe(round)
})

test('each answer is checked at once: the round says whether it was right, and keeps a slip accepted with a note', () => {
  let round = startRound([typedAnswer('t1', ['Tschüss'])], 1, seededRandom(8))

  round = answerRound(round, 'falsch')
  expect(round.answered.at(-1)).toMatchObject({ place: 0, answer: 'falsch', correct: false, notes: [] })

  round = answerRound(round, 'tschuess')
  expect(round.answered.at(-1)).toMatchObject({
    place: 0,
    answer: 'tschuess',
    correct: true,
    notes: ['umlaut-substitute', 'capitalisation'],
    accepted: 'Tschüss',
  })
  expect(roundEnded(round)).toBe(true)
})

test('the result of a round gives the first-try score and the missed questions, each with its first answer', () => {
  const round = startRound(questions(10), 10, seededRandom(9))
  const ids = round.questions.map((question) => question.id)

  // The third question is missed twice, the seventh once.
  const { round: ended } = play(round, (question, time) => {
    if (question.id === ids[2]) return time <= 2 ? 'wrong' : 'right'
    if (question.id === ids[6]) return time === 1 ? 'wrong' : 'right'
    return 'right'
  })
  const result = roundResult(ended)

  expect(result.total).toBe(10)
  expect(result.rightAtFirstTry).toBe(8)
  expect(result.questions).toHaveLength(10)
  expect(result.questions.map((item) => item.question.id)).toEqual(ids)
  const missed = result.questions.filter((item) => !item.correct)
  expect(missed.map((item) => [item.question.id, item.answer])).toEqual([
    [ids[2], 'wrong'],
    [ids[6], 'wrong'],
  ])
})

test('a round with no miss has every question right at the first try', () => {
  const { round } = play(startRound(questions(10), 10, seededRandom(10)), () => 'right')

  expect(roundResult(round)).toMatchObject({ total: 10, rightAtFirstTry: 10 })
  expect(round.answered).toHaveLength(10)
})

test('ending a round marks the node done, and only that node, however many questions were missed on the way', () => {
  const { round } = play(startRound(questions(10), 10, seededRandom(13)), (_question, time) =>
    time === 1 ? 'wrong' : 'right',
  )
  expect(roundResult(round).rightAtFirstTry).toBe(0)

  const progress = applyRound(emptyProgress(), 'grammar-001', round, DAY)

  expect(isDone(progress, 'grammar-001')).toBe(true)
  expect(isDone(progress, 'grammar-002')).toBe(false)
  expect(nodeState(progress, 'grammar-001')).toBe('done')
})

test('a round that has not ended changes no progress', () => {
  let round = startRound(questions(3), 3, seededRandom(14))
  round = answerRound(round, 'right')
  round = answerRound(round, 'wrong')
  round = answerRound(round, 'right')
  const progress = emptyProgress()

  expect(applyRound(progress, 'grammar-001', round, DAY)).toBe(progress)
  expect(nodeState(progress, 'grammar-001')).toBe('not-started')
})

test('a round without questions marks nothing done', () => {
  const round = startRound([], 10, seededRandom(17))
  const progress = emptyProgress()

  expect(applyRound(progress, 'grammar-001', round, DAY)).toBe(progress)
})

test('a finished round is kept as a passed test is: one more finished test of a node that is, or stays, done', () => {
  const { round } = play(startRound(questions(3), 3, seededRandom(15)), () => 'right')

  const once = applyRound(emptyProgress(), 'grammar-001', round, DAY)
  const twice = applyRound(once, 'grammar-001', round, DAY)

  // A passed test of three questions, taken on that day.
  expect(once).toEqual(applyAttempt(emptyProgress(), 'grammar-001', { passed: true, total: 3 }, DAY))
  expect(nodeProgress(twice, 'grammar-001')).toEqual({ done: true, attempts: 2 })
})

test('a new round of the same node draws afresh', () => {
  const pool = questions(30)
  const random = seededRandom(16)

  const first = startRound(pool, 10, random)
  const second = startRound(pool, 10, random)

  expect(second.questions.map((question) => question.id)).not.toEqual(first.questions.map((question) => question.id))
  expect(second.answered).toEqual([])
})

test('a slip accepted with a note at the first try counts as right, and the result keeps the note', () => {
  let round = startRound([typedAnswer('t1', ['Tschüss'])], 1, seededRandom(11))
  round = answerRound(round, 'Tschuess')

  const result = roundResult(round)

  expect(result.rightAtFirstTry).toBe(1)
  expect(result.questions[0]).toMatchObject({ correct: true, notes: ['umlaut-substitute'], accepted: 'Tschüss' })
})
