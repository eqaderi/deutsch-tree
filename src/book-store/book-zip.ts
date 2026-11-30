/**
 * Reads a book zip (docs/private-packs.md, "The book zip") and checks that
 * it holds a book, without holding the zip, or any file in it, in memory
 * whole. It works on a `Blob`, so it runs in the browser on the file the
 * learner chose and in Node in the tests.
 *
 * Only the end of the zip (its central directory) and the two JSON files are
 * read here. The other files are handed out as streams that the book store
 * copies; each stream checks its file's size and CRC-32 as it goes, and fails
 * when they do not match.
 *
 * Zips made by the build command are stored, at the top level. A zip that a
 * learner made by hand is read too: the book may sit inside one folder, its
 * files may be compressed (deflate), and macOS's `__MACOSX/` and `.DS_Store`
 * entries are left out.
 */

import type { z } from 'zod'
import {
  answerKeyMismatches,
  PACK_ANSWER_KEY_FILE,
  PACK_DESCRIPTION_FILE,
  type PackAnswerKey,
  type PackDescription,
  packAnswerKeySchema,
  packDescriptionSchema,
  packFiles,
} from '../content-model/pack.ts'

/**
 * Why a zip is not added as a book. Several can come at once. The page turns
 * each into a message in the learner's language.
 */
export type BookProblem =
  /** The file is not a zip, or its end is cut off. */
  | { kind: 'not-a-zip' }
  /** A zip, but one this reader cannot read: encrypted, ZIP64, or compressed in a way other than deflate. */
  | { kind: 'unsupported-zip'; file?: string }
  /** No pack.json at the top level or inside one folder. */
  | { kind: 'no-description' }
  /** pack.json is there but is not a description of a book. */
  | { kind: 'description-unreadable'; details: string[] }
  | { kind: 'no-answer-key' }
  | { kind: 'answer-key-unreadable'; details: string[] }
  /** A file that pack.json names is not in the zip. */
  | { kind: 'file-missing'; file: string }
  /** The answer key does not fit the description's exams, parts and items. */
  | { kind: 'answer-key-mismatch'; details: string[] }
  /** A file in the zip is not what its zip entry says it is: the zip is damaged. */
  | { kind: 'damaged'; file: string }
  /** A book with the same id is already added; adding again with `replace` replaces it. */
  | { kind: 'already-added'; id: string; name: string }
  /** The browser's storage has no room for the book. */
  | { kind: 'no-room' }
  /** This browser cannot keep files for a site. */
  | { kind: 'no-storage' }
  /** Anything else that went wrong while the book was stored. */
  | { kind: 'not-stored'; details: string[] }

/** One file of the book, as the zip holds it. */
export interface BookFile {
  /** Its path in the book, as pack.json names it, for example `exams/01/pages.pdf`. */
  path: string
  /** Its size once read, in bytes. */
  size: number
  /** Its bytes, read from the zip as they are needed. The stream fails with `DamagedFile` when they are not what the zip says. */
  open(): ReadableStream<Uint8Array>
}

/** A zip that holds a book which passed every check. */
export interface BookInZip {
  description: PackDescription
  answerKey: PackAnswerKey
  /** pack.json, answers.json, then every file pack.json names, in the order of the zip format. */
  files: BookFile[]
  /** All files together, in bytes. */
  size: number
}

export type OpenedBookZip = { book: BookInZip } | { problems: BookProblem[] }

/** Raised by a file's stream when the bytes in the zip are not the file the zip lists. */
export class DamagedFile extends Error {
  readonly file: string
  constructor(file: string) {
    super(`${file} in the zip is damaged`)
    this.file = file
  }
}

interface Entry {
  name: string
  flags: number
  method: number
  crc: number
  compressedSize: number
  size: number
  localHeader: number
}

const END_OF_DIRECTORY = 0x06054b50
const DIRECTORY_HEADER = 0x02014b50
const LOCAL_HEADER = 0x04034b50
/** The end record is 22 bytes, followed by a comment of at most 65535. */
const MOST_END = 22 + 0xffff
const STORED = 0
const DEFLATED = 8
const ENCRYPTED = 0x0001

async function bytesOf(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer())
}

/** The zip's entries, from its central directory; undefined when it has none to read. */
async function readDirectory(zip: Blob): Promise<Entry[] | 'zip64' | undefined> {
  const tailStart = Math.max(0, zip.size - MOST_END)
  const tail = await bytesOf(zip, tailStart, zip.size)
  let end = -1
  for (let at = tail.byteLength - 22; at >= 0; at--) {
    if (tail.getUint32(at, true) === END_OF_DIRECTORY) {
      end = at
      break
    }
  }
  if (end < 0) return undefined
  const count = tail.getUint16(end + 10, true)
  const length = tail.getUint32(end + 12, true)
  const start = tail.getUint32(end + 16, true)
  if (count === 0xffff || length === 0xffff_ffff || start === 0xffff_ffff) return 'zip64'
  if (start + length > tailStart + end) return undefined

  const directory = await bytesOf(zip, start, start + length)
  const names = new TextDecoder()
  const entries: Entry[] = []
  let at = 0
  for (let index = 0; index < count; index++) {
    if (at + 46 > directory.byteLength || directory.getUint32(at, true) !== DIRECTORY_HEADER) return undefined
    const nameLength = directory.getUint16(at + 28, true)
    const extraLength = directory.getUint16(at + 30, true)
    const commentLength = directory.getUint16(at + 32, true)
    const name = new Uint8Array(directory.buffer, at + 46, nameLength)
    entries.push({
      name: names.decode(name),
      flags: directory.getUint16(at + 8, true),
      method: directory.getUint16(at + 10, true),
      crc: directory.getUint32(at + 16, true),
      compressedSize: directory.getUint32(at + 20, true),
      size: directory.getUint32(at + 24, true),
      localHeader: directory.getUint32(at + 42, true),
    })
    at += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

/** Entries that are no file of a book: folders, and what macOS adds when it zips a folder. */
function isNoise(name: string): boolean {
  return name.endsWith('/') || name.startsWith('__MACOSX/') || name.split('/').at(-1) === '.DS_Store'
}

/** Where the book's files start in the zip: at the top level, or inside one folder. */
function bookFolder(names: string[]): string | undefined {
  if (names.includes(PACK_DESCRIPTION_FILE)) return ''
  const folders = new Set(names.map((name) => name.split('/')[0]))
  const [folder] = folders
  if (folders.size !== 1 || folder === undefined) return undefined
  return names.includes(`${folder}/${PACK_DESCRIPTION_FILE}`) ? `${folder}/` : undefined
}

/** A path that stays inside the book's folder. */
function isSafePath(path: string): boolean {
  return !path.includes('\\') && path.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
}

const CRC_TABLE = Int32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  return crc
})

/** Passes the bytes on, and fails at the end when they are not `size` bytes with this CRC-32. */
function checked(file: string, size: number, crc: number): TransformStream<Uint8Array, Uint8Array> {
  let running = 0xffff_ffff
  let seen = 0
  return new TransformStream({
    transform(chunk, controller) {
      // An indexed loop: a book's recordings are hundreds of megabytes.
      for (let index = 0; index < chunk.length; index++)
        running = (CRC_TABLE[(running ^ (chunk[index] as number)) & 0xff] as number) ^ (running >>> 8)
      seen += chunk.length
      if (seen > size) throw new DamagedFile(file)
      controller.enqueue(chunk)
    },
    flush() {
      if (seen !== size || (running ^ 0xffff_ffff) >>> 0 !== crc) throw new DamagedFile(file)
    },
  })
}

/** Where an entry's bytes start, from its local header; undefined when the header is not there. */
async function dataStart(zip: Blob, entry: Entry): Promise<number | undefined> {
  const header = await bytesOf(zip, entry.localHeader, entry.localHeader + 30)
  if (header.byteLength < 30 || header.getUint32(0, true) !== LOCAL_HEADER) return undefined
  return entry.localHeader + 30 + header.getUint16(26, true) + header.getUint16(28, true)
}

function bookFile(zip: Blob, path: string, entry: Entry, start: number): BookFile {
  return {
    path,
    size: entry.size,
    open() {
      const raw = zip.slice(start, start + entry.compressedSize).stream() as ReadableStream<Uint8Array>
      const bytes =
        entry.method === DEFLATED
          ? raw.pipeThrough(new DecompressionStream('deflate-raw') as TransformStream<Uint8Array, Uint8Array>)
          : raw
      return bytes.pipeThrough(checked(path, entry.size, entry.crc))
    },
  }
}

/** A stream read to its end as text; undefined when the stream fails. */
async function textOf(file: BookFile): Promise<string | undefined> {
  try {
    return await new Response(file.open()).text()
  } catch {
    return undefined
  }
}

/** The JSON of a file, checked against a schema: the value, or what is wrong with it. */
async function parsed<T>(
  file: BookFile,
  schema: z.ZodType<T>,
): Promise<{ value: T } | { details: string[] } | 'damaged'> {
  const text = await textOf(file)
  if (text === undefined) return 'damaged'
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { details: ['it is not JSON'] }
  }
  const result = schema.safeParse(json)
  if (result.success) return { value: result.data }
  return { details: result.error.issues.map((issue) => `${issue.path.join('.') || '(top)'}: ${issue.message}`) }
}

/**
 * Opens a zip the learner chose and checks it: that it is a readable zip;
 * that its description and answer key pass the schemas; that every file
 * the description names is in it; and that the answer key fits the
 * description's exams, parts and items. Gives the book, or every problem found.
 */
export async function openBookZip(zip: Blob): Promise<OpenedBookZip> {
  const directory = await readDirectory(zip).catch(() => undefined)
  if (directory === 'zip64') return { problems: [{ kind: 'unsupported-zip' }] }
  if (!directory) return { problems: [{ kind: 'not-a-zip' }] }

  const entries = directory.filter((entry) => !isNoise(entry.name))
  const folder = bookFolder(entries.map((entry) => entry.name))
  if (folder === undefined) return { problems: [{ kind: 'no-description' }] }
  const byPath = new Map(
    entries.filter((entry) => entry.name.startsWith(folder)).map((entry) => [entry.name.slice(folder.length), entry]),
  )

  const problems: BookProblem[] = []
  /** The file at `path`, or undefined after noting why it cannot be read. */
  const fileAt = async (path: string, missing: BookProblem): Promise<BookFile | undefined> => {
    const entry = byPath.get(path)
    if (!entry) {
      problems.push(missing)
      return undefined
    }
    if (entry.flags & ENCRYPTED || (entry.method !== STORED && entry.method !== DEFLATED)) {
      problems.push({ kind: 'unsupported-zip', file: path })
      return undefined
    }
    const start = await dataStart(zip, entry)
    if (start === undefined || (entry.method === STORED && entry.compressedSize !== entry.size)) {
      problems.push({ kind: 'damaged', file: path })
      return undefined
    }
    return bookFile(zip, path, entry, start)
  }

  const descriptionFile = await fileAt(PACK_DESCRIPTION_FILE, { kind: 'no-description' })
  const answerKeyFile = await fileAt(PACK_ANSWER_KEY_FILE, { kind: 'no-answer-key' })

  let description: PackDescription | undefined
  if (descriptionFile) {
    const read = await parsed(descriptionFile, packDescriptionSchema)
    if (read === 'damaged') problems.push({ kind: 'damaged', file: PACK_DESCRIPTION_FILE })
    else if ('details' in read) problems.push({ kind: 'description-unreadable', details: read.details })
    else {
      const unsafe = packFiles(read.value).filter((path) => !isSafePath(path))
      if (unsafe.length > 0)
        problems.push({
          kind: 'description-unreadable',
          details: unsafe.map((path) => `${path}: not a path inside the book`),
        })
      else description = read.value
    }
  }
  let answerKey: PackAnswerKey | undefined
  if (answerKeyFile) {
    const read = await parsed(answerKeyFile, packAnswerKeySchema)
    if (read === 'damaged') problems.push({ kind: 'damaged', file: PACK_ANSWER_KEY_FILE })
    else if ('details' in read) problems.push({ kind: 'answer-key-unreadable', details: read.details })
    else answerKey = read.value
  }

  const files: BookFile[] = []
  if (description) {
    for (const path of packFiles(description)) {
      const file = await fileAt(path, { kind: 'file-missing', file: path })
      if (file) files.push(file)
    }
    if (answerKey) {
      const mismatches = answerKeyMismatches(description, answerKey)
      if (mismatches.length > 0) problems.push({ kind: 'answer-key-mismatch', details: mismatches })
    }
  }

  if (problems.length > 0 || !description || !answerKey || !descriptionFile || !answerKeyFile) return { problems }
  const all = [descriptionFile, answerKeyFile, ...files]
  return {
    book: { description, answerKey, files: all, size: all.reduce((total, file) => total + file.size, 0) },
  }
}
