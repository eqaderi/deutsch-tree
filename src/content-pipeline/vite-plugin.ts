/**
 * Runs the content pipeline as part of the site build and the dev server, so
 * the app always loads compiled content from `content/` next to index.html.
 *
 * Build: content errors fail the build; the bundle is emitted into the site,
 * with the audio files that its published nodes say (and no other).
 * Dev: the bundle is compiled on the first request for it, served from memory,
 * and compiled again on the first request after a content file changed; audio
 * is served from the content folder. The watcher may report a file that has
 * not changed: one change more than once (on a loaded machine it does), or a
 * file that was there before it started (on Linux it does, when it reads a
 * folder twice). So each compile first notes what every content file is, and
 * a report of a file that is still as noted, or as at its last report,
 * compiles and reloads nothing.
 */
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import type { Plugin } from 'vite'
import { spokenInBundle } from '../audio/index.ts'
import { AUDIO_FOLDER, audioFile } from '../content-model/audio.ts'
import { bundleFiles, compileContent, formatReport } from './index.ts'

/** Where the compiled bundle lives inside the site. */
const SITE_FOLDER = 'content'

export function contentPipeline(contentDir: string): Plugin {
  const compileBundle = async () => {
    const { report, bundle } = await compileContent(contentDir)
    if (!bundle) throw new Error(`\n${formatReport(report)}`)
    return bundle
  }
  const compile = async (): Promise<Map<string, string>> =>
    new Map(bundleFiles(await compileBundle()).map((file) => [`${SITE_FOLDER}/${file.path}`, file.json]))

  return {
    name: 'deutsch-tree:content-pipeline',

    async generateBundle() {
      const bundle = await compileBundle()
      for (const file of bundleFiles(bundle)) {
        this.emitFile({ type: 'asset', fileName: `${SITE_FOLDER}/${file.path}`, source: file.json })
      }
      // The content check has made sure that each of these files exists.
      for (const key of new Set(spokenInBundle(bundle).map((item) => item.key))) {
        const file = audioFile(key)
        this.emitFile({
          type: 'asset',
          fileName: `${SITE_FOLDER}/${file}`,
          source: await readFile(path.join(contentDir, file)),
        })
      }
    },

    configureServer(server) {
      const root = path.resolve(contentDir)
      // The files of the last compile, kept until a content file changes. A failed compile is not kept.
      let compiled: Promise<Map<string, string>> | undefined
      // Each file and folder of the content as it was when the last compile began (noted before the
      // compile reads it) or at its last report since, and the reports still being looked at: a
      // request waits for them, so it never gets files that a reported change has made old.
      let known = new Map<string, string>()
      let reports = Promise.resolve()
      const files = async () => {
        await reports
        compiled ??= (async () => {
          known = await contentState(root)
          return compile()
        })().catch((error: unknown) => {
          compiled = undefined
          throw error
        })
        return compiled
      }
      server.watcher.add(root)
      server.watcher.on('all', (_event, file) => {
        if (!file.startsWith(root + path.sep)) return
        reports = reports.then(async () => {
          const now = await fileState(root, file)
          if ((known.get(file) ?? MISSING) === now) return
          known.set(file, now)
          compiled = undefined
          server.ws.send({ type: 'full-reload' })
        })
      })

      server.middlewares.use(async (request, response, next) => {
        const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
        const start = pathname.indexOf(`/${SITE_FOLDER}/`)
        const audio = pathname.match(new RegExp(`/${SITE_FOLDER}/${AUDIO_FOLDER}/([0-9a-f]+)\\.mp3$`))
        if (audio) {
          const sound = await readFile(path.join(contentDir, audioFile(audio[1] ?? ''))).catch(() => null)
          if (!sound) return response.writeHead(404).end('Not found')
          response.writeHead(200, { 'content-type': 'audio/mpeg' }).end(sound)
          return
        }
        if (start === -1 || !pathname.endsWith('.json')) return next()

        try {
          const json = (await files()).get(decodeURIComponent(pathname.slice(start + 1)))
          if (json === undefined) {
            response.writeHead(404).end('Not found')
            return
          }
          response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' }).end(json)
        } catch (error) {
          server.config.logger.error((error as Error).message)
          response.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end((error as Error).message)
        }
      })
    },
  }
}

const MISSING = 'missing'
const FOLDER = 'folder'
const RECORDING = 'recording'

/**
 * Whether a file is a recording. The compile reads only the names in the audio folder
 * (`src/content-pipeline/audio.ts`), so a recording is noted by its name alone: the
 * real content has thousands, and looking at each would slow every compile.
 */
const isRecording = (root: string, file: string) => path.dirname(path.relative(root, file)) === AUDIO_FOLDER

/**
 * What a file or folder of the content is on disk now, as far as a change to it would show.
 * `listed` says the file was just found in its folder, so a recording needs no look at all.
 */
async function fileState(root: string, file: string, listed = false): Promise<string> {
  const recording = isRecording(root, file)
  if (recording && listed) return RECORDING
  const info = await stat(file).catch(() => undefined)
  if (!info) return MISSING
  if (info.isDirectory()) return FOLDER
  if (recording) return RECORDING
  return [info.ino, info.size, info.mtimeMs, info.ctimeMs].join(':')
}

/**
 * What every file and folder of the content is on disk now. A folder may go while it is read
 * (Vite's cache folder, inside the content when the content is Vite's root, does): it is left out.
 */
async function contentState(root: string, folder = root, state = new Map<string, string>()) {
  const entries = await readdir(folder, { withFileTypes: true }).catch(() => [])
  await Promise.all(
    entries.map(async (entry) => {
      const file = path.join(folder, entry.name)
      if (entry.isDirectory()) {
        state.set(file, FOLDER)
        await contentState(root, file, state)
      } else {
        state.set(file, await fileState(root, file, true))
      }
    }),
  )
  return state
}
