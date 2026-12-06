/**
 * The items of a conversation while the learner answers them (spec #248).
 * Pure functions, like the rest of the learning engine: the randomness is
 * passed in, and nothing here stores anything. Exported by the learning
 * engine's `index.ts`, which also says what the end of a conversation does
 * to the progress (`applyConversation`).
 */
import type { ConversationItem } from '../content-model/index.ts'
import { inDrawnOrder, type Random } from './draw.ts'

/**
 * An answer to an item of a conversation: for a statement whether it is
 * right, for a choice the place of the chosen option, from 0, among the
 * options as the conversation asks them.
 */
export type ConversationAnswer = boolean | number

/**
 * The items of one conversation as the learner goes through them: each
 * asked on its own, each answer checked as it is given. It is plain data,
 * so a caller can keep it. Only the functions below change it, each by
 * giving back a new one.
 */
export interface ConversationRun {
  /** The items in the order they are written, each as it is asked. An item is named by its place in this list, from 0. */
  items: ConversationItem[]
  /** The places of the items still to be asked, the next one first. Empty once every item was answered right. */
  queue: number[]
  /** Every answer given so far, in the order given. The last one is the answer just checked. */
  answered: ConversationItemAnswer[]
}

/** One answer given to an item of a conversation, with its check. */
export interface ConversationItemAnswer {
  /** The place of the item in the run's `items`, from 0. */
  place: number
  /** Undefined: the learner gave no answer, which is a wrong one. */
  answer: ConversationAnswer | undefined
  correct: boolean
}

/**
 * The items of a conversation, ready to be answered: all of them, in the
 * order they are written, which is the order of the talk. Every call draws
 * the options afresh (`itemAsAsked`).
 */
export function startConversation(items: readonly ConversationItem[], random: Random): ConversationRun {
  return { items: items.map((item) => itemAsAsked(item, random)), queue: items.map((_, place) => place), answered: [] }
}

/**
 * An item as one run asks it: the options of a choice come in an order drawn
 * for it, so that a learner cannot remember where the right one stood, and
 * `answer` is the place of the right option in that order. A statement is
 * asked as written.
 */
function itemAsAsked(item: ConversationItem, random: Random): ConversationItem {
  if (item.type !== 'multiple-choice') return item
  const places = inDrawnOrder(
    item.options.map((_, place) => place),
    random,
  )
  return {
    ...item,
    options: places.flatMap((place) => item.options[place] ?? []),
    answer: places.indexOf(item.answer),
  }
}

/** The item a conversation asks now. */
export interface ConversationItemAsked {
  /** The place of the item in the run's `items`, from 0. */
  place: number
  item: ConversationItem
  /** The item was asked before and missed: it has come back. */
  again: boolean
}

/** The item the conversation asks now. Undefined once every item has been answered right. */
export function conversationItem(run: ConversationRun): ConversationItemAsked | undefined {
  const place = run.queue[0]
  const item = place === undefined ? undefined : run.items[place]
  if (place === undefined || item === undefined) return undefined
  return { place, item, again: run.answered.some((given) => given.place === place) }
}

/**
 * The item that the last answer of the run was given to, as `conversationItem`
 * named it while it was asked: its place, and whether it had come back
 * (`again`). The feedback to that answer is about this item. Undefined before
 * the first answer.
 */
export function conversationItemAnswered(run: ConversationRun): ConversationItemAsked | undefined {
  const place = run.answered.at(-1)?.place
  const item = place === undefined ? undefined : run.items[place]
  if (place === undefined || item === undefined) return undefined
  return { place, item, again: run.answered.filter((given) => given.place === place).length > 1 }
}

/**
 * The run after an answer to the item it asks now. The check of that answer
 * is the last of `answered`. No answer is a wrong answer. A missed item goes
 * to the end of the queue, as often as it is missed: it comes back last, and
 * is asked until it is answered right. A run that has ended is given back as
 * it is.
 */
export function answerConversation(run: ConversationRun, answer: ConversationAnswer | undefined): ConversationRun {
  const now = conversationItem(run)
  if (!now) return run
  const correct = answer !== undefined && answer === now.item.answer
  const left = run.queue.slice(1)
  return {
    ...run,
    queue: correct ? left : [...left, now.place],
    answered: [...run.answered, { place: now.place, answer, correct }],
  }
}

/** A conversation has ended when nothing is left to ask: every item has been answered right. */
export function conversationEnded(run: ConversationRun): boolean {
  return run.queue.length === 0
}

/** What a conversation says about itself: how well the learner understood the talk before its items taught them. */
export interface ConversationResult {
  /** How many items the conversation has. */
  total: number
  /** How many were answered right the first time they were asked. */
  rightAtFirstTry: number
  /**
   * Every item answered so far, in the order they are written, with the
   * first answer given to it and whether that was right.
   */
  items: Array<{ item: ConversationItem; answer: ConversationAnswer | undefined; correct: boolean }>
}

/** The result of a conversation: its first-try score and, item by item, the first answer. */
export function conversationResult(run: ConversationRun): ConversationResult {
  const items = run.items.flatMap((item, place) => {
    const first = run.answered.find((given) => given.place === place)
    return first ? [{ item, answer: first.answer, correct: first.correct }] : []
  })
  return { total: run.items.length, rightAtFirstTry: items.filter((item) => item.correct).length, items }
}

/**
 * A conversation that was kept while it was in progress, read back so that
 * it can go on: `saved` is what was kept, as it comes out of storage, and
 * `items` the items of the conversation as they are written now. It goes on
 * at the same item, with the same answers and the same order of the options.
 *
 * Undefined when there is nothing to go on with: `saved` is not a run, the
 * run has ended, or its items are not the conversation's items any more (the
 * content changed since: an item was rewritten, added or taken out). The
 * caller then starts afresh.
 */
export function keptConversation(saved: unknown, items: readonly ConversationItem[]): ConversationRun | undefined {
  if (!isRecord(saved)) return undefined
  const { items: asked, queue, answered } = saved
  if (!Array.isArray(asked) || !Array.isArray(queue) || !Array.isArray(answered)) return undefined

  const isPlace = (place: unknown) =>
    Number.isInteger(place) && (place as number) >= 0 && (place as number) < asked.length
  const fits =
    queue.length > 0 &&
    queue.every(isPlace) &&
    new Set(queue).size === queue.length &&
    answered.every((given) => isRecord(given) && isPlace(given.place) && typeof given.correct === 'boolean') &&
    asked.length === items.length &&
    asked.every((item, place) => sameItem(item, items[place]))
  return fits ? { items: asked, queue, answered } : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Whether an item as a run asks it (`itemAsAsked`) is this item of the
 * conversation: the same in everything but the order of its options, with
 * the same option as the right one.
 */
function sameItem(asked: unknown, written: ConversationItem | undefined): boolean {
  const comparable = (item: unknown) => {
    if (!isRecord(item) || !Array.isArray(item.options)) return JSON.stringify(item)
    const options = item.options.map((option) => JSON.stringify(option))
    return JSON.stringify({ ...item, options: options.toSorted(), answer: options[item.answer as number] })
  }
  return written !== undefined && comparable(asked) === comparable(written)
}
