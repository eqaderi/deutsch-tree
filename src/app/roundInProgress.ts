/**
 * The round a learner is in the middle of, kept on this device so that
 * leaving the page, a reload or a closed tab does not cost the answers given
 * so far. One round is kept: the one answered last. It goes when it ends, or
 * when the learner answers in another round.
 *
 * How it is kept is in `keptInProgress.ts`: under its own storage key, and
 * not in the progress store. The learning engine decides whether what was
 * kept can go on (`keptRound`).
 *
 * What is kept holds the questions as they were asked. A change to the shape
 * of a question or of a round that old kept rounds do not have needs a new
 * `KEPT_VERSION`: a round kept under another version is dropped, never read.
 * Version 2 came with the listening questions (ticket #241): a round may hold
 * made questions, and whether the learner switched listening off for the
 * round is kept beside it. Version 3 came with the fixes after the review of
 * spec #233: a question about a word carries the recording of the word, and
 * an answer of the round may say that its miss was saved when it was made
 * (`RoundAnswer.saved`), which the end of the round goes by.
 */
import type { Question } from '../content-model/index.ts'
import { keptRound, type Round, roundEnded } from '../learning-engine/index.ts'
import { keptInProgress } from './keptInProgress.ts'

/** Where the round is kept in the browser's storage. */
export const KEPT_ROUND_KEY = 'deutsch-tree.round-in-progress'
const KEPT_VERSION = 3
const kept = keptInProgress<Round>(KEPT_ROUND_KEY, KEPT_VERSION, 'round')

/** A round of a node as it is kept: the text that the storage holds for it. */
export const keptRoundText = kept.text

/** A round that was kept, as it goes on. */
export interface RoundInProgress {
  round: Round
  /** Whether the listening questions were switched on for this round when it was kept. */
  listening: boolean
}

/**
 * The round of this node that was kept, if it can go on with the node's
 * questions as they are now: `questions` is the pool of the node together
 * with its made questions, since a round asks from both. Undefined when none
 * was kept, when the kept round is of another node, and when the content has
 * changed under it.
 */
export function roundInProgress(nodeId: string, questions: readonly Question[]): RoundInProgress | undefined {
  const found = kept.of(nodeId)
  const round = found && keptRound(found.run, questions)
  return round && { round, listening: found.listening }
}

/**
 * Keeps the round of this node as it stands, in place of any round kept
 * before, with whether its listening questions are switched on.
 *
 * Only a round that goes on is kept. One without an answer is not, so that
 * opening a test drops no round of another topic; nor is one that has
 * ended. What was kept of this node before is then dropped: a round that
 * lost its only answers with its listening questions is not kept any more.
 */
export function keepRound(nodeId: string, round: Round, listening: boolean): void {
  if (round.answered.length === 0 || roundEnded(round)) forgetRound(nodeId)
  else kept.keep(nodeId, round, listening)
}

/** Drops the round kept for this node: it has ended, or the learner starts a new one. Another node's round stays. */
export const forgetRound = kept.forget
