/**
 * The dice of the learning engine: whatever is random comes in as a
 * `Random`, so a caller (and a test) decides it, and everything that is
 * drawn is drawn here. Exported by the learning engine's `index.ts`, like
 * every rule; the review schedule (`review.ts`) draws with it too.
 */

/** A source of randomness with the contract of Math.random: a number from 0 up to, not including, 1. */
export type Random = () => number

/**
 * One draw: `size` different items of the pool, in random order. A pool
 * smaller than `size` gives the whole pool. Works for any pool, so a
 * checkpoint can draw across the pools of many nodes.
 */
export function drawAttempt<T>(pool: readonly T[], size: number, random: Random): T[] {
  const remaining = [...pool]
  const drawn: T[] = []
  while (drawn.length < size && remaining.length > 0) {
    const index = Math.floor(random() * remaining.length)
    drawn.push(...remaining.splice(index, 1))
  }
  return drawn
}

/** All of `items`, in an order drawn by `random`. */
export function inDrawnOrder<T>(items: readonly T[], random: Random): T[] {
  return drawAttempt(items, items.length, random)
}
