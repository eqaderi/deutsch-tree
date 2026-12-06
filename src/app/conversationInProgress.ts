/**
 * The conversation a learner is in the middle of, kept on this device so
 * that leaving the page, a reload or a closed tab does not cost the answers
 * given so far. One conversation is kept: the one answered last. It goes
 * when its items end, or when the learner answers in another conversation.
 *
 * It is kept as a round is (`roundInProgress.ts`), beside it and in a place
 * of its own (`keptInProgress.ts`): a matter of this device and no progress.
 * The learning engine decides whether what was kept can go on
 * (`keptConversation`).
 *
 * What is kept holds the items as they were asked, in every language, so a
 * change of language keeps the place. A change to the shape of an item or of
 * a run that old kept conversations do not have needs a new `KEPT_VERSION`:
 * what was kept under another version is dropped, never read.
 */
import type { ConversationItem } from '../content-model/index.ts'
import { type ConversationRun, conversationEnded, keptConversation } from '../learning-engine/index.ts'
import { keptInProgress } from './keptInProgress.ts'

/** Where the conversation is kept in the browser's storage. */
export const CONVERSATION_KEY = 'deutsch-tree.conversation-in-progress'
const KEPT_VERSION = 1
const kept = keptInProgress<ConversationRun>(CONVERSATION_KEY, KEPT_VERSION, 'run')

/** The items of a conversation as they are kept: the text that the storage holds for them. */
export const conversationText = kept.text

/** A conversation that was kept, as it goes on. */
export interface ConversationInProgress {
  run: ConversationRun
  /** Whether listening was switched on for this conversation when it was kept. */
  listening: boolean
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
  const found = kept.of(nodeId)
  const run = found && keptConversation(found.run, items)
  return run && { run, listening: found.listening }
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
  if (run.answered.length === 0 || conversationEnded(run)) forgetConversation(nodeId)
  else kept.keep(nodeId, run, listening)
}

/** Drops what was kept of this conversation: it has ended, or the learner starts again. Another one's stays. */
export const forgetConversation = kept.forget
