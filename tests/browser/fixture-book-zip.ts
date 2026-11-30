/**
 * The fixture book as a book zip, for browser tests that add a book: the
 * synthetic book of tests/pack-builder/fixture.ts, made into a zip by the
 * build command itself (`pnpm pack:build`), never into the project's private/.
 * playwright.config.ts runs this before the tests start.
 *
 *   node tests/browser/fixture-book-zip.ts
 */
import { execFile } from 'node:child_process'
import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { fixtureBook, writeFixtureBook } from '../pack-builder/fixture.ts'

/** The fixture book's zip, for `setInputFiles` in a browser test. Its book id is `fixture-book`. */
export const FIXTURE_BOOK_ZIP = fileURLToPath(new URL('../../.browser-test/books/fixture-book.zip', import.meta.url))

if (import.meta.main) {
  const command = fileURLToPath(new URL('../../src/pack-builder/cli.ts', import.meta.url))
  const folder = path.dirname(FIXTURE_BOOK_ZIP)
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder, { recursive: true })
  const book = await writeFixtureBook(fixtureBook())
  try {
    await promisify(execFile)(process.execPath, [
      command,
      '--exam',
      book.examPdf,
      '--key',
      book.answerKeyPdf,
      '--audio',
      book.audioDir,
      '--name',
      'Fixture book',
      '--out',
      folder,
    ])
  } finally {
    await rm(book.dir, { recursive: true, force: true })
  }
}
