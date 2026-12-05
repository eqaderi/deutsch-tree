/**
 * The round a learner is in the middle of, kept on this device so that
 * leaving the page, a reload or a closed tab does not cost the answers given
 * so far. One round is kept: the one answered last. It goes when it ends, or
 * when the learner answers in another round.
 *
 * It is a matter of this device and no progress: it has its own storage key
 * and is not in the progress store, so the progress file does not hold it.
 * The learning engine decides whether what was kept can go on (`keptRound`).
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

/** Where the round is kept in the browser's storage. */
export const KEPT_ROUND_KEY = 'deutsch-tree.round-in-progress'
const KEPT_VERSION = 3

/** A round of a node as it is kept: the text that the storage holds for it. */
export function keptRoundText(nodeId: string, round: Round, listening: boolean): string {
  return JSON.stringify({ version: KEPT_VERSION, node: nodeId, round, listening })
}

/** A round that was kept, as it goes on. */
export interface RoundInProgress {
  round: Round
  /** Whether the listening questions were switched on for this round when it was kept. */
  listening: boolean
}

/** What the storage holds, if it is a record at all. */
function read(): Record<string, unknown> | undefined {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEPT_ROUND_KEY) ?? 'null')
    return typeof kept === 'object' && kept !== null ? (kept as Record<string, unknown>) : undefined
  } catch {
    // Storage that cannot be read, or text that is no JSON: there is no round to go on with.
    return undefined
  }
}

/**
 * The round of this node that was kept, if it can go on with the node's
 * questions as they are now: `questions` is the pool of the node together
 * with its made questions, since a round asks from both. Undefined when none
 * was kept, when the kept round is of another node, and when the content has
 * changed under it.
 */
export function roundInProgress(nodeId: string, questions: readonly Question[]): RoundInProgress | undefined {
  const kept = read()
  const round = kept?.version === KEPT_VERSION && kept.node === nodeId ? keptRound(kept.round, questions) : undefined
  return round && { round, listening: kept?.listening !== false }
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
  if (round.answered.length === 0 || roundEnded(round)) {
    forgetRound(nodeId)
    return
  }
  try {
    localStorage.setItem(KEPT_ROUND_KEY, keptRoundText(nodeId, round, listening))
  } catch {
    // Storage is full or switched off: the round goes on, and is lost with the page as it was before.
  }
}

/** Drops the round kept for this node: it has ended, or the learner starts a new one. Another node's round stays. */
export function forgetRound(nodeId: string): void {
  const kept = read()
  if (kept !== undefined && kept.node !== nodeId) return
  try {
    localStorage.removeItem(KEPT_ROUND_KEY)
  } catch {
    // Nothing to drop.
  }
}
