/**
 * The items of a conversation (spec #248): one at a time, each answer
 * checked at once, a missed item asked again, last, until every item has
 * been answered right. That end marks the conversation done.
 */
import { expect, test } from 'vitest'
import type { ConversationChoice, ConversationItem, ConversationStatement } from '../../src/content-model/index.ts'
import {
  answerConversation,
  applyConversation,
  type ConversationRun,
  conversationEnded,
  conversationItem,
  conversationItemAnswered,
  conversationResult,
  conversationToOffer,
  emptyProgress,
  givesToCheckpoint,
  isDone,
  keptConversation,
  lastDays,
  nodeState,
  startConversation,
  thingsInReview,
  unmarkDone,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { seededRandom } from './random.ts'

const explanation = { en: ['Because.'], fa: ['چون.'], de: ['Darum.'] }
const text = (words: string) => ({ en: [words], fa: [words], de: [words] })

/** A statement about the talk, right or wrong as `answer` says. */
function statement(id: string, answer: boolean): ConversationStatement {
  return { id, type: 'richtig-falsch', prompt: text(`Statement ${id}`), answer, line: 0, explanation }
}

/** A question about the talk whose right option is "right of <id>", the first of three as it is written. */
function choice(id: string): ConversationChoice {
  const options = [`right of ${id}`, `wrong of ${id}`, `other of ${id}`].map(text)
  return { id, type: 'multiple-choice', prompt: text(`Question ${id}`), options, answer: 0, line: 0, explanation }
}

/** The items of an A1 conversation: four, the second one a choice. */
const ITEMS: ConversationItem[] = [statement('i1', true), choice('i2'), statement('i3', false), statement('i4', false)]

/** The id of the item that the conversation asks now. */
const asked = (run: ConversationRun) => conversationItem(run)?.item.id

/** What the talk makes of each statement of `ITEMS`: the answer key, written out. */
const KEY: Record<string, boolean> = { i1: true, i3: false, i4: false }

/** The place of the option of a choice that reads `words`, as the conversation asks the choice now. */
function placeOf(run: ConversationRun, words: string): number {
  const item = conversationItem(run)?.item
  const place = item?.type === 'multiple-choice' ? item.options.findIndex((option) => option.en[0] === words) : -1
  if (place < 0) throw new Error(`the conversation does not offer "${words}" now`)
  return place
}

/** The right answer to the item that the conversation asks now: from the key, or the option that reads "right of …". */
function right(run: ConversationRun): boolean | number {
  const item = conversationItem(run)?.item
  if (!item) throw new Error('the conversation asks nothing now')
  return item.type === 'multiple-choice' ? placeOf(run, `right of ${item.id}`) : (KEY[item.id] as boolean)
}

/** A wrong answer to the item that the conversation asks now. */
function wrong(run: ConversationRun): boolean | number {
  const item = conversationItem(run)?.item
  if (!item) throw new Error('the conversation asks nothing now')
  return item.type === 'multiple-choice' ? placeOf(run, `wrong of ${item.id}`) : !KEY[item.id]
}

/** The run after each of these answers, given in turn to the item asked then. */
function answering(run: ConversationRun, ...answers: Array<'right' | 'wrong'>): ConversationRun {
  return answers.reduce((now, answer) => answerConversation(now, answer === 'right' ? right(now) : wrong(now)), run)
}

test('a conversation asks its items one at a time, in the order they are written', () => {
  let run = startConversation(ITEMS, seededRandom(1))
  const order: Array<string | undefined> = []
  while (asked(run) !== undefined) {
    order.push(asked(run))
    run = answerConversation(run, right(run))
  }

  expect(order).toEqual(['i1', 'i2', 'i3', 'i4'])
})

test('a missed item comes back last, after every item that was still to come', () => {
  const run = answering(startConversation(ITEMS, seededRandom(2)), 'wrong')

  expect(run.answered.at(-1)).toMatchObject({ place: 0, correct: false })
  expect(run.queue).toEqual([1, 2, 3, 0])
  expect(conversationItem(run)).toMatchObject({ place: 1, again: false })
  expect(conversationItem(answering(run, 'right', 'right', 'right'))).toMatchObject({ place: 0, again: true })
})

test('a missed item is asked until it is answered right', () => {
  let run = answering(startConversation(ITEMS, seededRandom(3)), 'right', 'right', 'right')
  for (let asking = 0; asking < 5; asking += 1) {
    expect(asked(run)).toBe('i4')
    run = answering(run, 'wrong')
  }

  expect(conversationEnded(run)).toBe(false)
  expect(conversationEnded(answering(run, 'right'))).toBe(true)
})

test('two missed items come back in the order they were missed', () => {
  const run = answering(startConversation(ITEMS, seededRandom(4)), 'wrong', 'right', 'wrong', 'right')

  expect(run.queue).toEqual([0, 2])
})

test('a conversation has ended only when every item has been answered right', () => {
  const run = startConversation(ITEMS, seededRandom(5))

  expect(conversationEnded(run)).toBe(false)
  expect(conversationEnded(answering(run, 'right', 'right', 'right'))).toBe(false)
  // Four answers, one of them wrong: the missed item is still to be answered right.
  expect(conversationEnded(answering(run, 'right', 'wrong', 'right', 'right'))).toBe(false)
  expect(conversationEnded(answering(run, 'right', 'wrong', 'right', 'right', 'right'))).toBe(true)
  expect(conversationEnded(answering(run, 'right', 'right', 'right', 'right'))).toBe(true)
})

test('no answer is a wrong answer', () => {
  const run = answerConversation(startConversation(ITEMS, seededRandom(6)), undefined)

  expect(run.answered).toEqual([{ place: 0, answer: undefined, correct: false }])
  expect(run.queue.at(-1)).toBe(0)
})

test('a conversation that has ended takes no more answers', () => {
  const ended = answering(startConversation(ITEMS, seededRandom(7)), 'right', 'right', 'right', 'right')

  expect(conversationItem(ended)).toBeUndefined()
  expect(answerConversation(ended, true)).toBe(ended)
})

test('the result says how many items were right at the first try, whatever was answered when they came back', () => {
  const start = startConversation(ITEMS, seededRandom(8))

  expect(conversationResult(answering(start, 'right', 'right', 'right', 'right'))).toMatchObject({
    total: 4,
    rightAtFirstTry: 4,
  })
  // The second and the fourth item are missed; the fourth is missed once more when it comes back.
  const ended = answering(start, 'right', 'wrong', 'right', 'wrong', 'right', 'wrong', 'right')
  expect(conversationEnded(ended)).toBe(true)
  expect(conversationResult(ended)).toMatchObject({ total: 4, rightAtFirstTry: 2 })
  // Item by item, it is the first answer that counts: the run holds every answer in the order given.
  const first = (place: number) => ended.answered.find((given) => given.place === place)?.correct
  expect(ended.items.map((item, place) => [item.id, first(place)])).toEqual([
    ['i1', true],
    ['i2', false],
    ['i3', true],
    ['i4', false],
  ])
})

test('the options of a choice are asked in a drawn order, and the same option stays the right one', () => {
  const places = new Set<number>()
  for (let seed = 1; seed <= 20; seed += 1) {
    // The choice is the second item.
    const run = answering(startConversation(ITEMS, seededRandom(seed)), 'right')
    const item = conversationItem(run)?.item
    expect(item?.type === 'multiple-choice' && item.options.map((option) => option.en[0]).sort()).toEqual([
      'other of i2',
      'right of i2',
      'wrong of i2',
    ])
    places.add(placeOf(run, 'right of i2'))

    expect(answerConversation(run, placeOf(run, 'right of i2')).answered.at(-1)?.correct).toBe(true)
    expect(answerConversation(run, placeOf(run, 'wrong of i2')).answered.at(-1)?.correct).toBe(false)
    expect(answerConversation(run, placeOf(run, 'other of i2')).answered.at(-1)?.correct).toBe(false)
  }
  // Written first, the right option does not always stand first.
  expect(places.size).toBeGreaterThan(1)
})

test('the items as they are written are left as they are', () => {
  const written = JSON.stringify(ITEMS)
  for (let seed = 1; seed <= 5; seed += 1) answering(startConversation(ITEMS, seededRandom(seed)), 'wrong', 'right')

  expect(JSON.stringify(ITEMS)).toBe(written)
})

// --- What the end of a conversation does to the progress ---

/** The day on which the conversations of these tests are answered. */
const DAY = 400

/** A run of `ITEMS` that has ended, with the second item missed twice before it was right. */
const endedWithMisses = () =>
  answering(startConversation(ITEMS, seededRandom(9)), 'right', 'wrong', 'right', 'right', 'wrong', 'right')

test('a conversation is done when every one of its items has been answered right, and not before', () => {
  const start = startConversation(ITEMS, seededRandom(10))
  const open = answering(start, 'right', 'wrong', 'right', 'right')

  expect(applyConversation(emptyProgress(), 'conversation-verbs', start, DAY)).toEqual(emptyProgress())
  expect(applyConversation(emptyProgress(), 'conversation-verbs', open, DAY)).toEqual(emptyProgress())

  const done = applyConversation(emptyProgress(), 'conversation-verbs', answering(open, 'right'), DAY)
  expect(isDone(done, 'conversation-verbs')).toBe(true)
  expect(nodeState(done, 'conversation-verbs')).toBe('done')
})

test('the end of a conversation counts its items and the conversation for the day, each item once', () => {
  const done = applyConversation(emptyProgress(), 'conversation-verbs', endedWithMisses(), DAY)

  expect(lastDays(done, DAY)).toEqual([{ day: DAY, questions: 4, nodes: 1 }])
})

test('no item of a conversation is saved as a missed question: only its node check is in review', () => {
  const done = applyConversation(emptyProgress(), 'conversation-verbs', endedWithMisses(), DAY)

  // What the check asks, and what its answers do: conversation-check.test.ts.
  expect(thingsInReview(done).map((thing) => `${thing.nodeId} ${thing.kind}`)).toEqual([
    'conversation-verbs node-check',
  ])
  expect(done.review['conversation-verbs']?.questions).toBeUndefined()
  expect(weakPoints(done)).toEqual([])
  expect(done.heard).toEqual([])
})

test('a done conversation that is answered once more stays done, and counts as no new topic', () => {
  const once = applyConversation(emptyProgress(), 'conversation-verbs', endedWithMisses(), DAY)
  const twice = applyConversation(once, 'conversation-verbs', endedWithMisses(), DAY + 1)

  expect(isDone(twice, 'conversation-verbs')).toBe(true)
  expect(lastDays(twice, DAY + 1)[0]).toEqual({ day: DAY + 1, questions: 4, nodes: 0 })
})

test('a done conversation can be un-marked like any topic, and is done again when its items are answered again', () => {
  const done = applyConversation(emptyProgress(), 'conversation-verbs', endedWithMisses(), DAY)

  const unmarked = unmarkDone(done, 'conversation-verbs')
  expect(isDone(unmarked, 'conversation-verbs')).toBe(false)
  expect(nodeState(unmarked, 'conversation-verbs')).toBe('in-progress')

  const again = applyConversation(unmarked, 'conversation-verbs', endedWithMisses(), DAY + 2)
  expect(isDone(again, 'conversation-verbs')).toBe(true)
})

test('a conversation without items teaches nothing and is not done by being opened', () => {
  const empty = startConversation([], seededRandom(11))

  expect(applyConversation(emptyProgress(), 'conversation-verbs', empty, DAY)).toEqual(emptyProgress())
})

test('a checkpoint draws nothing from a conversation: an item cannot be asked without its talk', () => {
  expect(givesToCheckpoint({ kind: 'conversation', hasTest: false })).toBe(false)
  // Whatever its summary says about a test.
  expect(givesToCheckpoint({ kind: 'conversation', hasTest: true })).toBe(false)
  expect(givesToCheckpoint({ kind: 'exam-part', hasTest: true })).toBe(false)

  expect(givesToCheckpoint({ kind: 'grammar', hasTest: true })).toBe(true)
  expect(givesToCheckpoint({ kind: 'vocabulary', hasTest: true })).toBe(true)
  expect(givesToCheckpoint({ kind: 'phrases', hasTest: true })).toBe(true)
  // A topic that is coming soon has no test.
  expect(givesToCheckpoint({ kind: 'grammar', hasTest: false })).toBe(false)
})

// --- A conversation that was left and kept ---

/** A run as a device keeps it: written as text and read back. */
function saved(run: ConversationRun): unknown {
  return JSON.parse(JSON.stringify(run))
}

test('a conversation in progress that was kept goes on at the same item, with the same answers and options', () => {
  const run = answering(startConversation(ITEMS, seededRandom(12)), 'wrong', 'right')

  const kept = keptConversation(saved(run), ITEMS)

  expect(kept).toEqual(run)
  expect(kept && conversationItem(kept)).toMatchObject({ place: 2, again: false })
  expect(kept && conversationResult(kept)).toEqual(conversationResult(run))
})

test('a kept conversation whose item has changed, left or come new is not gone on with', () => {
  const run = answering(startConversation(ITEMS, seededRandom(13)), 'right')
  const others = (place: number, item: ConversationItem) => ITEMS.map((written, at) => (at === place ? item : written))

  // The key of the third item was corrected.
  expect(keptConversation(saved(run), others(2, statement('i3', true)))).toBeUndefined()
  // An option of the choice was rewritten.
  const rewritten = { ...choice('i2'), options: ['right of i2', 'wrong of i2', 'another of i2'].map(text) }
  expect(keptConversation(saved(run), others(1, rewritten))).toBeUndefined()
  // Another option of the choice is the right one now.
  expect(keptConversation(saved(run), others(1, { ...choice('i2'), answer: 1 }))).toBeUndefined()
  // The deciding line of an item was moved.
  expect(keptConversation(saved(run), others(3, { ...statement('i4', false), line: 2 }))).toBeUndefined()
  expect(keptConversation(saved(run), ITEMS.slice(0, 3))).toBeUndefined()
  expect(keptConversation(saved(run), [...ITEMS, statement('i5', true)])).toBeUndefined()
})

test('what was kept is gone on with only when it is a conversation that still asks something', () => {
  const run = answering(startConversation(ITEMS, seededRandom(14)), 'right')
  const ended = answering(run, 'right', 'right', 'right')

  expect(keptConversation(saved(ended), ITEMS)).toBeUndefined()
  expect(keptConversation(null, ITEMS)).toBeUndefined()
  expect(keptConversation('a conversation', ITEMS)).toBeUndefined()
  expect(keptConversation({ ...run, queue: [1, 1, 2] }, ITEMS)).toBeUndefined()
  expect(keptConversation({ ...run, queue: [7] }, ITEMS)).toBeUndefined()
  expect(keptConversation({ ...run, answered: [{ place: 0 }] }, ITEMS)).toBeUndefined()
  expect(keptConversation({ ...run, answered: 'one' }, ITEMS)).toBeUndefined()
})

// --- The feedback to an answer ---

test('the feedback is about the item that was just answered, also when it had come back', () => {
  const start = startConversation(ITEMS, seededRandom(15))
  expect(conversationItemAnswered(start)).toBeUndefined()

  const missed = answering(start, 'wrong')
  expect(conversationItemAnswered(missed)).toMatchObject({ place: 0, again: false, item: { id: 'i1' } })

  const back = answering(missed, 'right', 'right', 'right', 'right')
  expect(conversationItemAnswered(back)).toMatchObject({ place: 0, again: true, item: { id: 'i1' } })
})

// --- The conversation that a finished chapter offers ---

/** Chapters with a conversation, written as "chapter node kind", with "soon" for a node that is coming soon. */
const TREE = [
  'verbs grammar-001 grammar',
  'verbs conversation-verbs conversation',
  'cases grammar-010 grammar',
  'cases conversation-cases conversation soon',
  'words vocabulary-home vocabulary',
].map((line) => {
  const [chapter = '', id = '', kind = '', soon] = line.split(' ')
  return {
    id,
    chapter,
    kind: kind as 'grammar' | 'vocabulary' | 'conversation',
    status: soon ? ('coming-soon' as const) : ('published' as const),
  }
})

test('a chapter offers its conversation when that is published and not done', () => {
  expect(conversationToOffer(TREE, emptyProgress(), 'verbs')?.id).toBe('conversation-verbs')

  const done = applyConversation(emptyProgress(), 'conversation-verbs', endedWithMisses(), DAY)
  expect(conversationToOffer(TREE, done, 'verbs')).toBeUndefined()
  // Un-marked, it is offered again.
  expect(conversationToOffer(TREE, unmarkDone(done, 'conversation-verbs'), 'verbs')?.id).toBe('conversation-verbs')
})

test('a chapter whose conversation is coming soon, or that has none, offers none', () => {
  expect(conversationToOffer(TREE, emptyProgress(), 'cases')).toBeUndefined()
  expect(conversationToOffer(TREE, emptyProgress(), 'words')).toBeUndefined()
  expect(conversationToOffer(TREE, emptyProgress(), 'no such chapter')).toBeUndefined()
})
