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
 */
import { useSyncExternalStore } from 'react'
import { TAKE_OVER } from '../service-worker/messages.ts'

let waiting: ServiceWorker | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether a new version of the app has been downloaded and waits for Reload. */
export function useNewVersion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => waiting !== null,
    () => false,
  )
}

/** Lets the waiting version take over, and reloads the page once it has. */
export function switchToNewVersion(): void {
  if (!waiting) return
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
  waiting.postMessage(TAKE_OVER)
}

function offer(worker: ServiceWorker): void {
  waiting = worker
  for (const listener of listeners) listener()
}

async function register(): Promise<void> {
  const registration = await navigator.serviceWorker.register('./sw.js')
  // A worker that waits while an older one controls the page is a new version. The first one
  // takes control as soon as it has downloaded the site, and is no news.
  const offerWaiting = () => {
    if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting)
  }
  const watch = (worker: ServiceWorker | null) => {
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') offerWaiting()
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
