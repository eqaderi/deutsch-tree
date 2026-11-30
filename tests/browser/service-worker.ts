/**
 * Helpers for the journeys that let the service worker run
 * (`test.use({ serviceWorkers: 'allow' })`; every other journey blocks it).
 */
import { type ChildProcess, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Page } from '@playwright/test'

/**
 * Waits until the service worker controls the page. It takes control only
 * once it has downloaded the whole site, so from then on the site works offline.
 */
export async function keptForOffline(page: Page): Promise<void> {
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 30_000 })
}

export interface OwnSite {
  /** The address of the site, ending in /deutsch-tree/. */
  url: string
  /**
   * Publishes a new build: changes one file of the site, and its revision in
   * the service worker's list, as a build of the changed content would.
   */
  publish(file: string, change: (text: string) => string): Promise<void>
  stop(): Promise<void>
}

/**
 * A copy of the built site that one test may change, served the way the
 * browser tests serve the site (tests/browser/serve-site.ts) on a free port.
 * The site that playwright.config.ts serves is shared by every journey.
 */
export async function serveOwnSite(): Promise<OwnSite> {
  const root = await mkdtemp(path.join(tmpdir(), 'deutsch-tree-own-site-'))
  const folder = path.join(root, 'site')
  await cp('.browser-test/site', folder, { recursive: true })
  const port = await freePort()
  const server = spawn(process.execPath, ['tests/browser/serve-site.ts', folder, String(port)], { stdio: 'inherit' })
  const url = `http://127.0.0.1:${port}/deutsch-tree/`
  await until(async () => (await fetch(url).catch(() => null))?.ok === true)

  return {
    url,
    async publish(file, change) {
      const before = await readFile(path.join(folder, file), 'utf8')
      const after = change(before)
      if (after === before) throw new Error(`the change leaves ${file} as it was`)
      await writeFile(path.join(folder, file), after)

      const worker = path.join(folder, 'sw.js')
      const entry = (text: string) => `{"revision":"${md5(text)}","url":"${file}"}`
      const list = await readFile(worker, 'utf8')
      if (!list.includes(entry(before))) throw new Error(`sw.js does not list ${file} at its revision`)
      await writeFile(worker, list.replace(entry(before), entry(after)))
    },
    async stop() {
      await stopped(server)
      await rm(root, { recursive: true, force: true })
    },
  }
}

const md5 = (text: string) => createHash('md5').update(text).digest('hex')

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() =>
        address && typeof address === 'object' ? resolve(address.port) : reject(new Error('no port')),
      )
    })
  })
}

async function until(ready: () => Promise<boolean>): Promise<void> {
  for (let tries = 0; tries < 100; tries++) {
    if (await ready()) return
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error('the site did not start')
}

function stopped(server: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (server.exitCode !== null) resolve()
    server.once('exit', () => resolve())
    server.kill()
  })
}
