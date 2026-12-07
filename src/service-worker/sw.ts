/**
 * The service worker: it keeps the whole built site in the browser, so the
 * app works with no connection after its first open (spec #193, ticket #195).
 *
 * - Installing it downloads every file of the site that the build listed in
 *   `self.__WB_MANIFEST` (vite.config.ts), several at a time. A file already
 *   kept at the same revision is not downloaded again, so an update fetches
 *   only what changed, and a first download cut short goes on where it stopped.
 *   The download itself is download.ts. While it runs, the worker tells the
 *   pages how many files of the list are kept, for the line "Saving for
 *   offline use: 42%" (src/app/offlineLine.ts), and answers a page that asks.
 * - A new version waits. The page shows "A new version is ready · Reload";
 *   only Reload sends the message that lets it take over (src/app/newVersion.ts).
 * - It answers every request for a file of the site from what it keeps, and a
 *   request for part of a file (iOS Safari asks for a recording in parts) with
 *   that part. Anything else goes to the network as it would without it.
 *
 * It uses only what iOS Safari has had since 11.3: the Cache API, fetch,
 * skipWaiting, clients.claim, clients.matchAll and postMessage. It never touches local storage,
 * where progress is kept.
 */
import { createPartialResponse } from 'workbox-range-requests'
import { downloadSite, type SiteFile } from './download.ts'
import { HOW_FAR, type OfflineProgress, TAKE_OVER } from './messages.ts'

declare const self: ServiceWorkerGlobalScope & {
  /** The files of the site, written in by the build (vite-plugin-pwa, injectManifest). */
  __WB_MANIFEST: { url: string; revision: string | null }[]
}

// One cache per copy of the site: GitHub Pages serves other sites from the same origin.
const CACHE = `deutsch-tree ${self.registration.scope}`

const files: SiteFile[] = self.__WB_MANIFEST.map(({ url, revision }) => {
  const address = new URL(url, self.registration.scope).href
  return revision
    ? { address, key: `${address}?revision=${revision}`, fixed: false }
    : { address, key: address, fixed: true }
})
const keyOf = new Map(files.map((file) => [file.address, file.key]))

/** How far the download is, as the pages were last told; null before it has counted what is kept. */
let latest: OfflineProgress | null = null
/** Ends when every message so far has been sent to the pages. */
let told: Promise<void> = Promise.resolve()

self.addEventListener('install', (event) => {
  // With no version active yet, this is the first download on the device.
  const first = self.registration.active === null
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        downloadSite(files, {
          cache,
          fetch: (address, options) => fetch(address, options),
          tell: (progress) => tellPages({ type: 'offline-progress', first, ...progress }),
        }),
      )
      // The pages hear the end before the worker goes on, or is dropped.
      .finally(() => told),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([dropOtherVersions(), self.clients.claim()]))
})

self.addEventListener('message', (event) => {
  if (event.data === TAKE_OVER) void self.skipWaiting()
  // A page opened in the middle of the download. Before the first count there is nothing to say yet,
  // and the first report then reaches that page with the others.
  if (event.data === HOW_FAR && latest) event.source?.postMessage(latest)
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const key = keyOf.get(siteAddress(event.request.url))
  if (key) event.respondWith(answer(event.request, key))
})

/**
 * Tells every open page how far the download is, also the pages this worker does not control yet:
 * while it downloads, it controls none. One message after the other, so that the last one a page
 * hears is the last one sent.
 */
function tellPages(progress: OfflineProgress): void {
  latest = progress
  told = told
    .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
    .then((pages) => {
      for (const page of pages) page.postMessage(progress)
    })
    // A page that cannot be told shows no line; the download goes on.
    .catch(() => {})
}

/** Drops every kept file that is not part of this version of the site. */
async function dropOtherVersions(): Promise<void> {
  const cache = await caches.open(CACHE)
  const wanted = new Set(files.map((file) => file.key))
  for (const request of await cache.keys()) {
    if (!wanted.has(request.url)) await cache.delete(request)
  }
}

/** The address of the file a request is for: no search or hash, and a folder stands for its index.html. */
function siteAddress(requested: string): string {
  const url = new URL(requested)
  url.search = ''
  url.hash = ''
  if (url.pathname.endsWith('/')) url.pathname += 'index.html'
  return url.href
}

async function answer(request: Request, key: string): Promise<Response> {
  const cache = await caches.open(CACHE)
  const kept = await cache.match(key)
  // Not downloaded yet (the first download is still running): the network answers.
  if (!kept) return fetch(request)
  return request.headers.has('range') ? createPartialResponse(request, kept) : kept
}
