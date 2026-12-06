/**
 * What a learner is in the middle of, kept on this device so that leaving
 * the page, a reload or a closed tab does not cost the answers given so
 * far: a round (`roundInProgress.ts`) or the items of a conversation
 * (`conversationInProgress.ts`). Each has a place of its own, and one thing
 * is kept in a place: the one answered last.
 *
 * It is a matter of this device and no progress: a place has its own
 * storage key and is not in the progress store, so the progress file does
 * not hold it. What is kept is the run as it stands, with the node it
 * belongs to, whether listening was switched on, and a version: what was
 * kept under another version is dropped, never read. Whether a run that is
 * read back can go on is the learning engine's to say; this file only
 * holds it.
 */

/** One place in the browser's storage for a run in progress. */
export interface KeptInProgress<Run> {
  /** A run of a node as it is kept: the text that the storage holds for it. */
  text: (nodeId: string, run: Run, listening: boolean) => string
  /**
   * What was kept of this node, as it comes out of storage (so not yet a
   * run), with whether listening was switched on then. Undefined when
   * nothing was kept, or what was kept is of another node or version.
   */
  of: (nodeId: string) => { run: unknown; listening: boolean } | undefined
  /** Keeps the run of this node as it stands, in place of anything kept before. */
  keep: (nodeId: string, run: Run, listening: boolean) => void
  /** Drops what was kept of this node. What was kept of another node stays. */
  forget: (nodeId: string) => void
}

/**
 * The place under `key` in the browser's storage. `name` is what the run is
 * called in the kept text (`round`, `run`), and `version` the version of its
 * shape.
 */
export function keptInProgress<Run>(key: string, version: number, name: string): KeptInProgress<Run> {
  /** What the storage holds, if it is a record at all. */
  const read = (): Record<string, unknown> | undefined => {
    try {
      const kept: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
      return typeof kept === 'object' && kept !== null ? (kept as Record<string, unknown>) : undefined
    } catch {
      // Storage that cannot be read, or text that is no JSON: there is nothing to go on with.
      return undefined
    }
  }
  const text = (nodeId: string, run: Run, listening: boolean) =>
    JSON.stringify({ version, node: nodeId, [name]: run, listening })
  return {
    text,
    of: (nodeId) => {
      const kept = read()
      if (kept?.version !== version || kept.node !== nodeId) return undefined
      return { run: kept[name], listening: kept.listening !== false }
    },
    keep: (nodeId, run, listening) => {
      try {
        localStorage.setItem(key, text(nodeId, run, listening))
      } catch {
        // Storage is full or switched off: the learner goes on, and what was answered is lost with the page as it was before.
      }
    },
    forget: (nodeId) => {
      const kept = read()
      if (kept !== undefined && kept.node !== nodeId) return
      try {
        localStorage.removeItem(key)
      } catch {
        // Nothing to drop.
      }
    },
  }
}
