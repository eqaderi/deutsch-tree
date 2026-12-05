/**
 * The made question of a node check: from its second check on, one of the
 * three questions of a check is made from an example of the node ("hear and
 * type", "say it in German"). Which one a check asks, what the answer does
 * to the check, and what is left out when the learner cannot listen, reads
 * in simple German, or the node is recognise-only. The day and the
 * randomness are passed in.
 */
import { expect, test } from 'vitest'
import type { HeardExample, MadeQuestion, Question } from '../../src/content-model/index.ts'
import {
  type Answer,
  answerRound,
  applyAttempt,
  applySessionAnswer,
  askable,
  drawSession,
  emptyProgress,
  enterReview,
  hearAndChooseQuestions,
  hearAndTypeQuestions,
  isMade,
  type Progress,
  questionsDue,
  REVIEW_SETTINGS,
  reviewable,
  rightAnswer,
  roundEnded,
  roundQuestion,
  type Session,
  type SessionSource,
  sayItInGermanQuestions,
  sentencesUnderstoodByEar,
  sessionAsksByEar,
  sessionCanGoOn,
  startSession,
  thingsInReview,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { curriculum } from './curriculum.ts'
import { questions } from './questions.ts'
import { seededRandom } from './random.ts'

const DAY = 1000
const NODE = 'grammar-001'
const { gaps, firstStepWhenNotMissed, questionsPerCheck } = REVIEW_SETTINGS
const SOON = gaps[0] ?? 0
const LATER = gaps[firstStepWhenNotMissed] ?? 0

const NODES = curriculum(`A1 grammar ${NODE}`)
/** The pool of the node: q1 to q10, each with the right answer "right". */
const POOL = questions(10)

const audioOf = (text: string) =>
  ({
    key: `key of ${text}`,
    voice: 'thorsten',
    text,
    byVoice: { thorsten: `t ${text}`, kerstin: `k ${text}` },
  }) as const
const example = (de: string, en: string, fa: string): HeardExample => ({ de, en, fa, audio: audioOf(de) })

/** The examples of the node, and everything the pipeline makes of them. */
const EXAMPLES = [
  example('Ich wohne in Berlin.', 'I live in Berlin.', 'من در برلین زندگی می‌کنم.'),
  example('Wohnst du hier?', 'Do you live here?', 'تو این‌جا زندگی می‌کنی؟'),
  example('Er kommt aus Wien.', 'He comes from Vienna.', 'او اهل وین است.'),
  example('Wir lernen Deutsch.', 'We are learning German.', 'ما آلمانی یاد می‌گیریم.'),
]
const MADE: MadeQuestion[] = [
  ...hearAndChooseQuestions(EXAMPLES),
  ...hearAndTypeQuestions(EXAMPLES),
  ...sayItInGermanQuestions(EXAMPLES),
]

/** What a session gets of the node: by default everything can be asked. */
const source = ({
  listening = true,
  language = 'en' as const,
  recogniseOnly = false,
  made = MADE,
}: {
  listening?: boolean
  language?: 'en' | 'fa' | 'de'
  recogniseOnly?: boolean
  made?: MadeQuestion[]
} = {}): SessionSource => ({ pool: POOL, recogniseOnly, made: askable(made, { listening, language }) })

/** The node was done on `DAY`: its check is first due some days later. */
const done = (): Progress => enterReview(applyAttempt(emptyProgress(), NODE, { passed: true }), NODE, POOL, DAY)

const checkOf = (progress: Progress) => thingsInReview(progress).find((thing) => thing.kind === 'node-check')
const dueDay = (progress: Progress) => checkOf(progress)?.review.due ?? 0

function sessionOn(progress: Progress, day: number, from = source(), seed = 1): Session {
  const things = drawSession(reviewable(NODES, progress), day, seededRandom(seed))
  return startSession(things, { [NODE]: from }, seededRandom(seed + 1))
}

/** The answer that the learner gives to a question, right or wrong. */
function answerTo(question: Question, how: 'right' | 'wrong'): Answer {
  if (question.type === 'say-it-in-german') return how === 'right' ? 'had-it' : 'almost'
  return how === 'right' ? rightAnswer(question) : 'wrong'
}

/**
 * Plays the session of `day` to its end. `wrong` says which questions are
 * answered wrong the first time they are asked; every other answer is right.
 */
function played(
  progress: Progress,
  day: number,
  { from = source(), wrong = (_question: Question): boolean => false, seed = 1 } = {},
) {
  let session = sessionOn(progress, day, from, seed)
  let now = progress
  const met = new Set<string>()
  while (!roundEnded(session.round)) {
    const question = roundQuestion(session.round)?.question
    if (!question) throw new Error('the session asks nothing')
    const miss = !met.has(question.id) && wrong(question)
    met.add(question.id)
    session = { ...session, round: answerRound(session.round, answerTo(question, miss ? 'wrong' : 'right')) }
    now = applySessionAnswer(now, session, day)
  }
  return { progress: now, session }
}

/** The types of the questions that the check of a session asks, in their order. */
const typesOf = (session: Session) => session.round.questions.map((question) => question.type)
const madeOf = (session: Session) => session.round.questions.filter(isMade)

/** The node after its first check, which was passed, on the day of its second check. */
function beforeSecondCheck(from = source()) {
  const progress = played(done(), DAY + LATER, { from }).progress
  return { progress, day: dueDay(progress) }
}

test('the first check of a node asks three written questions, also when the node has made questions', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const session = sessionOn(done(), DAY + LATER, source(), seed)

    expect(session.round.questions).toHaveLength(questionsPerCheck)
    expect(madeOf(session)).toEqual([])
  }
})

test('from the second check on, one of the three questions is a made one', () => {
  let { progress, day } = beforeSecondCheck()

  for (const _check of [2, 3, 4, 5]) {
    const { progress: after, session } = played(progress, day)

    expect(session.asked.map((thing) => thing.kind)).toEqual(['node-check', 'node-check', 'node-check'])
    expect(session.round.questions).toHaveLength(questionsPerCheck)
    expect(madeOf(session)).toHaveLength(1)
    expect(MADE).toContainEqual(expect.objectContaining({ id: madeOf(session)[0]?.id }))
    // The other two are questions of the pool, and different ones.
    const written = session.round.questions.filter((question) => !isMade(question))
    expect(new Set(written.map((question) => question.id)).size).toBe(questionsPerCheck - 1)
    expect(written.every((question) => POOL.some((one) => one.id === question.id))).toBe(true)
    progress = after
    day = dueDay(progress)
  }
})

test('the second check comes with a made question also after a first check that was missed', () => {
  const missed = played(done(), DAY + LATER, { wrong: () => true }).progress
  expect(checkOf(missed)?.review).toMatchObject({ step: 0, last: 'miss' })

  // The three missed questions are due by themselves; the check asks two others and a made one.
  const session = sessionOn(missed, DAY + LATER + SOON)

  const ofCheck = session.round.questions.filter((_, place) => session.asked[place]?.kind === 'node-check')
  expect(ofCheck).toHaveLength(questionsPerCheck)
  expect(ofCheck.filter(isMade)).toHaveLength(1)
})

test('"hear and type" and "say it in German" take turns from check to check, with a sentence drawn anew each time', () => {
  let { progress, day } = beforeSecondCheck()
  const asked: string[] = []

  for (const _check of [2, 3, 4, 5]) {
    const { progress: after, session } = played(progress, day)
    asked.push(madeOf(session)[0]?.type ?? 'none')
    progress = after
    day = dueDay(progress)
  }

  expect(asked).toEqual(['hear-and-type', 'say-it-in-german', 'hear-and-type', 'say-it-in-german'])
  const { progress: second, day: secondDay } = beforeSecondCheck()
  const sentences = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => madeOf(sessionOn(second, secondDay, source(), seed))[0]?.id)
  expect(new Set(sentences).size).toBeGreaterThan(1)
})

test('with listening switched off a check asks no "hear and type": "say it in German" has every turn', () => {
  const quiet = source({ listening: false })
  let { progress, day } = beforeSecondCheck(quiet)

  for (const _check of [2, 3]) {
    const { progress: after, session } = played(progress, day, { from: quiet })
    expect(madeOf(session).map((question) => question.type)).toEqual(['say-it-in-german'])
    progress = after
    day = dueDay(progress)
  }
})

test('in simple German a check asks no "say it in German": "hear and type" has every turn', () => {
  const german = source({ language: 'de' })
  let { progress, day } = beforeSecondCheck(german)

  for (const _check of [2, 3]) {
    const { progress: after, session } = played(progress, day, { from: german })
    expect(madeOf(session).map((question) => question.type)).toEqual(['hear-and-type'])
    progress = after
    day = dueDay(progress)
  }
})

test('a check that can ask no made question asks three written ones', () => {
  for (const from of [
    source({ listening: false, language: 'de' }),
    source({ made: [] }),
    { pool: POOL, recogniseOnly: false },
  ]) {
    const { progress, day } = beforeSecondCheck(from)

    const session = sessionOn(progress, day, from)

    expect(session.round.questions).toHaveLength(questionsPerCheck)
    expect(madeOf(session)).toEqual([])
  }
})

test('a recognise-only node is asked by ear and by meaning only: its check hears a sentence and chooses its meaning', () => {
  // Also when its source held questions that ask to produce: a recognise-only node is never asked them.
  const recognise = source({ recogniseOnly: true })
  let { progress, day } = beforeSecondCheck(recognise)

  for (const _check of [2, 3, 4]) {
    const { progress: after, session } = played(progress, day, { from: recognise })
    expect(madeOf(session).map((question) => question.type)).toEqual(['hear-and-choose'])
    progress = after
    day = dueDay(progress)
  }
  // Where it cannot be heard, or has no translation to choose, nothing is made for it.
  for (const from of [
    source({ recogniseOnly: true, listening: false }),
    source({ recogniseOnly: true, language: 'de' }),
  ]) {
    expect(madeOf(sessionOn(progress, day, from))).toEqual([])
  }
})

test('a check with its made question right is one step on: "I had it" counts as right', () => {
  let { progress, day } = beforeSecondCheck()
  for (const type of ['hear-and-type', 'say-it-in-german']) {
    const before = checkOf(progress)?.review

    const { progress: after, session } = played(progress, day)

    expect(typesOf(session)).toContain(type)
    expect(checkOf(after)?.review).toMatchObject({ step: (before?.step ?? 0) + 1, last: 'right', lastOn: day })
    progress = after
    day = dueDay(progress)
  }
})

test('"almost" or "not yet" moves the check back to its first step, and so does a sentence typed wrong', () => {
  const second = beforeSecondCheck()
  const third = played(second.progress, second.day)
  const beforeThird = { progress: third.progress, day: dueDay(third.progress) }

  for (const [before, type, answer] of [
    [second, 'hear-and-type', 'ich wohne in wien'],
    [beforeThird, 'say-it-in-german', 'almost'],
    [beforeThird, 'say-it-in-german', 'not-yet'],
  ] as const) {
    let session = sessionOn(before.progress, before.day)
    let now = before.progress
    while (!roundEnded(session.round)) {
      const question = roundQuestion(session.round)?.question as Question
      const first = !session.round.answered.some((given) => given.place === session.round.queue[0])
      const given = question.type === type && first ? answer : answerTo(question, 'right')
      session = { ...session, round: answerRound(session.round, given) }
      now = applySessionAnswer(now, session, before.day)
    }

    expect(typesOf(session)).toContain(type)
    // The miss is asked once more in the session, as any miss of a session is.
    expect(session.round.answered).toHaveLength(questionsPerCheck + 1)
    expect(checkOf(now)?.review).toMatchObject({ step: 0, due: before.day + SOON, last: 'miss' })
    // A made question is in no pool: its miss is no missed question of the node, and no weak point.
    expect(weakPoints(now)).toEqual([])
    expect(questionsDue(reviewable(NODES, now), before.day + SOON)).toBe(questionsPerCheck)
  }
})

test('a made question does not count as an asked question of the pool', () => {
  const { progress, day } = beforeSecondCheck()

  const { progress: after, session } = played(progress, day)

  const written = session.round.questions.filter((question) => !isMade(question)).map((question) => question.id)
  const before = new Set(checkOf(progress)?.draws?.asked)
  expect(
    checkOf(after)
      ?.draws?.asked.filter((id) => !before.has(id))
      .sort(),
  ).toEqual(written.sort())
})

test('a sentence heard and typed right at the first try is a sentence understood by ear, once', () => {
  const { progress, day } = beforeSecondCheck()
  expect(sentencesUnderstoodByEar(progress)).toBe(0)

  const wrong = played(progress, day, { wrong: (question) => question.type === 'hear-and-type' })
  const right = played(progress, day)

  // Typed wrong, then right when it is asked once more: that was not the first try.
  expect(sentencesUnderstoodByEar(wrong.progress)).toBe(0)
  expect(sentencesUnderstoodByEar(right.progress)).toBe(1)
  const [typed] = madeOf(right.session)
  if (typed?.type !== 'hear-and-type') throw new Error('the second check asked no sentence to type')
  expect(right.progress.heard).toEqual([typed.sentence])
  // A sentence that was understood by ear before, in a round of the node, is the same sentence.
  const known = { ...progress, heard: [typed.sentence] }
  expect(sentencesUnderstoodByEar(played(known, day).progress)).toBe(1)
  // "Say it in German" is no listening: it counts no sentence.
  const next = played(right.progress, dueDay(right.progress))
  expect(typesOf(next.session)).toContain('say-it-in-german')
  expect(sentencesUnderstoodByEar(next.progress)).toBe(1)
})

test('a recognise-only node counts the sentence that its check heard and chose right', () => {
  const recognise = source({ recogniseOnly: true })
  const { progress, day } = beforeSecondCheck(recognise)

  expect(sentencesUnderstoodByEar(played(progress, day, { from: recognise }).progress)).toBe(1)
})

test('a session asks by ear only when one of its questions plays a recording: the switch for listening is for those sessions', () => {
  const first = done()
  const second = beforeSecondCheck()
  const third = played(second.progress, second.day)
  const thingsOn = (progress: Progress, day: number) => drawSession(reviewable(NODES, progress), day, seededRandom(1))

  // A first check asks what is written. The second hears and types; the third says it in German, and plays nothing.
  expect(sessionAsksByEar(thingsOn(first, DAY + LATER), { [NODE]: source() })).toBe(false)
  expect(sessionAsksByEar(thingsOn(second.progress, second.day), { [NODE]: source() })).toBe(true)
  expect(sessionAsksByEar(thingsOn(third.progress, dueDay(third.progress)), { [NODE]: source() })).toBe(false)
  // A node without a sentence short enough to type has nothing to hear in its checks.
  const untyped = source({ made: sayItInGermanQuestions(EXAMPLES) })
  expect(sessionAsksByEar(thingsOn(second.progress, second.day), { [NODE]: untyped })).toBe(false)
})

test('a session cannot go on once a question it still has to ask cannot be asked: no sentence is said in German in simple German', () => {
  const second = beforeSecondCheck()
  const third = played(second.progress, second.day)
  const typing = sessionOn(second.progress, second.day)
  const saying = sessionOn(third.progress, dueDay(third.progress))
  expect(madeOf(typing).map((question) => question.type)).toEqual(['hear-and-type'])
  expect(madeOf(saying).map((question) => question.type)).toEqual(['say-it-in-german'])

  // English and Persian ask the same questions: a change between them leaves the session as it is.
  expect(sessionCanGoOn(saying, { listening: true, language: 'fa' })).toBe(true)
  expect(sessionCanGoOn(saying, { listening: true, language: 'de' })).toBe(false)
  expect(sessionCanGoOn(typing, { listening: true, language: 'de' })).toBe(true)
  expect(sessionCanGoOn(typing, { listening: false, language: 'en' })).toBe(false)

  // What was answered is done with: only a question that is still to come stops the session.
  let answered = saying
  while (!roundEnded(answered.round)) {
    const question = roundQuestion(answered.round)?.question as Question
    answered = { ...answered, round: answerRound(answered.round, answerTo(question, 'right')) }
  }
  expect(sessionCanGoOn(answered, { listening: true, language: 'de' })).toBe(true)
})
