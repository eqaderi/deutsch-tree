/**
 * The review schedule: when something the learner has learned is asked
 * again. Pure functions, like the rest of the learning engine: the day and
 * the randomness are passed in, and nothing here stores anything.
 *
 * Three things can be in review: a word of a done vocabulary node, the node
 * check of a done grammar or phrases node, and a missed question. Each has a
 * step and a due day (`Review`).
 */
import { inDrawnOrder, type Random } from './draw.ts'

/** What the schedule can be tuned with. */
export interface ReviewSettings {
  /** The days from one review to the next, by step. A step is a place in this list. */
  gaps: readonly number[]
  /** After the last step, a thing is asked again every this many days. */
  gapAfterLastStep: number
  /**
   * The step at which a thing enters review when it was not missed: a word
   * that its round did not miss or did not ask, and every node check. Its gap
   * is the days until the first review. A missed thing enters at the first step.
   */
  firstStepWhenNotMissed: number
  /** How many questions a node check asks. In a session it counts as that many. */
  questionsPerCheck: number
  /** The most questions one session of today's practice holds. */
  sessionSize: number
  /** How many nodes that were done before review existed enter review per day, in curriculum order. */
  olderNodesPerDay: number
}

/**
 * The settings in force, the one place that holds them. Every function below
 * takes them as its last parameter and uses these when none are given; only
 * the simulation of the review load (`review-load.ts`) passes others.
 *
 * The gaps are those of spec #233 without its gap of 3 days (1, 3, 7, 21,
 * 60), which was taken out on 2026-12-07: the review load was over its bound
 * with it (issue #233; `tests/real-content/review-load.test.ts`).
 *
 * A saved step is a place in `gaps`. So a change of the gaps is a change of
 * what saved progress means: it needs a new saved version, with a step that
 * counts every saved step anew (`src/progress-store/index.ts`, "A change of
 * the review gaps").
 */
export const REVIEW_SETTINGS: ReviewSettings = {
  gaps: [1, 7, 21, 60],
  gapAfterLastStep: 120,
  firstStepWhenNotMissed: 1,
  questionsPerCheck: 3,
  sessionSize: 30,
  olderNodesPerDay: 5,
}

/**
 * A day, as a whole number that grows by one from each day to the next. The
 * engine only compares and adds days; the caller decides which day it is.
 */
export type Day = number

/** How a review went: right at the first try, or not. A second try that is right is a miss here. */
export type ReviewResult = 'right' | 'miss'

/** Where one thing stands in review. */
export interface Review {
  /**
   * How far it has come: its place in the gaps. The first step is 0. Past the
   * last gap (`gaps.length`) it has left the steps and is asked every
   * `gapAfterLastStep` days.
   */
  step: number
  /** The day it is asked again. It is due on that day and on every day after it, until it is answered. */
  due: Day
  /** How its last review went. Absent until it has been reviewed once. */
  last?: ReviewResult
  /**
   * The day of its last review. Absent until it has been reviewed once. It
   * tells a second answer on the same day from an answer on a later day,
   * for a rule that counts days (`RIGHT_DAYS_TO_LEAVE`).
   */
  lastOn?: Day
  /**
   * Set while its last answer is a miss in a round of its node that has not
   * ended (yet). Such a miss is saved like any other, but a round is no
   * review: the mark "needs another look" does not count it. The next
   * answer takes it away, and so does the end of the round.
   */
  inRound?: true
}

/** The days until the next review of something at `step`. */
function gapOf(step: number, settings: ReviewSettings): number {
  return settings.gaps[step] ?? settings.gapAfterLastStep
}

/**
 * Where a thing stands after it was reviewed on `day`. Right at the first try
 * moves it one step on; a miss moves it back to the first step, so it is due
 * the next day. The next gap counts from the day it was answered, not from
 * the day it was due: a learner who was away pays nothing for it.
 */
export function reviewed(
  review: Review,
  result: ReviewResult,
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Review {
  const step = result === 'right' ? Math.min(review.step + 1, settings.gaps.length) : 0
  return { step, due: day + gapOf(step, settings), last: result, lastOn: day }
}

/** After how many days a miss is due again: the first gap. A page says it in words ("tomorrow"). */
export function daysUntilAMissIsDue(settings: ReviewSettings = REVIEW_SETTINGS): number {
  return gapOf(0, settings)
}

/**
 * A miss is a weak point until it has been answered right on this many
 * different later days (spec #233). A missed question then leaves review.
 */
export const RIGHT_DAYS_TO_LEAVE = 2

/**
 * A done grammar or phrases node "needs another look" when this many node
 * checks in a row had a miss (spec #233).
 */
export const CHECKS_MISSED_TO_LOOK_AGAIN = 2

/**
 * A done vocabulary node "needs another look" when one word in this many,
 * or more, was missed at its last review: a third of its words (spec #233).
 */
export const LOOK_AGAIN_AT_ONE_WORD_IN = 3

/**
 * Whether something in review is a weak point: it was missed, and has not
 * been answered right on two different days since. The step says so, because
 * a miss goes back to the first step and every right answer is one step on;
 * `last` tells a missed thing from one that entered review and was not
 * reviewed yet.
 */
export function isWeakPoint(review: Review): boolean {
  return review.last !== undefined && review.step < RIGHT_DAYS_TO_LEAVE
}

/**
 * Where a thing stands after an answer on `day` that the schedule did not
 * ask for: in a round, or in practice of the weak points, which a learner
 * may take on any day and as often as they like. Undefined when it is not in
 * review after the answer.
 *
 * A miss counts always, also for something that was not in review: it is
 * then at the first step, due the next day. A right answer counts only for a
 * weak point, and only on a later day than its last answer, so two right
 * answers on one day count once, and a right answer on the day of the miss
 * does not count. Anything else is given back as it is.
 *
 * The right answer that takes a thing out of the weak points was asked for
 * by no review, and may come a day after the one before it. So the thing
 * then stands like one that was not missed and enters review on that day
 * (`nodeCheckEnteringReview`): first due after that gap, 7 days, with no
 * review behind it. It is not known (`isKnown`) until a review has asked it
 * after those days. A weak point that the schedule asks on its day goes on
 * through the steps like everything else (`reviewed`).
 */
export function answeredOutOfTurn(
  review: Review | undefined,
  result: ReviewResult,
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Review | undefined {
  if (result === 'miss') return reviewed(review ?? { step: 0, due: day }, 'miss', day, settings)
  if (!review || !isWeakPoint(review)) return review
  if (review.lastOn !== undefined && day <= review.lastOn) return review
  const after = reviewed(review, 'right', day, settings)
  return isWeakPoint(after) ? after : entering(settings.firstStepWhenNotMissed, day, settings)
}

/**
 * A word is known when its last review came after a gap of this many days or
 * more, and was right (spec #233).
 */
export const DAYS_TO_KNOW_A_WORD = 7

/**
 * Whether something in review is known: its last review was right at the
 * first try, and the review asked for it after a gap of 7 days or more.
 *
 * The step says which gap that was. A right answer is one step on, so the
 * thing came from the step before, and was asked after the gap of that step.
 * A right answer outside the schedule moves only a weak point, and the one
 * that takes it out of the weak points leaves it with no review behind it
 * (`answeredOutOfTurn`), so no answer in a round or in practice makes a thing
 * known. The count is careful in one case: a learner who comes back after
 * ten days and answers something that was due after one day has it counted at
 * its next review.
 */
export function isKnown(review: Review, settings: ReviewSettings = REVIEW_SETTINGS): boolean {
  return review.last === 'right' && review.step > 0 && gapOf(review.step - 1, settings) >= DAYS_TO_KNOW_A_WORD
}

/** How many words are known among the things in review: "words known" on the progress page. */
export function wordsKnown(items: readonly InReview[], settings: ReviewSettings = REVIEW_SETTINGS): number {
  return items.filter((item) => item.kind === 'word' && isKnown(item.review, settings)).length
}

/** Something that enters review on `day` at `step`: first due after the gap of that step. */
function entering(step: number, day: Day, settings: ReviewSettings): Review {
  return { step, due: day + gapOf(step, settings) }
}

/**
 * The node check of a grammar or phrases node as it enters review on the day
 * the node is done: first due in 7 days. A word of a vocabulary node that
 * its round did not miss, or did not ask, enters the same way. (What a round
 * missed enters with its miss: `answeredOutOfTurn`.)
 */
export function nodeCheckEnteringReview(day: Day, settings: ReviewSettings = REVIEW_SETTINGS): Review {
  return entering(settings.firstStepWhenNotMissed, day, settings)
}

/**
 * A word or a node check of a node that was done before review existed, as
 * it enters review on `day` (`olderNodesPerDay` nodes a day): due on that
 * day, since the node was learned long ago, and at the step of a thing that
 * was not missed, so that a right answer brings it back after the next gap.
 */
export function olderNodeEnteringReview(day: Day, settings: ReviewSettings = REVIEW_SETTINGS): Review {
  return { step: settings.firstStepWhenNotMissed, due: day }
}

/** The three kinds of thing that can be in review. */
export type ReviewKind = 'word' | 'node-check' | 'missed-question'

/**
 * One thing in review, as the functions below need it. A caller's own record
 * (with its node, its word or its question) fits and comes back as it is.
 */
export interface InReview {
  kind: ReviewKind
  review: Review
}

/** How many questions a thing in review asks: a node check its three, a word or a missed question one. */
export function questionsOf(item: Pick<InReview, 'kind'>, settings: ReviewSettings = REVIEW_SETTINGS): number {
  return item.kind === 'node-check' ? settings.questionsPerCheck : 1
}

/**
 * What is due on `day`: everything whose due day is that day or an earlier
 * one, the most overdue first. Things that are equally overdue keep the order
 * they were given in.
 */
export function dueOn<Item extends InReview>(items: readonly Item[], day: Day): Item[] {
  return items.filter((item) => item.review.due <= day).sort((one, other) => one.review.due - other.review.due)
}

/** How many questions are due on `day`: the number that today's practice shows. */
export function questionsDue(items: readonly InReview[], day: Day, settings: ReviewSettings = REVIEW_SETTINGS): number {
  return dueOn(items, day).reduce((sum, item) => sum + questionsOf(item, settings), 0)
}

/**
 * One session of today's practice: what is due on `day`, the most overdue
 * first, 30 questions at most. Things that are equally overdue come in random
 * order, so the words of nodes done on the same day are mixed. A node check
 * is never split: one that does not fit whole waits for the next session,
 * and the things after it that still fit fill the room.
 *
 * `items` is everything in review; what was answered must have its new
 * `Review` (`reviewed`) before the next session is drawn.
 */
export function drawSession<Item extends InReview>(
  items: readonly Item[],
  day: Day,
  random: Random,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Item[] {
  const session: Item[] = []
  let room = settings.sessionSize
  for (const item of dueOn(inDrawnOrder(dueOn(items, day), random), day)) {
    const questions = questionsOf(item, settings)
    if (questions > room) continue
    session.push(item)
    room -= questions
    if (room === 0) break
  }
  return session
}
