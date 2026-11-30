/** A value kept outside React, which components read with `useSyncExternalStore(store.subscribe, ...)`. */
export interface ExternalStore<T> {
  get(): T
  /** Changes the value and tells every component that reads it. */
  set(next: T): void
  subscribe(listener: () => void): () => void
}

export function externalStore<T>(initial: T): ExternalStore<T> {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next) {
      value = next
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
