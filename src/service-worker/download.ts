/**
 * The download of the site, as the service worker runs it when it is
 * installed (sw.ts): every file of the list that is not kept yet, several at
 * a time, and a report of how far it is for the line the pages show
 * (src/app/offlineLine.ts). It gets the cache and the network from the
 * worker, so it can be tested without one.
 */
import { type DownloadProgress, percentKept } from './messages.ts'

/** How many files are downloaded at once. */
const PARALLEL_DOWNLOADS = 8

export interface SiteFile {
  /** Its address, without search or hash. */
  address: string
  /** Its key in the cache: the address with the file's revision, so each version of a file is kept apart. */
  key: string
  /** Whether its address names one version only (a file name with a hash in it), so the HTTP cache may answer it. */
  fixed: boolean
}

export interface Download {
  /** Where the files are kept: the worker's cache. */
  cache: {
    keys(): Promise<readonly { url: string }[]>
    put(key: string, response: Response): Promise<void>
  }
  fetch(address: string, options: RequestInit): Promise<Response>
  /** Called with how far the download is: at its start, as files are kept, and at its end. */
  tell(progress: DownloadProgress): void
}

/** Downloads every file of the site that the cache does not hold yet. Fails if any one fails, so a worker never takes over with a gap. */
export async function downloadSite(files: SiteFile[], { cache, fetch, tell }: Download): Promise<void> {
  const keptBefore = new Set((await cache.keys()).map((request) => request.url))
  const missing = files.filter((file) => !keptBefore.has(file.key))
  const total = files.length
  let kept = total - missing.length
  // A page shows whole percents, so that is how often it is told: about a hundred times, not once for each file.
  let told = percentKept({ kept, total })
  if (kept < total) tell({ state: 'saving', kept, total })
  let next = 0
  let failed = false
  // Once it has said that it stopped, it says no more: the downloads beside the lost one may still end.
  let stopped = false
  const download = async () => {
    while (!failed && next < missing.length) {
      const file = missing[next++] as SiteFile
      // A file with a revision is asked of the server: the HTTP cache may still hold its older version.
      const response = await fetch(file.address, {
        cache: file.fixed ? 'default' : 'reload',
        credentials: 'same-origin',
      })
      if (response.status !== 200) {
        failed = true
        throw new Error(`${file.address} answered ${response.status}`)
      }
      await cache.put(file.key, response)
      kept += 1
      const percent = percentKept({ kept, total })
      if (percent !== told && kept < total && !stopped) {
        told = percent
        tell({ state: 'saving', kept, total })
      }
    }
  }
  try {
    await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, download))
  } catch (error) {
    stopped = true
    tell({ state: 'stopped', kept, total })
    throw error
  }
  tell({ state: 'complete', kept, total })
}
