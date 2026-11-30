import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { unzipSync } from 'fflate'
import { expect, test } from 'vitest'
import { packAnswerKeySchema, packDescriptionSchema } from '../../src/content-model/pack.ts'
import { buildPack } from '../../src/pack-builder/index.ts'
import { fixtureBook, fixturePageNumbers, writeFixtureBook } from './fixture.ts'

const cli = fileURLToPath(new URL('../../src/pack-builder/cli.ts', import.meta.url))

/**
 * Runs the command from a temporary folder standing in for the project, so
 * the pack lands in that folder's `private/` and never in the repository's.
 */
async function run(args: string[]) {
  const project = await mkdtemp(path.join(tmpdir(), 'deutsch-tree-project-'))
  const result = await promisify(execFile)(process.execPath, [cli, ...args], { cwd: project }).then(
    ({ stdout, stderr }) => ({ code: 0, output: stdout + stderr }),
    (error: { code: number; stdout: string; stderr: string }) => ({
      code: error.code,
      output: error.stdout + error.stderr,
    }),
  )
  return { ...result, project }
}

/** A zip's entries by name, read with a zip library of its own, and how each is stored. */
async function readZip(file: string) {
  const methods: Record<string, number> = {}
  const entries = unzipSync(await readFile(file), {
    filter: (entry) => {
      methods[entry.name] = entry.compression
      return true
    },
  })
  return { entries, methods }
}

/** Writes an entry to a temporary file, for helpers that read a file. */
async function saved(bytes: Uint8Array | undefined) {
  const file = path.join(await mkdtemp(path.join(tmpdir(), 'deutsch-tree-entry-')), 'entry')
  await writeFile(file, bytes ?? new Uint8Array())
  return file
}

const json = (bytes: Uint8Array | undefined) => JSON.parse(new TextDecoder().decode(bytes))

test('one command turns an exam PDF, an answer-key PDF and an audio folder into one book zip in private/', async () => {
  const book = await writeFixtureBook(fixtureBook())

  const { code, output, project } = await run([
    '--exam',
    book.examPdf,
    '--key',
    book.answerKeyPdf,
    '--audio',
    book.audioDir,
    '--name',
    'Fixture book',
  ])

  expect(output).toContain('2 exams')
  // The repaired misprint is pointed out, so the learner can check it against the book.
  expect(output).toMatch(/Exam 2, Lesen Teil 2: item 9 is printed as 8/)
  expect(output).toContain(path.join('private', 'fixture-book.zip'))
  expect(code).toBe(0)
  // One file, named after the book's id: nothing else is left beside it.
  expect(await readdir(path.join(project, 'private'))).toEqual(['fixture-book.zip'])

  const { entries, methods } = await readZip(path.join(project, 'private', 'fixture-book.zip'))
  const description = packDescriptionSchema.parse(json(entries['pack.json']))
  expect(description).toMatchObject({ id: 'fixture-book', name: 'Fixture book', examCount: 2 })
  expect(packAnswerKeySchema.safeParse(json(entries['answers.json'])).error).toBeUndefined()
  // The book format and nothing else: the two JSON files and every file the description names.
  const named = description.exams.flatMap((exam) => [
    exam.pagesFile,
    ...exam.modules.flatMap((module) => module.parts.flatMap((part) => part.recordings.map((r) => r.file))),
  ])
  expect(named).toHaveLength(2 + 8)
  expect(Object.keys(entries).sort()).toEqual(['answers.json', 'pack.json', ...named].sort())
  expect(await fixturePageNumbers(await saved(entries['exams/02/pages.pdf']))).toEqual([
    14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
  ])
  expect(Buffer.from(entries['exams/02/hoeren-3.mp3'] as Uint8Array)).toEqual(
    await readFile(path.join(book.audioDir, 'Modelltest-2-Hoeren-Teil-3.mp3')),
  )
  // Stored, not compressed, so the app can read each entry as it streams in.
  expect(new Set(Object.values(methods))).toEqual(new Set([0]))
})

test('when the book does not add up, the command prints every problem, fails and writes nothing', async () => {
  const broken = fixtureBook()
  broken.recordings.push('Bonus track.mp3')
  broken.keyPages = broken.keyPages.slice(0, 1)
  const book = await writeFixtureBook(broken)

  const { code, output, project } = await run([
    '--exam',
    book.examPdf,
    '--key',
    book.answerKeyPdf,
    '--audio',
    book.audioDir,
    '--name',
    'Fixture book',
  ])

  expect(code).toBe(1)
  expect(output).toContain('No pack was written')
  expect(output).toContain('Exam 2: no heading for this exam in the answer key')
  expect(output).toContain('"Bonus track.mp3"')
  expect(await readdir(project)).toEqual([])
})

test("the command reads a book's profile from a file", async () => {
  const book = await writeFixtureBook(fixtureBook())
  const profile = path.join(book.dir, 'profile.yaml')
  await writeFile(profile, 'exams: 3\n')

  const { code, output } = await run([
    '--exam',
    book.examPdf,
    '--key',
    book.answerKeyPdf,
    '--audio',
    book.audioDir,
    '--name',
    'Fixture book',
    '--profile',
    profile,
  ])

  expect(code).toBe(1)
  expect(output).toContain('The profile says the book has 3 exams, but 2 exam headings were found')
})

test('the command explains itself when an input is missing', async () => {
  const { code, output } = await run(['--name', 'Fixture book'])

  expect(code).toBe(2)
  expect(output).toContain('--exam')
  expect(output).toContain('--key')
  expect(output).toContain('--audio')
})

test('a pack folder that is already built becomes the same zip as a direct build', async () => {
  const book = await writeFixtureBook(fixtureBook())
  const direct = await run([
    '--exam',
    book.examPdf,
    '--key',
    book.answerKeyPdf,
    '--audio',
    book.audioDir,
    '--name',
    'Fixture book',
  ])
  // A book built before there were zips: a pack folder in a packs folder.
  const packs = await mkdtemp(path.join(tmpdir(), 'deutsch-tree-packs-'))
  const { packDir } = await buildPack({
    examPdf: book.examPdf,
    answerKeyPdf: book.answerKeyPdf,
    audioDir: book.audioDir,
    name: 'Fixture book',
    outDir: packs,
  })
  // A file the system left in the folder is not part of the book.
  await writeFile(path.join(packDir as string, '.DS_Store'), 'not a book file')

  const { code, output, project } = await run(['--folder', packDir as string])

  expect(output).toContain(path.join('private', 'fixture-book.zip'))
  expect(code).toBe(0)
  expect(await readdir(path.join(project, 'private'))).toEqual(['fixture-book.zip'])
  const fromFolder = await readZip(path.join(project, 'private', 'fixture-book.zip'))
  const fromBuild = await readZip(path.join(direct.project, 'private', 'fixture-book.zip'))
  expect(Object.keys(fromFolder.entries)).toEqual(Object.keys(fromBuild.entries))
  expect(fromFolder.entries).toEqual(fromBuild.entries)
  expect(fromFolder.methods).toEqual(fromBuild.methods)
})

test('a pack folder with a missing recording or a broken answer key gives no zip', async () => {
  const book = await writeFixtureBook(fixtureBook())
  const { packDir } = await buildPack({
    examPdf: book.examPdf,
    answerKeyPdf: book.answerKeyPdf,
    audioDir: book.audioDir,
    name: 'Fixture book',
    outDir: await mkdtemp(path.join(tmpdir(), 'deutsch-tree-packs-')),
  })
  await rm(path.join(packDir as string, 'exams', '02', 'hoeren-3.mp3'))
  await writeFile(path.join(packDir as string, 'answers.json'), '{"format": 1, "exams": []}')

  const { code, output, project } = await run(['--folder', packDir as string])

  expect(code).toBe(1)
  expect(output).toContain('No zip was written')
  expect(output).toContain('exams/02/hoeren-3.mp3')
  expect(output).toContain('answers.json: repairs')
  expect(await readdir(project)).toEqual([])
})
