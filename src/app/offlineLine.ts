/**
 * What the line at the bottom of every page says while the service worker
 * downloads the site for offline use (src/service-worker/download.ts): "Saving
 * for offline use: 42%", and once, at the end of the first download on a
 * device, "Ready for offline use". It holds no browser API: newVersion.ts
 * hands it the worker's messages, and OfflineLine in UpdateLine.tsx draws it.
 */
import { type OfflineProgress, percentKept } from '../service-worker/messages.ts'
import { externalStore } from './externalStore.ts'

/** What the line says about the download; null when it says nothing. */
export type OfflineLine = { says: 'saving'; percent: number } | { says: 'ready' } | null

/** The storage of the device, where it is remembered that "Ready for offline use" was said. */
export type DeviceStorage = Pick<Storage, 'getItem' | 'setItem'>

export interface OfflineLineStore {
  get(): OfflineLine
  subscribe(listener: () => void): () => void
  /** Takes a message of the worker about its download. */
  hear(progress: OfflineProgress): void
  /** The worker was dropped in the middle of its download, so it reports no more. */
  downloadLost(): void
  /** The learner opened another page of the app: what was said once is gone. */
  pageOpened(): void
}

/** The one line at the bottom of a page: the new version that waits, or else what the download says. */
export type BottomLine = { says: 'new-version' } | OfflineLine

/**
 * A new version that waits for Reload has the line to itself, so "A new
 * version is ready" and the download are never shown together.
 */
export function bottomLine(newVersionWaits: boolean, offline: OfflineLine): BottomLine {
  return newVersionWaits ? { says: 'new-version' } : offline
}

/** Where the device remembers that it was told: a setting of the device, like the language, never part of the progress. */
const READY_SAID_KEY = 'deutsch-tree.offline-ready-said'

export function offlineLine(device: DeviceStorage): OfflineLineStore {
  const line = externalStore<OfflineLine>(null)
  // Read when the page opens, not when the download ends: every page that is open at the end of the
  // first download says it, and no page that opens later.
  let readySaid = false
  try {
    readySaid = device.getItem(READY_SAID_KEY) !== null
  } catch {
    // Storage can be switched off. It is then said again after the next first download.
  }
  const rememberReadySaid = () => {
    readySaid = true
    try {
      device.setItem(READY_SAID_KEY, new Date().toISOString())
    } catch {
      // See above.
    }
  }
  return {
    get: line.get,
    subscribe: line.subscribe,
    hear(progress) {
      if (progress.state === 'saving') {
        line.set({ says: 'saving', percent: percentKept(progress) })
      } else if (progress.state === 'stopped') {
        // No connection: the line claims no progress. The next try brings it back.
        line.set(null)
      } else if (line.get()?.says === 'ready') {
        // The end, heard a second time by a page that had asked how far the download is.
      } else if (progress.first && !readySaid) {
        rememberReadySaid()
        line.set({ says: 'ready' })
      } else {
        // The end of a later version's download: the line "A new version is ready" takes over.
        line.set(null)
      }
    },
    downloadLost() {
      if (line.get()?.says === 'saving') line.set(null)
    },
    pageOpened() {
      if (line.get()?.says === 'ready') line.set(null)
    },
  }
}
