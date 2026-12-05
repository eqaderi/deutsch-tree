/**
 * The review schedule: when something the learner has learned is asked
 * again. Pure functions, like the rest of the learning engine: the day and
 * the randomness are passed in, and nothing here stores anything.
 *
 * Three things can be in review: a word of a done vocabulary node, the node
 * check of a done grammar or phrases node, and a missed question. Each has a
 * step and a due day (`Review`).
 */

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
}

/**
 * The settings in force, the one place that holds them. Every function below
 * takes them as its last parameter and uses these when none are given; only
 * the simulation of the review load (`review-load.ts`) passes others.
 */
export const REVIEW_SETTINGS: ReviewSettings = {
  gaps: [1, 3, 7, 21, 60],
  gapAfterLastStep: 120,
  firstStepWhenNotMissed: 1,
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
  return { step, due: day + gapOf(step, settings), last: result }
}

/** Something that enters review on `day` at `step`: first due after the gap of that step. */
function entering(step: number, day: Day, settings: ReviewSettings): Review {
  return { step, due: day + gapOf(step, settings) }
}

/**
 * The words of a vocabulary node as they enter review on the day the node is
 * done, by word, in the order given. `words` is every word of the node, also
 * those the round did not ask; `missed` names the ones the round missed or
 * got right only at the second try. A missed word is due the next day, every
 * other word in 3 days.
 */
export function wordsEnteringReview(
  words: readonly string[],
  missed: Iterable<string>,
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Record<string, Review> {
  const missedWords = new Set(missed)
  return Object.fromEntries(
    words.map((word) => [word, entering(missedWords.has(word) ? 0 : settings.firstStepWhenNotMissed, day, settings)]),
  )
}

/** The node check of a grammar or phrases node as it enters review on the day the node is done: first due in 3 days. */
export function nodeCheckEnteringReview(day: Day, settings: ReviewSettings = REVIEW_SETTINGS): Review {
  return entering(settings.firstStepWhenNotMissed, day, settings)
}

/** A question as it enters review on the day it was missed: due the next day. */
export function missedQuestionEnteringReview(day: Day, settings: ReviewSettings = REVIEW_SETTINGS): Review {
  return entering(0, day, settings)
}
