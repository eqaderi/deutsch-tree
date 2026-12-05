import { expect, test } from 'vitest'
import {
  answerRound,
  applyRound,
  type Checkpoint,
  checkpointRound,
  countedAnswers,
  drawCheckpoint,
  emptyProgress,
  roundEnded,
  roundQuestion,
  scoreCheckpoint,
} from '../../src/learning-engine/index.ts'
import { multipleChoice } from './questions.ts'
import { seededRandom } from './random.ts'

/** The day of every round here: these tests are not about days. */
const DAY = 1000

/** A checkpoint of two nodes, two questions of each, asked in turn. Every right answer is "right". */
function checkpoint(): Checkpoint {
  const ask = (nodeId: string, id: string) => ({ nodeId, question: multipleChoice(id, 'right', ['wrong']) })
  return {
    nodeIds: ['articles', 'verbs'],
    questions: [ask('verbs', 'q1'), ask('articles', 'q1'), ask('verbs', 'q2'), ask('articles', 'q2')],
  }
}

test('a checkpoint gives the check of each answer at once', () => {
  let round = checkpointRound(checkpoint())

  round = answerRound(round, 'wrong')
  expect(round.answered.at(-1)).toMatchObject({ place: 0, answer: 'wrong', correct: false })

  round = answerRound(round, 'right')
  expect(round.answered.at(-1)).toMatchObject({ place: 1, answer: 'right', correct: true })
})

test('a checkpoint repeats nothing: it asks its questions once, in their order, and ends after the last, whatever was answered', () => {
  const asked = drawCheckpoint(
    [
      {
        nodeId: 'n1',
        questions: Array.from({ length: 8 }, (_, index) => multipleChoice(`a${index}`, 'right', ['wrong'])),
      },
      {
        nodeId: 'n2',
        questions: Array.from({ length: 8 }, (_, index) => multipleChoice(`b${index}`, 'right', ['wrong'])),
      },
    ],
    seededRandom(12),
  )
  let round = checkpointRound(asked)
  const order: Array<string | undefined> = []

  for (let answers = 0; answers < 10; answers += 1) {
    expect(roundEnded(round)).toBe(false)
    order.push(roundQuestion(round)?.question.id)
    round = answerRound(round, 'wrong')
  }

  expect(roundEnded(round)).toBe(true)
  expect(order).toEqual(asked.questions.map(({ question }) => question.id))
})

test('the answers of a finished checkpoint are scored as before: the nodes with a wrong answer are reported', () => {
  const asked = checkpoint()
  let round = checkpointRound(asked)
  for (const answer of ['right', 'wrong', 'right', 'right']) round = answerRound(round, answer)

  const result = scoreCheckpoint(asked, countedAnswers(round))

  expect(result).toMatchObject({ total: 4, correct: 3 })
  expect(result.nodesToRevisit).toEqual([{ nodeId: 'articles', asked: 2, wrong: 1 }])
})

test('a checkpoint changes no progress: its round, ended with every answer right, marks nothing done', () => {
  let round = checkpointRound(checkpoint())
  while (!roundEnded(round)) round = answerRound(round, 'right')
  const progress = emptyProgress()

  expect(applyRound(progress, 'verbs', round, DAY)).toBe(progress)
  expect(applyRound(progress, 'articles', round, DAY)).toBe(progress)
})
