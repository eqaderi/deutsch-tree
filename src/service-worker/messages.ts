/** The message the page sends a waiting service worker when the learner presses Reload: it takes over. */
export const TAKE_OVER = 'take-over'

/**
 * The message a page sends the worker that is downloading the site, to hear how far it is: a page
 * opened in the middle of a download shows the state as it is, not only after the next file.
 */
export const HOW_FAR = 'how-far'

/** How far the download of the site is, counted in files of the worker's list. */
export interface DownloadProgress {
  /** `saving` while it runs, `complete` once every file is kept, `stopped` when a file could not be fetched. */
  state: 'saving' | 'complete' | 'stopped'
  /** How many files of the list are kept, those kept before this download too. */
  kept: number
  /** How many files the list has. */
  total: number
}

/**
 * The share of the files that are kept, in percent, as a whole number. It is
 * rounded down, so it says 100 only once the last file is kept.
 */
export function percentKept({ kept, total }: Pick<DownloadProgress, 'kept' | 'total'>): number {
  return total === 0 ? 100 : Math.floor((kept * 100) / total)
}

/** The message the worker sends the pages while it downloads the site, and in answer to `HOW_FAR`. */
export interface OfflineProgress extends DownloadProgress {
  type: 'offline-progress'
  /** Whether this is the first download on the device: no version of the app is kept whole yet. */
  first: boolean
}

export function isOfflineProgress(message: unknown): message is OfflineProgress {
  return typeof message === 'object' && message !== null && (message as { type?: unknown }).type === 'offline-progress'
}
