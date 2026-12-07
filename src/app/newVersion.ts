/**
 * The page's side of the service worker (src/service-worker/sw.ts), which
 * keeps the whole site for offline use.
 *
 * `keepSiteForOffline` registers the worker; only the built site has one, so
 * `pnpm dev` runs without it. When a newer version of the site has been
 * downloaded, its worker waits, and `useNewVersion` says so. Nothing switches
 * on its own: only `switchToNewVersion` (the learner's Reload) lets the new
 * worker take over, and then reloads the page. Progress, in local storage, is
 * never touched by either.
 *
 * While a worker downloads the site, it says how far it is, and
 * `useBottomLine` gives the line at the bottom of every page what to say:
 * the download (offlineLine.ts), or the new version that waits.
 */
import { useSyncExternalStore } from 'react'
import { HOW_FAR, isOfflineProgress, TAKE_OVER } from '../service-worker/messages.ts'
import { externalStore } from './externalStore.ts'
import { type BottomLine, bottomLine, offlineLine } from './offlineLine.ts'

/** The new version's worker, once it waits for Reload. */
const waiting = externalStore<ServiceWorker | null>(null)

/** Whether a new version of the app has been downloaded and waits for Reload. */
export function useNewVersion(): boolean {
  return useSyncExternalStore(
    waiting.subscribe,
    () => waiting.get() !== null,
    () => false,
  )
}

/** What the download says. Its device storage is local storage, which may be switched off: offlineLine.ts expects that. */
const offline = offlineLine({
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
})

/** What the one line at the bottom of every page says, or null for no line. */
export function useBottomLine(): BottomLine {
  const newVersion = useNewVersion()
  const download = useSyncExternalStore(offline.subscribe, offline.get, () => null)
  return bottomLine(newVersion, download)
}

/** The learner opened another page of the app: what the line said once is gone. */
export function pageOpened(): void {
  offline.pageOpened()
}

/** Lets the waiting version take over, and reloads the page once it has. */
export function switchToNewVersion(): void {
  const worker = waiting.get()
  if (!worker) return
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
  worker.postMessage(TAKE_OVER)
}

async function register(): Promise<void> {
  // A worker that downloads the site tells every open page how far it is.
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (isOfflineProgress(event.data)) offline.hear(event.data)
  })
  const registration = await navigator.serviceWorker.register('./sw.js')
  // A worker that waits while an older one controls the page is a new version. The first one
  // takes control as soon as it has downloaded the site, and is no news.
  const offerWaiting = () => {
    if (registration.waiting && navigator.serviceWorker.controller) waiting.set(registration.waiting)
  }
  const watch = (worker: ServiceWorker | null) => {
    if (!worker) return
    // It may be in the middle of its download, begun before this page opened: the page asks how far it is.
    worker.postMessage(HOW_FAR)
    let downloaded = false
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') {
        downloaded = true
        offerWaiting()
      }
      // Dropped before it had everything, perhaps without a word: the line must not go on claiming progress.
      if (worker.state === 'redundant' && !downloaded) offline.downloadLost()
    })
  }
  offerWaiting()
  // The browser may have found the new version before this page asked.
  watch(registration.installing)
  registration.addEventListener('updatefound', () => watch(registration.installing))
  // The browser looks for a new version when the page loads. An installed app may stay open
  // for days, so it looks again whenever the learner comes back to it.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => {})
  })
}

/** Registers the service worker of the built site, once the page has loaded. */
export function keepSiteForOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const start = () => {
    register().catch(() => {
      // Without a worker the app works as a plain website: online only, never told of updates.
    })
  }
  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start, { once: true })
}
