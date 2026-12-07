/**
 * Serves a built site the way GitHub Pages does: plain files under
 * /deutsch-tree/, and a 404 for every path that is not a file. There is no
 * fallback to index.html, so a link that would break on GitHub Pages breaks
 * here too.
 *
 *   node tests/browser/serve-site.ts <folder> <port>
 *
 * A journey that started it with a channel to it (`serveOwnSite` in
 * service-worker.ts) may hold files back, so that a download can be watched
 * in the middle: see `Order`.
 */
import { readFile } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import path from 'node:path'

const [folder, port] = process.argv.slice(2)
if (!folder || !port) throw new Error('usage: serve-site.ts <folder> <port>')

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.pdf': 'application/pdf',
  '.wasm': 'application/wasm',
}

const site = path.resolve(folder)

/** The file a path stands for, or null when it is outside what is served. */
function fileFor(pathname: string): string | null {
  const prefix = '/deutsch-tree/'
  if (!pathname.startsWith(prefix)) return null
  const file = path.resolve(site, decodeURIComponent(pathname.slice(prefix.length)) || 'index.html')
  return file.startsWith(site + path.sep) ? file : null
}

/**
 * What a journey may tell the server:
 * - `hold`: from now on, a request for a file whose path contains this text waits.
 * - `release`: the waiting requests are answered, and nothing is held any more.
 * - `cut`: the waiting requests end with no answer, as when the connection is lost, and so does every
 *   later request for such a file (a browser asks once more by itself), until `hold` or `release`.
 * The server answers each order with `done`.
 */
export type Order = { hold: string } | { release: true } | { cut: true }

/** The text in the path of the files that are held back or cut off, and which of the two. */
let held: { part: string; cut: boolean } | null = null
const waiting: { response: ServerResponse; answer: () => void }[] = []

process.on('message', (order: Order) => {
  if ('hold' in order) held = { part: order.hold, cut: false }
  else if ('cut' in order) held = held && { ...held, cut: true }
  else held = null
  if (!('hold' in order)) {
    for (const { response, answer } of waiting.splice(0)) {
      if ('cut' in order) response.destroy()
      else answer()
    }
  }
  process.send?.('done')
})

createServer(async (request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost')
  const file = fileFor(pathname)
  if (file === null) {
    response.writeHead(404).end('Not found')
    return
  }
  if (held?.part !== undefined && pathname.includes(held.part)) {
    if (held.cut) {
      response.destroy()
      return
    }
    await new Promise<void>((answer) => waiting.push({ response, answer }))
    if (response.destroyed) return
  }
  try {
    const body = await readFile(file)
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch {
    response.writeHead(404).end('Not found')
  }
}).listen(Number(port), '127.0.0.1')
