/**
 * A done conversation in review (spec #248): it comes back as a node check
 * of three questions made from three different lines: hear a line and
 * choose its meaning, hear a line and type it, read a line in the learner's
 * language and say it in German. What the check asks when a way cannot be
 * asked, what its answers do, "needs another look", and un-marking. The day
 * and the randomness are passed in.
 */
import { expect, test } from 'vitest'
import type { ConversationItem, HeardExample, MadeQuestion, Question } from '../../src/content-model/index.ts'
import {
  type Answer,
  type Asking,
  answerConversation,
  answerRound,
  applyConversation,
  applySessionAnswer,
  askable,
  conversationEnded,
  conversationQuestions,
  drawSession,
  emptyProgress,
  isDone,
  needsAnotherLook,
  type Progress,
  questionsDue,
  REVIEW_SETTINGS,
  reviewable,
  rightAnswer,
  roundEnded,
  roundQuestion,
  type Session,
  type SessionSource,
  sentencesUnderstoodByEar,
  sessionAsksByEar,
  sessionCanGoOn,
  startConversation,
  startSession,
  thingsInReview,
  unmarkDone,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { curriculum } from './curriculum.ts'
import { seededRandom } from './random.ts'

const DAY = 1000
const TALK = 'conversation-verbs'
const { gaps, gapAfterLastStep, firstStepWhenNotMissed } = REVIEW_SETTINGS
const SOON = gaps[0] ?? 0
const LATER = gaps[firstStepWhenNotMissed] ?? 0

const NODES = curriculum('A1 grammar grammar-001', `A1 conversation ${TALK}`)

/** A line as the compiled conversation holds it: said in its speaker's voice only. */
const line = (voice: 'mia' | 'klaus', de: string, en: string, fa: string): HeardExample => ({
  de,
  en,
  fa,
  audio: { key: `${voice} says ${de}`, voice, text: de },
})

/** The lines of the conversation: six, of which the third and the fifth have more than eight words. */
const LINES = [
  line(
    'mia',
    'Guten Morgen! Ich möchte ein Brot.',
    'Good morning! I would like a loaf of bread.',
    'صبح بخیر! یک نان می‌خواهم.',
  ),
  line(
    'klaus',
    'Gern. Möchten Sie noch etwas?',
    'Certainly. Would you like anything else?',
    'حتماً. چیز دیگری هم می‌خواهید؟',
  ),
  line(
    'mia',
    'Ja, ich nehme auch noch zwei Brötchen und einen Kuchen.',
    'Yes, I will also take two rolls and a cake.',
    'بله، دو نان کوچک و یک کیک هم برمی‌دارم.',
  ),
  line('klaus', 'Das macht sechs Euro.', 'That is six euros.', 'می‌شود شش یورو.'),
  line(
    'mia',
    'Hier sind zehn Euro, ich habe es leider nicht kleiner.',
    'Here are ten euros, sadly I have nothing smaller.',
    'این ده یورو است، متأسفانه خردتر ندارم.',
  ),
  line('klaus', 'Danke und einen schönen Tag!', 'Thank you and have a nice day!', 'ممنون و روز خوبی داشته باشید!'),
]
/** Everything the pipeline makes of them. */
const MADE = conversationQuestions(LINES)

/** A conversation whose every line is too long to type by ear. */
const LONG_LINES = LINES.map((one, place) =>
  line(
    one.audio.voice === 'mia' ? 'mia' : 'klaus',
    `${one.de} Das ist heute Satz Nummer ${place + 1} von uns.`,
    one.en,
    one.fa,
  ),
)

/** What a session gets of the conversation: by default everything can be asked. */
const source = ({
  listening = true,
  language = 'en' as const,
  made = MADE,
}: {
  listening?: boolean
  language?: 'en' | 'fa' | 'de'
  made?: MadeQuestion[]
} = {}): SessionSource => ({
  pool: [],
  recogniseOnly: false,
  conversation: true,
  made: askable(made, { listening, language }),
})

/** One item about the talk: a statement that is right. */
const ITEM: ConversationItem = {
  id: 'i1',
  type: 'richtig-falsch',
  prompt: { en: ['Statement'], fa: ['Statement'], de: ['Statement'] },
  answer: true,
  line: 0,
  explanation: { en: ['Because.'], fa: ['چون.'], de: ['Darum.'] },
}

/** The items of the conversation, answered to their end. */
function ended() {
  const run = answerConversation(startConversation([ITEM], seededRandom(1)), true)
  expect(conversationEnded(run)).toBe(true)
  return run
}

/** The conversation was done on `DAY`. */
const done = (): Progress => applyConversation(emptyProgress(), TALK, ended(), DAY)

const checkOf = (progress: Progress) => thingsInReview(progress).find((thing) => thing.kind === 'node-check')
const dueDay = (progress: Progress) => checkOf(progress)?.review.due ?? 0

function sessionOn(progress: Progress, day: number, from = source(), seed = 1): Session {
  const things = drawSession(reviewable(NODES, progress), day, seededRandom(seed))
  return startSession(things, { [TALK]: from }, seededRandom(seed + 1))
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

/** The types of the questions that a session asks, in their order, and the lines they were made from. */
const typesOf = (session: Session) => session.round.questions.map((question) => question.type)
const linesOf = (session: Session) => session.round.questions.map((question) => 'line' in question && question.line)

// --- Entering review ---

test('a conversation that becomes done enters review as a node check, first due after the gap of a thing that was not missed', () => {
  const progress = done()

  expect(isDone(progress, TALK)).toBe(true)
  expect(thingsInReview(progress)).toMatchObject([
    { nodeId: TALK, kind: 'node-check', review: { step: firstStepWhenNotMissed, due: DAY + LATER } },
  ])
  // An item of the talk is no question of review: nothing else is saved, and nothing is a weak point.
  expect(weakPoints(progress)).toEqual([])
  expect(questionsDue(reviewable(NODES, progress), DAY + LATER - 1)).toBe(0)
  expect(questionsDue(reviewable(NODES, progress), DAY + LATER)).toBe(REVIEW_SETTINGS.questionsPerCheck)
})

test('a conversation whose items are not all answered right is not in review', () => {
  const open = startConversation([ITEM], seededRandom(1))

  expect(thingsInReview(applyConversation(emptyProgress(), TALK, open, DAY))).toEqual([])
  expect(thingsInReview(applyConversation(emptyProgress(), TALK, answerConversation(open, false), DAY))).toEqual([])
})

test('a done conversation that is answered once more keeps its check where it stands', () => {
  const again = applyConversation(done(), TALK, ended(), DAY + 2)

  expect(checkOf(again)?.review).toEqual(checkOf(done())?.review)
})

// --- What the check asks ---

test('the check asks three questions made from three different lines: hear and choose, hear and type, say it in German', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const session = sessionOn(done(), DAY + LATER, source(), seed)

    expect(session.asked.map((thing) => thing.kind)).toEqual(['node-check', 'node-check', 'node-check'])
    expect(typesOf(session)).toEqual(['hear-and-choose', 'hear-and-type', 'say-it-in-german'])
    expect(new Set(linesOf(session)).size).toBe(3)
    // Each is one of the questions that the pipeline made of the lines, and nothing is taken out of review.
    for (const question of session.round.questions) {
      expect(MADE).toContainEqual(expect.objectContaining({ id: question.id, type: question.type }))
    }
    expect(session.gone).toEqual([])
  }
})

test('the first check asks them already, and the lines are drawn anew each time', () => {
  const lines = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) =>
    linesOf(sessionOn(done(), DAY + LATER, source(), seed)).join(' '),
  )

  expect(new Set(lines).size).toBeGreaterThan(1)
})

test('the line to type is one of eight words at most', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const typed = sessionOn(done(), DAY + LATER, source(), seed).round.questions[1]

    // The third and the fifth line are longer.
    expect([0, 1, 3, 5]).toContain(typed && 'line' in typed && typed.line)
  }
})

test('a question of the check plays the recording of its line, in the voice of its speaker', () => {
  const session = sessionOn(done(), DAY + LATER)

  for (const question of session.round.questions) {
    if (!('line' in question) || question.line === undefined) throw new Error('a question names no line')
    expect(question.audio).toEqual(LINES[question.line]?.audio)
    // Not a file in each voice a learner may choose: the speaker's file, whatever the learner chose.
    expect(question.audio.byVoice).toBeUndefined()
  }
})

test('when no line is short enough to type, the check asks a second "hear and choose", of another line', () => {
  const long = source({ made: conversationQuestions(LONG_LINES) })

  for (const seed of [1, 2, 3, 4, 5]) {
    const session = sessionOn(done(), DAY + LATER, long, seed)

    expect(typesOf(session)).toEqual(['hear-and-choose', 'hear-and-choose', 'say-it-in-german'])
    expect(new Set(linesOf(session)).size).toBe(3)
  }
})

// --- What the answers do ---

test('all three right moves the check one step on, check after check, up to the gap after the last step', () => {
  let progress = done()
  let day = DAY + LATER
  const dueAfter: number[] = []

  for (const _check of [1, 2, 3, 4, 5]) {
    progress = played(progress, day).progress
    dueAfter.push(dueDay(progress) - day)
    day = dueDay(progress)
  }

  // Entered at the step of a thing that was not missed; each passed check is asked again after the next gap.
  expect(dueAfter.slice(0, 3)).toEqual(gaps.slice(firstStepWhenNotMissed + 1, firstStepWhenNotMissed + 4))
  expect(dueAfter.at(-1)).toBe(gapAfterLastStep)
  expect(checkOf(progress)?.review).toMatchObject({ last: 'right' })
})

test('any miss moves the check back to the first step, at once, and it is due the next day', () => {
  for (const way of ['hear-and-choose', 'hear-and-type', 'say-it-in-german']) {
    const { progress } = played(done(), DAY + LATER, { wrong: (question) => question.type === way })

    expect(checkOf(progress)?.review).toEqual({ step: 0, due: DAY + LATER + SOON, last: 'miss', lastOn: DAY + LATER })
    expect(isDone(progress, TALK)).toBe(true)
  }
})

test('a missed line comes back once in its session, and is no missed question of the conversation', () => {
  const { progress, session } = played(done(), DAY + LATER, { wrong: (question) => question.type === 'hear-and-type' })

  // Three questions, and the one that was missed once more.
  expect(session.round.answered).toHaveLength(4)
  expect(thingsInReview(progress).map((thing) => thing.kind)).toEqual(['node-check'])
  expect(weakPoints(progress)).toEqual([])
})

test('"almost" and "not yet" are misses of the line to say in German', () => {
  const { progress } = played(done(), DAY + LATER, { wrong: (question) => question.type === 'say-it-in-german' })

  expect(checkOf(progress)?.review).toMatchObject({ step: 0, last: 'miss' })
})

test('a check that is left before its last answer stays due, and a line heard and answered right counts as understood by ear', () => {
  let session = sessionOn(done(), DAY + LATER)
  let progress = done()
  for (const _answer of [1, 2]) {
    const question = roundQuestion(session.round)?.question
    if (!question) throw new Error('the session asks nothing')
    session = { ...session, round: answerRound(session.round, answerTo(question, 'right')) }
    progress = applySessionAnswer(progress, session, DAY + LATER)
  }

  expect(checkOf(progress)?.review).toEqual(checkOf(done())?.review)
  expect(questionsDue(reviewable(NODES, progress), DAY + LATER)).toBe(REVIEW_SETTINGS.questionsPerCheck)
  // Two different lines, one chosen by ear and one typed by ear.
  expect(sentencesUnderstoodByEar(progress)).toBe(2)
})

// --- "Needs another look" ---

test('two checks in a row with a miss mark the conversation "needs another look"; it stays done', () => {
  const once = played(done(), DAY + LATER, { wrong: (question) => question.type === 'hear-and-choose' }).progress
  expect(needsAnotherLook(once, TALK)).toBe(false)

  const twice = played(once, dueDay(once), { wrong: (question) => question.type === 'say-it-in-german' }).progress

  expect(needsAnotherLook(twice, TALK)).toBe(true)
  expect(isDone(twice, TALK)).toBe(true)
})

test('a passed check between two missed ones starts the count again', () => {
  const missed = played(done(), DAY + LATER, { wrong: () => true }).progress
  const passed = played(missed, dueDay(missed)).progress
  const missedAgain = played(passed, dueDay(passed), { wrong: () => true }).progress

  expect(needsAnotherLook(missedAgain, TALK)).toBe(false)
})

/** The conversation after two checks in a row with a miss. */
function markedForAnotherLook(): Progress {
  const once = played(done(), DAY + LATER, { wrong: () => true }).progress
  const twice = played(once, dueDay(once), { wrong: () => true }).progress
  expect(needsAnotherLook(twice, TALK)).toBe(true)
  return twice
}

test('passing its next check takes the mark away', () => {
  const marked = markedForAnotherLook()

  const passed = played(marked, dueDay(marked)).progress

  expect(needsAnotherLook(passed, TALK)).toBe(false)
})

test('answering the items of the conversation once more takes the mark away, and leaves the check where it stands', () => {
  const marked = markedForAnotherLook()

  const heardAgain = applyConversation(marked, TALK, ended(), dueDay(marked))

  expect(needsAnotherLook(heardAgain, TALK)).toBe(false)
  expect(checkOf(heardAgain)?.review).toEqual(checkOf(marked)?.review)
})

// --- Un-marking ---

test('un-marking the conversation takes it out of review, with its mark; done again, it enters anew', () => {
  const marked = markedForAnotherLook()

  const unmarked = unmarkDone(marked, TALK)

  expect(isDone(unmarked, TALK)).toBe(false)
  expect(thingsInReview(unmarked)).toEqual([])
  expect(needsAnotherLook(unmarked, TALK)).toBe(false)

  const again = applyConversation(unmarked, TALK, ended(), DAY + 50)
  expect(checkOf(again)?.review).toEqual({ step: firstStepWhenNotMissed, due: DAY + 50 + LATER })
  expect(needsAnotherLook(again, TALK)).toBe(false)
})

test('an answer to a check whose conversation was un-marked in the meantime changes no review', () => {
  let session = sessionOn(done(), DAY + LATER)
  const unmarked = unmarkDone(done(), TALK)
  const question = roundQuestion(session.round)?.question
  if (!question) throw new Error('the session asks nothing')
  session = { ...session, round: answerRound(session.round, answerTo(question, 'wrong')) }

  expect(applySessionAnswer(unmarked, session, DAY + LATER).review).toEqual({})
})

// --- What cannot be asked ---

test('in simple German, which has no translation, the check asks only the line to type', () => {
  const inGerman = source({ language: 'de' })

  for (const seed of [1, 2, 3, 4, 5]) {
    const session = sessionOn(done(), DAY + LATER, inGerman, seed)

    expect(typesOf(session)).toEqual(['hear-and-type'])
    expect(session.gone).toEqual([])
  }
  // That one answer decides the check.
  const passed = played(done(), DAY + LATER, { from: inGerman }).progress
  expect(checkOf(passed)?.review).toMatchObject({ step: firstStepWhenNotMissed + 1, last: 'right' })
  const missed = played(done(), DAY + LATER, { from: inGerman, wrong: () => true }).progress
  expect(checkOf(missed)?.review).toMatchObject({ step: 0, last: 'miss' })
})

test('with listening switched off the check asks only what needs no sound: the line to say in German', () => {
  const quiet = source({ listening: false })

  for (const seed of [1, 2, 3, 4, 5]) {
    const session = sessionOn(done(), DAY + LATER, quiet, seed)

    expect(typesOf(session)).toEqual(['say-it-in-german'])
    expect(session.gone).toEqual([])
  }
  const passed = played(done(), DAY + LATER, { from: quiet }).progress
  expect(checkOf(passed)?.review).toMatchObject({ step: firstStepWhenNotMissed + 1, last: 'right' })
  // A session that plays nothing has no use for the listening switch, but would have with listening on.
  const things = drawSession(reviewable(NODES, done()), DAY + LATER, seededRandom(1))
  expect(sessionAsksByEar(things, { [TALK]: quiet })).toBe(false)
  expect(sessionAsksByEar(things, { [TALK]: source() })).toBe(true)
})

test('a session that is given a check of which nothing can be asked asks nothing of it, and takes nothing out of review', () => {
  // Simple German with listening switched off, and simple German with no line short enough to type.
  const silentGerman = source({ language: 'de', listening: false })
  const longGerman = source({ language: 'de', made: conversationQuestions(LONG_LINES) })

  for (const from of [silentGerman, longGerman]) {
    const session = sessionOn(done(), DAY + LATER, from)

    expect(session.round.questions).toEqual([])
    expect(session.gone).toEqual([])
    expect(roundEnded(session.round)).toBe(true)
  }
})

/** The curriculum as the index has it: the conversation says whether one of its lines can be typed. */
const nodesWith = (lineToType: boolean) => NODES.map((node) => (node.id === TALK ? { ...node, lineToType } : node))
/** The short lines of `LINES` can be typed; of `LONG_LINES` none can. */
const WITH_SHORT_LINES = { lines: LINES, nodes: nodesWith(true) }
const WITH_LONG_LINES = { lines: LONG_LINES, nodes: nodesWith(false) }

/**
 * The check of the done conversation on the day it is due, for one way of
 * asking: what the tree and the page count as due, how many things a
 * session draws, and what the session then asks.
 */
function asThingsStand(asking: Asking, { lines, nodes } = WITH_SHORT_LINES) {
  const inReview = reviewable(nodes, done(), asking)
  const things = drawSession(inReview, DAY + LATER, seededRandom(1))
  const from = source({ ...asking, made: conversationQuestions(lines) })
  return {
    due: questionsDue(inReview, DAY + LATER),
    drawn: things.length,
    asked: typesOf(startSession(things, { [TALK]: from }, seededRandom(2))),
  }
}

const NOTHING = { due: 0, drawn: 0, asked: [] }
const { questionsPerCheck } = REVIEW_SETTINGS

test('in simple German a conversation with no line short enough to type is neither counted as due nor drawn; in another language it is due again', () => {
  expect(asThingsStand({ listening: true, language: 'de' }, WITH_LONG_LINES)).toEqual(NOTHING)

  // The check is not lost: with a translation to show, it is asked.
  for (const language of ['en', 'fa'] as const) {
    expect(asThingsStand({ listening: true, language }, WITH_LONG_LINES)).toEqual({
      due: questionsPerCheck,
      drawn: 1,
      asked: ['hear-and-choose', 'hear-and-choose', 'say-it-in-german'],
    })
  }
  expect(thingsInReview(done()).map((thing) => thing.kind)).toEqual(['node-check'])
})

test('in simple German with listening switched off the check is neither counted as due nor drawn; switched on, it is due again', () => {
  expect(asThingsStand({ listening: false, language: 'de' })).toEqual(NOTHING)

  expect(asThingsStand({ listening: true, language: 'de' })).toEqual({
    due: questionsPerCheck,
    drawn: 1,
    asked: ['hear-and-type'],
  })
})

test('with listening switched off in another language the check is counted, drawn and asked: the line to say in German', () => {
  for (const language of ['en', 'fa'] as const) {
    expect(asThingsStand({ listening: false, language })).toEqual({
      due: questionsPerCheck,
      drawn: 1,
      asked: ['say-it-in-german'],
    })
  }
})

test('for every way of asking, what is counted as due is drawn and asked, and no session asks nothing', () => {
  for (const conversation of [WITH_SHORT_LINES, WITH_LONG_LINES]) {
    for (const language of ['en', 'fa', 'de'] as const) {
      for (const listening of [true, false]) {
        const { due, drawn, asked } = asThingsStand({ listening, language }, conversation)
        const way = `${language}, listening ${listening ? 'on' : 'off'}, ${conversation.lines === LINES ? 'short' : 'long'} lines`

        expect(due > 0, way).toBe(drawn > 0)
        expect(drawn > 0, way).toBe(asked.length > 0)
      }
    }
  }
})

test('a conversation of which the index does not say whether a line can be typed is taken to have one', () => {
  // The curriculum of a test, or an index compiled before it said so.
  const inReview = (asking: Asking) => reviewable(NODES, done(), asking).map((thing) => thing.kind)

  expect(inReview({ listening: true, language: 'de' })).toEqual(['node-check'])
  expect(inReview({ listening: false, language: 'en' })).toEqual(['node-check'])
  expect(inReview({ listening: false, language: 'de' })).toEqual([])
})

test('beside what can be asked, a check of which nothing can be asked is left out; without a way of asking, everything in review is given', () => {
  // A grammar node with a missed question, due beside the check of the conversation.
  const progress: Progress = {
    ...done(),
    review: {
      ...done().review,
      'grammar-001': { questions: { q1: { step: 0, due: DAY, last: 'miss', lastOn: DAY - 1 } } },
    },
  }
  const kinds = (asking?: Asking) => reviewable(NODES, progress, asking).map((thing) => `${thing.nodeId} ${thing.kind}`)

  expect(kinds({ listening: false, language: 'de' })).toEqual(['grammar-001 missed-question'])
  // Any other way, one of its three questions can be asked.
  const both = [`${TALK} node-check`, 'grammar-001 missed-question']
  expect(kinds({ listening: true, language: 'de' })).toEqual(both)
  expect(kinds({ listening: false, language: 'en' })).toEqual(both)
  expect(kinds({ listening: false, language: 'fa' })).toEqual(both)
  // What is in review does not change with the way of asking: the check is saved, and counted again when it can be asked.
  expect(kinds()).toEqual(both)
})

test('a session that began in English cannot go on in simple German while a line still needs its translation', () => {
  let session = sessionOn(done(), DAY + LATER)
  expect(sessionCanGoOn(session, { listening: true, language: 'fa' })).toBe(true)
  expect(sessionCanGoOn(session, { listening: true, language: 'de' })).toBe(false)

  // Drawn again in simple German, the check that was not decided asks its line to type.
  const question = roundQuestion(session.round)?.question
  if (!question) throw new Error('the session asks nothing')
  session = { ...session, round: answerRound(session.round, answerTo(question, 'right')) }
  const progress = applySessionAnswer(done(), session, DAY + LATER)
  expect(typesOf(sessionOn(progress, DAY + LATER, source({ language: 'de' })))).toEqual(['hear-and-type'])
})
