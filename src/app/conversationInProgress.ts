/**
 * The conversation a learner is in the middle of, kept on this device so
 * that leaving the page, a reload or a closed tab does not cost the answers
 * given so far. One conversation is kept: the one answered last. It goes
 * when its items end, or when the learner answers in another conversation.
 *
 * It is kept as a round is (`roundInProgress.ts`), beside it: a matter of
 * this device and no progress, under its own storage key and not in the
 * progress store, so the progress file does not hold it. The learning engine
 * decides whether what was kept can go on (`keptConversation`).
 *
 * What is kept holds the items as they were asked, in every language, so a
 * change of language keeps the place. A change to the shape of an item or of
 * a run that old kept conversations do not have needs a new `KEPT_VERSION`:
 * what was kept under another version is dropped, never read.
 */
import type { ConversationItem } from '../content-model/index.ts'
import { type ConversationRun, conversationEnded, keptConversation } from '../learning-engine/index.ts'

/** Where the conversation is kept in the browser's storage. */
export const CONVERSATION_KEY = 'deutsch-tree.conversation-in-progress'
const KEPT_VERSION = 1

/** The items of a conversation as they are kept: the text that the storage holds for them. */
export function conversationText(nodeId: string, run: ConversationRun, listening: boolean): string {
  return JSON.stringify({ version: KEPT_VERSION, node: nodeId, run, listening })
}

/** A conversation that was kept, as it goes on. */
export interface ConversationInProgress {
  run: ConversationRun
  /** Whether listening was switched on for this conversation when it was kept. */
  listening: boolean
}

/** What the storage holds, if it is a record at all. */
function read(): Record<string, unknown> | undefined {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(CONVERSATION_KEY) ?? 'null')
    return typeof kept === 'object' && kept !== null ? (kept as Record<string, unknown>) : undefined
  } catch {
    // Storage that cannot be read, or text that is no JSON: there is no conversation to go on with.
    return undefined
  }
}

/**
 * The items of this conversation that were kept, if they can go on with the
 * conversation's items as they are now. Undefined when none were kept, when
 * what was kept is of another conversation, and when the content has changed
 * under it.
 */
export function conversationInProgress(
  nodeId: string,
  items: readonly ConversationItem[],
): ConversationInProgress | undefined {
  const kept = read()
  const run = kept?.version === KEPT_VERSION && kept.node === nodeId ? keptConversation(kept.run, items) : undefined
  return run && { run, listening: kept?.listening !== false }
}

/**
 * Keeps the items of this conversation as they stand, in place of any
 * conversation kept before, with whether listening is switched on.
 *
 * Only a conversation that goes on is kept. One without an answer is not, so
 * that opening a conversation drops no other one; nor is one that has ended.
 * What was kept of this conversation before is then dropped.
 */
export function keepConversation(nodeId: string, run: ConversationRun, listening: boolean): void {
  if (run.answered.length === 0 || conversationEnded(run)) {
    forgetConversation(nodeId)
    return
  }
  try {
    localStorage.setItem(CONVERSATION_KEY, conversationText(nodeId, run, listening))
  } catch {
    // Storage is full or switched off: the conversation goes on, and is lost with the page as it was before.
  }
}

/** Drops what was kept of this conversation: it has ended, or the learner starts again. Another one's stays. */
export function forgetConversation(nodeId: string): void {
  const kept = read()
  if (kept !== undefined && kept.node !== nodeId) return
  try {
    localStorage.removeItem(CONVERSATION_KEY)
  } catch {
    // Nothing to drop.
  }
}
