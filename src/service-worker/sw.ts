/**
 * The service worker: it keeps the whole built site in the browser, so the
 * app works with no connection after its first open (spec #193, ticket #195).
 *
 * - Installing it downloads every file of the site that the build listed in
 *   `self.__WB_MANIFEST` (vite.config.ts), several at a time. A file already
 *   kept at the same revision is not downloaded again, so an update fetches
 *   only what changed, and a first download cut short goes on where it stopped.
 * - A new version waits. The page shows "A new version is ready · Reload";
 *   only Reload sends the message that lets it take over (src/app/newVersion.ts).
 * - It answers every request for a file of the site from what it keeps, and a
 *   request for part of a file (iOS Safari asks for a recording in parts) with
 *   that part. Anything else goes to the network as it would without it.
 *
 * It uses only what iOS Safari has had since 11.3: the Cache API, fetch,
 * skipWaiting, clients.claim and postMessage. It never touches local storage,
 * where progress is kept.
 */
import { createPartialResponse } from 'workbox-range-requests'
import { TAKE_OVER } from './messages.ts'

declare const self: ServiceWorkerGlobalScope & {
  /** The files of the site, written in by the build (vite-plugin-pwa, injectManifest). */
  __WB_MANIFEST: { url: string; revision: string | null }[]
}

/** How many files are downloaded at once. */
const PARALLEL_DOWNLOADS = 8

// One cache per copy of the site: GitHub Pages serves other sites from the same origin.
const CACHE = `deutsch-tree ${self.registration.scope}`

interface SiteFile {
  /** Its address, without search or hash. */
  address: string
  /** Its key in the cache: the address with the file's revision, so each version of a file is kept apart. */
  key: string
  /** Whether its address names one version only (a file name with a hash in it), so the HTTP cache may answer it. */
  fixed: boolean
}

const files: SiteFile[] = self.__WB_MANIFEST.map(({ url, revision }) => {
  const address = new URL(url, self.registration.scope).href
  return revision
    ? { address, key: `${address}?revision=${revision}`, fixed: false }
    : { address, key: address, fixed: true }
})
const keyOf = new Map(files.map((file) => [file.address, file.key]))

self.addEventListener('install', (event) => {
  event.waitUntil(downloadSite())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([dropOtherVersions(), self.clients.claim()]))
})

self.addEventListener('message', (event) => {
  if (event.data === TAKE_OVER) void self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const key = keyOf.get(siteAddress(event.request.url))
  if (key) event.respondWith(answer(event.request, key))
})

/** Downloads every file of the site that the cache does not hold yet. Fails if any one fails, so a worker never takes over with a gap. */
async function downloadSite(): Promise<void> {
  const cache = await caches.open(CACHE)
  const kept = new Set((await cache.keys()).map((request) => request.url))
  const missing = files.filter((file) => !kept.has(file.key))
  let next = 0
  let failed = false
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
    }
  }
  await Promise.all(Array.from({ length: PARALLEL_DOWNLOADS }, download))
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
