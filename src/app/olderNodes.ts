/**
 * Topics that were done before review existed (progress saved by an earlier
 * version of the app) come into review a few a day, in curriculum order.
 * Which topics may enter today, and what entering does, are the learning
 * engine's rules (`olderNodesEntering`, `enterOlderNodes`). This file loads
 * the topics that enter, since a vocabulary topic enters with its words, and
 * saves the result. A conversation that was done before a done conversation
 * entered review is one of them; it enters with its check and needs no file.
 *
 * The tree lets them in when it opens; today's practice waits for them, so
 * that its session can ask about them.
 */
import type { NodeSummary } from '../content-model/index.ts'
import { poolOf } from '../content-model/scoring.ts'
import { enterOlderNodes, olderNodesEntering, type Progress } from '../learning-engine/index.ts'
import { loadNode } from './content.ts'
import { updateProgress } from './progress.ts'
import { today } from './today.ts'

/** What was started in this visit, by the day and the topics: the same topics are not loaded twice. */
const started = new Map<string, Promise<void>>()

/**
 * Lets the older topics of today into review. Undefined when none waits to
 * enter today, which is the case on most days. Otherwise a promise that
 * resolves once they are in; it never rejects. A topic that could not be
 * loaded (no connection) waits for the next visit. The same promise comes
 * back for the same topics on the same day, so it can be passed to React's
 * `use()`.
 */
export function olderNodesEnter(nodes: NodeSummary[], progress: Progress): Promise<void> | undefined {
  const day = today()
  const waiting = olderNodesEntering(nodes, progress, day)
  const ids = waiting.map((node) => node.id)
  if (ids.length === 0) return undefined
  const key = `${day} ${ids.join(' ')}`
  let entering = started.get(key)
  if (!entering) {
    // A conversation has no pool to load: only its page fetches its file.
    const withPool = waiting.filter((node) => node.kind !== 'conversation').map((node) => node.id)
    entering = Promise.allSettled(withPool.map(loadNode)).then((loaded) => {
      const pools = Object.fromEntries(
        loaded.flatMap((result) => {
          const node = result.status === 'fulfilled' ? result.value : undefined
          const pool = poolOf(node)
          return node && pool.length > 0 ? [[node.id, pool]] : []
        }),
      )
      updateProgress((before) => enterOlderNodes(before, nodes, pools, day))
    })
    started.set(key, entering)
  }
  return entering
}
