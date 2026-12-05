/**
 * Word review with listening: a word in review is asked by its meaning, by
 * ear and into German in turn, in a session of today's practice. The day and
 * the randomness are passed in.
 */
import { expect, test } from 'vitest'
import type { HeardWord, Question, VocabularyWord } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyRound,
  applySessionAnswer,
  askable,
  drawSession,
  emptyProgress,
  hearAWordQuestions,
  type Progress,
  REVIEW_SETTINGS,
  type Round,
  reviewable,
  rightAnswer,
  roundEnded,
  roundQuestion,
  type Session,
  type SessionSource,
  startSession,
  thingsInReview,
  vocabularyPool,
} from '../../src/learning-engine/index.ts'
import { curriculum } from './curriculum.ts'
import { seededRandom } from './random.ts'
import { GROSS, KOCHEN, WOHNEN } from './words.ts'

const DAY = 1000
const NODE = 'vocabulary-verbs'
const NODES = curriculum(`A1 vocabulary ${NODE}`)
const SOON = REVIEW_SETTINGS.gaps[0] ?? 0

const heard = (word: VocabularyWord): HeardWord => {
  const audio = (text: string) => ({ key: `key of ${text}`, voice: 'thorsten', text }) as const
  return { ...word, audio: audio(word.word), example: { ...word.example, audio: audio(word.example.de) } }
}
const WORDS = [WOHNEN, KOCHEN, GROSS].map(heard)
const POOL = vocabularyPool(WORDS)
const MADE = hearAWordQuestions(WORDS)

/** The node as a session knows it: with its made questions, as far as they can be asked now. */
const source = (how: { listening?: boolean; recogniseOnly?: boolean } = {}): Record<string, SessionSource> => ({
  [NODE]: {
    pool: POOL,
    recogniseOnly: how.recogniseOnly ?? false,
    made: askable(MADE, { listening: how.listening ?? true, language: 'fa' }),
  },
})

/** Progress after the round of the node ended on `day`, with each of `missed` typed wrong once. */
function done(day: number, missed: string[] = []): Progress {
  const asked = POOL.filter((question) => question.type === 'word-for-meaning')
  let round: Round = { of: 'node', questions: asked, queue: asked.map((_, place) => place), answered: [] }
  while (!roundEnded(round)) {
    const question = roundQuestion(round)?.question as Question
    const again = round.answered.some((given) => round.questions[given.place] === question)
    const miss = 'word' in question && missed.includes(question.word) && !again
    round = answerRound(round, miss ? 'falsch' : rightAnswer(question))
  }
  return applyRound(emptyProgress(), NODE, round, day, POOL)
}

function sessionOn(progress: Progress, day: number, sources: Record<string, SessionSource>): Session {
  return startSession(drawSession(reviewable(NODES, progress), day, seededRandom(1)), sources, seededRandom(2))
}

/** The session of `day` with every question answered as `how` says. Gives the progress after it. */
function take(progress: Progress, day: number, sources: Record<string, SessionSource>, how = (_: Question) => true) {
  let session = sessionOn(progress, day, sources)
  let now = progress
  while (!roundEnded(session.round)) {
    const question = roundQuestion(session.round)?.question as Question
    const first = !session.round.answered.some((given) => session.round.questions[given.place] === question)
    const given = how(question) || !first ? rightAnswer(question) : 'falsch'
    session = { ...session, round: answerRound(session.round, given) }
    now = applySessionAnswer(now, session, day)
  }
  return now
}

/** How `word` is asked on each of the days it is due, while every answer is right: the types of its questions. */
function waysOf(word: string, sources: Record<string, SessionSource>, times: number, progress = done(DAY)): string[] {
  const ways: string[] = []
  let now = progress
  for (let day = DAY; ways.length < times && day < DAY + 2000; day += 1) {
    const asked = sessionOn(now, day, sources).round.questions.find(
      (question) => 'word' in question && question.word === word,
    )
    if (asked) ways.push(asked.type)
    now = take(now, day, sources)
  }
  return ways
}

test('a word in review is asked by its meaning, by ear and into German in turn', () => {
  expect(waysOf('wohnen', source(), 5)).toEqual([
    'meaning-of-word',
    'hear-a-word',
    'word-for-meaning',
    'meaning-of-word',
    'hear-a-word',
  ])
})

test('the word heard in review is the made question of that word, with its recording', () => {
  // The second time a word is due, it is asked by ear.
  let progress = done(DAY)
  let day = DAY
  let asked: Question | undefined
  for (; day < DAY + 100 && asked?.type !== 'hear-a-word'; day += 1) {
    asked = sessionOn(progress, day, source()).round.questions.find(
      (question) => 'word' in question && question.word === 'kochen',
    )
    if (asked?.type !== 'hear-a-word') progress = take(progress, day, source())
  }

  const made = MADE.find((question) => question.word === 'kochen')
  expect(asked).toMatchObject({ id: made?.id, type: 'hear-a-word', audio: made?.audio, answer: 'kochen' })
})

test('a word that was missed still comes back into German', () => {
  const progress = done(DAY, ['wohnen'])

  const session = sessionOn(progress, DAY + SOON, source())

  expect(session.round.questions).toHaveLength(1)
  expect(session.round.questions[0]).toMatchObject({ type: 'word-for-meaning', word: 'wohnen' })
})

test('a miss by ear is a miss of the word: it goes back to the first step and is due the next day', () => {
  let progress = done(DAY)
  // Every answer right until a word is asked by ear; that one is missed.
  let day = DAY
  for (; day < DAY + 100; day += 1) {
    const byEar = sessionOn(progress, day, source()).round.questions.some((question) => question.type === 'hear-a-word')
    if (byEar) break
    progress = take(progress, day, source())
  }

  progress = take(progress, day, source(), (question) => question.type !== 'hear-a-word')

  const missed = thingsInReview(progress).filter((thing) => thing.review.last === 'miss')
  expect(missed.length).toBeGreaterThan(0)
  for (const thing of missed) {
    expect(thing).toMatchObject({ nodeId: NODE, kind: 'word', review: { step: 0, due: day + SOON, lastOn: day } })
  }
  // The next day each of them is asked into German.
  const next = sessionOn(progress, day + SOON, source())
  expect(next.round.questions.map((question) => question.type)).toEqual(missed.map(() => 'word-for-meaning'))
})

test('a recognise-only node is asked by its meaning and by ear, and still never into German', () => {
  const ways = waysOf('wohnen', source({ recogniseOnly: true }), 6, done(DAY, ['wohnen']))

  expect(new Set(ways)).toEqual(new Set(['meaning-of-word', 'hear-a-word']))
  expect(ways.slice(0, 4)).toEqual(['hear-a-word', 'meaning-of-word', 'hear-a-word', 'meaning-of-word'])
})

test('with listening switched off a word is asked by its meaning and into German in turn, as before', () => {
  expect(waysOf('wohnen', source({ listening: false }), 4)).toEqual([
    'meaning-of-word',
    'word-for-meaning',
    'meaning-of-word',
    'word-for-meaning',
  ])
  // A node whose made questions the session was not given is asked the same way.
  expect(waysOf('wohnen', { [NODE]: { pool: POOL, recogniseOnly: false } }, 2)).toEqual([
    'meaning-of-word',
    'word-for-meaning',
  ])
})
