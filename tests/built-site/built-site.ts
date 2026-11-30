import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const repository = fileURLToPath(new URL('../..', import.meta.url))

/**
 * Builds the site with the project's own Vite config from the fixture content
 * into a temporary folder, and gives back that folder. Call it once per test
 * file, in `beforeAll`: a build takes a few seconds.
 */
export async function buildSite(): Promise<string> {
  const outDir = await mkdtemp(path.join(tmpdir(), 'deutsch-tree-built-site-'))
  const contentDir = process.env.CONTENT_DIR
  // vite.config.ts reads the content folder when it loads.
  process.env.CONTENT_DIR = 'tests/fixtures/content'
  try {
    await build({
      root: repository,
      configFile: path.join(repository, 'vite.config.ts'),
      logLevel: 'silent',
      build: { outDir, emptyOutDir: true },
    })
  } finally {
    if (contentDir === undefined) delete process.env.CONTENT_DIR
    else process.env.CONTENT_DIR = contentDir
  }
  return outDir
}
