import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { type Unzipped, unzipSync, type Zippable, zipSync } from 'fflate'
import { beforeAll, expect, test } from 'vitest'
import { type BookFile, DamagedFile, openBookZip } from '../../src/book-store/read-book-zip.ts'
import { buildPack } from '../../src/pack-builder/index.ts'
import { fixtureBook, writeFixtureBook } from '../pack-builder/fixture.ts'

/**
 * The book store's reading of a zip, on the fixture book made into a zip by
 * the build command. Storing the files in the browser is covered by the
 * browser journeys in tests/browser/books.spec.ts.
 */

let zip: Uint8Array
let entries: Unzipped

beforeAll(async () => {
  const book = await writeFixtureBook(fixtureBook())
  const { written } = await buildPack({
    examPdf: book.examPdf,
    answerKeyPdf: book.answerKeyPdf,
    audioDir: book.audioDir,
    name: 'Fixture book',
    outDir: await mkdtemp(path.join(tmpdir(), 'deutsch-tree-book-zip-')),
    zip: true,
  })
  zip = new Uint8Array(await readFile(written as string))
  entries = unzipSync(zip)
})

async function bytesOf(file: BookFile): Promise<Uint8Array> {
  return new Uint8Array(await new Response(file.open()).arrayBuffer())
}

const json = (bytes: Uint8Array | undefined) => JSON.parse(new TextDecoder().decode(bytes))

/** The fixture book's entries with some changed: `undefined` leaves one out. */
function changed(changes: Record<string, Uint8Array<ArrayBuffer> | undefined>): Unzipped {
  const next: Unzipped = { ...entries }
  for (const [name, bytes] of Object.entries(changes)) {
    if (bytes === undefined) delete next[name]
    else next[name] = bytes
  }
  return next
}

const stored = (files: Unzipped) => new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>])

test("a zip from the build command opens as its book, with every file the description names and each file's bytes", async () => {
  const opened = await openBookZip(new Blob([zip as Uint8Array<ArrayBuffer>]))
  if (!('book' in opened)) throw new Error(JSON.stringify(opened.problems))

  expect(opened.book.description).toMatchObject({ id: 'fixture-book', name: 'Fixture book', examCount: 2 })
  expect(opened.book.answerKey).toEqual(json(entries['answers.json']))
  expect(opened.book.files.map((file) => file.path)).toEqual(Object.keys(entries))
  expect(opened.book.size).toBe(Object.values(entries).reduce((total, bytes) => total + bytes.length, 0))
  for (const file of opened.book.files) {
    expect(file.size, file.path).toBe(entries[file.path]?.length)
    expect(await bytesOf(file), file.path).toEqual(entries[file.path])
  }
})

test('a book zipped by hand opens too: inside one folder, compressed, with what macOS adds', async () => {
  const byHand: Zippable = {
    'my book/': [new Uint8Array(), { level: 0 }],
    '__MACOSX/my book/._pack.json': [new Uint8Array([0, 5, 22, 7]), { level: 0 }],
    'my book/.DS_Store': [new Uint8Array([1, 2, 3]), { level: 0 }],
  }
  for (const [name, bytes] of Object.entries(entries)) byHand[`my book/${name}`] = [bytes, { level: 6 }]
  const opened = await openBookZip(new Blob([zipSync(byHand) as Uint8Array<ArrayBuffer>]))
  if (!('book' in opened)) throw new Error(JSON.stringify(opened.problems))

  expect(opened.book.description.id).toBe('fixture-book')
  expect(opened.book.files.map((file) => file.path)).toEqual(Object.keys(entries))
  for (const file of opened.book.files) expect(await bytesOf(file), file.path).toEqual(entries[file.path])
})

test('a file whose bytes were damaged after the zip was made fails when it is read', async () => {
  const damaged = new Uint8Array(zip)
  const name = new TextEncoder().encode('exams/01/hoeren-2.mp3')
  // The entry's own local header: the name follows a 30-byte header that starts with PK\3\4.
  let at = 0
  for (;;) {
    at = Buffer.from(damaged).indexOf(name, at + 1)
    if (Buffer.from(damaged).readUInt32LE(at - 30) === 0x04034b50) break
  }
  damaged[at + name.length + 100] = (damaged[at + name.length + 100] as number) ^ 0xff

  const opened = await openBookZip(new Blob([damaged]))
  if (!('book' in opened)) throw new Error(JSON.stringify(opened.problems))
  const recording = opened.book.files.find((file) => file.path === 'exams/01/hoeren-2.mp3') as BookFile
  await expect(bytesOf(recording)).rejects.toEqual(new DamagedFile('exams/01/hoeren-2.mp3'))
  const other = opened.book.files.find((file) => file.path === 'exams/01/hoeren-1.mp3') as BookFile
  expect(await bytesOf(other)).toEqual(entries['exams/01/hoeren-1.mp3'])
})

test('a file that is not a zip, or a zip that is not a whole book, gives its problems and no book', async () => {
  expect(await openBookZip(new Blob(['%PDF-1.7 not a zip at all']))).toEqual({ problems: [{ kind: 'not-a-zip' }] })
  expect(await openBookZip(stored(changed({ 'pack.json': undefined })))).toEqual({
    problems: [{ kind: 'no-description' }],
  })
  expect(await openBookZip(stored(changed({ 'exams/02/hoeren-3.mp3': undefined })))).toEqual({
    problems: [{ kind: 'file-missing', file: 'exams/02/hoeren-3.mp3' }],
  })

  const key = json(entries['answers.json'])
  key.exams[0].modules[0].parts[0].answers[0].answer = 'z'
  key.exams[1].modules[1].parts.pop()
  const mismatch = await openBookZip(stored(changed({ 'answers.json': new TextEncoder().encode(JSON.stringify(key)) })))
  expect(mismatch).toEqual({
    problems: [
      {
        kind: 'answer-key-mismatch',
        details: [
          expect.stringMatching(/^exam 1, lesen, part 1, item \d+: the answer "z" is not one of its choices$/),
          'exam 2, hoeren, part 4: no answers',
        ],
      },
    ],
  })
})
