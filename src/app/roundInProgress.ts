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
 */
import type { Question } from '../content-model/index.ts'
import { keptRound, type Round } from '../learning-engine/index.ts'

const STORAGE_KEY = 'deutsch-tree.round-in-progress'
const KEPT_VERSION = 1

/** What the storage holds, if it is a record at all. */
function read(): Record<string, unknown> | undefined {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return typeof kept === 'object' && kept !== null ? (kept as Record<string, unknown>) : undefined
  } catch {
    // Storage that cannot be read, or text that is no JSON: there is no round to go on with.
    return undefined
  }
}

/**
 * The round of this node that was kept, if it can go on with the node's pool
 * as it is now. Undefined when none was kept, when the kept round is of
 * another node, and when the content has changed under it.
 */
export function roundInProgress(nodeId: string, pool: readonly Question[]): Round | undefined {
  const kept = read()
  return kept?.version === KEPT_VERSION && kept.node === nodeId ? keptRound(kept.round, pool) : undefined
}

/** Keeps the round of this node as it stands, in place of any round kept before. */
export function keepRound(nodeId: string, round: Round): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: KEPT_VERSION, node: nodeId, round }))
  } catch {
    // Storage is full or switched off: the round goes on, and is lost with the page as it was before.
  }
}

/** Drops the round kept for this node: it has ended, or the learner starts a new one. Another node's round stays. */
export function forgetRound(nodeId: string): void {
  const kept = read()
  if (kept !== undefined && kept.node !== nodeId) return
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to drop.
  }
}
