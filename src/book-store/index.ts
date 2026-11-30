/**
 * Book store: the exam books a learner added, kept in the browser's own
 * storage on this computer (the origin private file system, OPFS). It is
 * the only module that reads or writes them. Nothing is uploaded.
 *
 *   books/
 *     books.json                  which books there are, and the folder of each (indexSchema)
 *     fixture-book.k3x9q2/        one folder per book: the book's id and a random end
 *       pack.json
 *       answers.json
 *       exams/01/pages.pdf ...
 *
 * Adding copies the zip's files into a new folder, one file at a time as it
 * streams, then writes books.json. Only then is the book there: a book that
 * fails a check, a damaged zip, or a full disk leaves its folder unlisted, and
 * it is deleted. (A browser cannot rename a folder in this storage, so the
 * list, written in one step, is what makes a folder a book.) Replacing a book
 * works the same way, and deletes the old folder after the list points to the
 * new one. Folders that no list names, left by a tab closed while adding, are
 * deleted when the books are first listed in a session, and whenever a book
 * is added or removed. Storing a book (once it
 * passed every check, and is not an added book kept as it is) asks the
 * browser to keep this storage (persistent storage).
 *
 * Pages and recordings are handed out as addresses of the stored files
 * (`blob:` addresses of files on disk), so a recording is never held in
 * memory whole. Reading a zip and its checks: ./book-zip.ts.
 */
import { z } from 'zod'
import {
  PACK_ANSWER_KEY_FILE,
  PACK_DESCRIPTION_FILE,
  PACK_FORMAT,
  PACK_ID,
  type PackAnswerKey,
  type PackDescription,
  packAnswerKeySchema,
  packDescriptionSchema,
} from '../content-model/pack.ts'
import { type BookProblem, DamagedFile, openBookZip } from './book-zip.ts'

export type { BookProblem } from './book-zip.ts'

const BOOKS_FOLDER = 'books'
const INDEX_FILE = 'books.json'
/** Adding and removing books, in every tab of the app, one at a time. */
const LOCK = 'deutsch-tree.books'

const indexSchema = z.strictObject({
  format: z.literal(PACK_FORMAT),
  books: z.array(z.strictObject({ id: z.string().regex(PACK_ID), folder: z.string().min(1) })),
})
type Index = z.infer<typeof indexSchema>['books']

/** A book that is added, with its description. */
export interface StoredBook {
  id: string
  description: PackDescription
}

/** A book in the list: readable, or listed but no longer readable (its files were deleted by hand). */
export type ListedBook = StoredBook | { id: string; unreadable: true }

/** How far adding a book has come, in bytes of the book's files. */
export interface AddProgress {
  copied: number
  total: number
}

export interface AddOptions {
  /** Called as the book's files are copied. */
  onProgress?: (progress: AddProgress) => void
  /** Replace a book with the same id. Without it, such a book is the problem `already-added`. */
  replace?: boolean
}

/** The book as it is now stored, or why it was not added (then nothing was stored). */
export type AddResult = { book: StoredBook } | { problems: BookProblem[] }

/** The folder that holds the books; undefined when this browser keeps no files for a site. */
async function booksFolder(): Promise<FileSystemDirectoryHandle | undefined> {
  try {
    const root = await navigator.storage.getDirectory()
    return await root.getDirectoryHandle(BOOKS_FOLDER, { create: true })
  } catch {
    return undefined
  }
}

function withLock<T>(work: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request(LOCK, work) : work()
}

async function readIndex(books: FileSystemDirectoryHandle): Promise<Index> {
  try {
    const file = await (await books.getFileHandle(INDEX_FILE)).getFile()
    const parsed = indexSchema.safeParse(JSON.parse(await file.text()))
    return parsed.success ? parsed.data.books : []
  } catch {
    return []
  }
}

/** Writes the list in one step: the browser swaps the new file in when it is closed. */
async function writeIndex(books: FileSystemDirectoryHandle, index: Index): Promise<void> {
  const writable = await (await books.getFileHandle(INDEX_FILE, { create: true })).createWritable()
  await writable.write(JSON.stringify({ format: PACK_FORMAT, books: index } satisfies z.infer<typeof indexSchema>))
  await writable.close()
}

/** A file inside a folder, by its path with forward slashes. */
async function fileHandle(
  folder: FileSystemDirectoryHandle,
  path: string,
  create = false,
): Promise<FileSystemFileHandle> {
  const parts = path.split('/')
  const name = parts.pop() as string
  let at = folder
  for (const part of parts) at = await at.getDirectoryHandle(part, { create })
  return at.getFileHandle(name, { create })
}

async function folderOf(id: string): Promise<FileSystemDirectoryHandle | undefined> {
  const books = await booksFolder()
  const entry = books && (await readIndex(books)).find((book) => book.id === id)
  return entry && books ? books.getDirectoryHandle(entry.folder).catch(() => undefined) : undefined
}

async function readJson<T>(
  folder: FileSystemDirectoryHandle,
  file: string,
  schema: z.ZodType<T>,
): Promise<T | undefined> {
  try {
    const parsed = schema.safeParse(JSON.parse(await (await fileHandle(folder, file)).getFile().then((f) => f.text())))
    return parsed.success ? parsed.data : undefined
  } catch {
    return undefined
  }
}

/** Deletes every folder that the list does not name. */
async function sweep(books: FileSystemDirectoryHandle, index: Index): Promise<void> {
  const kept = new Set(index.map((book) => book.folder))
  for await (const [name, handle] of books.entries()) {
    if (handle.kind === 'directory' && !kept.has(name))
      await books.removeEntry(name, { recursive: true }).catch(() => {})
  }
}

let sweptThisSession = false

/**
 * Once in a session, when the books are first listed: deletes the folders a
 * tab closed while adding left behind. It runs beside the listing, and not at
 * all while another tab adds or removes a book (that tab sweeps itself).
 */
function sweepOnce(books: FileSystemDirectoryHandle): void {
  if (sweptThisSession) return
  sweptThisSession = true
  const work = async () => sweep(books, await readIndex(books))
  const swept = navigator.locks
    ? navigator.locks.request(LOCK, { ifAvailable: true }, (lock) => (lock ? work() : undefined))
    : work()
  swept.catch(() => {})
}

const addresses = new Map<string, Promise<string>>()

/** Lets go of the addresses handed out for a book's files. */
function forgetAddresses(id: string): void {
  for (const [key, address] of addresses) {
    if (!key.startsWith(`${id}/`)) continue
    addresses.delete(key)
    address.then((url) => URL.revokeObjectURL(url)).catch(() => {})
  }
}

/** The books added in this browser, by name. Empty when there are none, or the browser keeps no files. */
export async function listBooks(): Promise<ListedBook[]> {
  const books = await booksFolder()
  if (!books) return []
  sweepOnce(books)
  const listed = await Promise.all(
    (await readIndex(books)).map(async ({ id, folder }): Promise<ListedBook> => {
      const handle = await books.getDirectoryHandle(folder).catch(() => undefined)
      const description = handle && (await readJson(handle, PACK_DESCRIPTION_FILE, packDescriptionSchema))
      return description ? { id, description } : { id, unreadable: true }
    }),
  )
  const name = (book: ListedBook) => ('description' in book ? book.description.name : book.id)
  return listed.sort((a, b) => name(a).localeCompare(name(b)))
}

/** A book's description; undefined when there is no such book or it cannot be read. */
export async function readDescription(id: string): Promise<PackDescription | undefined> {
  const folder = await folderOf(id)
  return folder && readJson(folder, PACK_DESCRIPTION_FILE, packDescriptionSchema)
}

/** A book's answer key; undefined when there is no such book or it cannot be read. */
export async function readAnswerKey(id: string): Promise<PackAnswerKey | undefined> {
  const folder = await folderOf(id)
  return folder && readJson(folder, PACK_ANSWER_KEY_FILE, packAnswerKeySchema)
}

/**
 * An address for a file of a book (`file` as pack.json names it), for an
 * audio element or PDF.js. The file stays on disk and is read as it is
 * played or drawn. The same address for every call, until the book is
 * removed or replaced. Fails when there is no such file.
 */
export function fileAddress(id: string, file: string): Promise<string> {
  const key = `${id}/${file}`
  let address = addresses.get(key)
  if (!address) {
    address = (async () => {
      const folder = await folderOf(id)
      if (!folder) throw new Error(`no book ${id}`)
      return URL.createObjectURL(await (await fileHandle(folder, file)).getFile())
    })()
    address.catch(() => addresses.delete(key))
    addresses.set(key, address)
  }
  return address
}

/**
 * Asks the browser to keep this site's storage, so that it does not clear
 * the books when the disk runs low. The browser decides without asking the
 * learner (Chrome grants it to an installed app, or a site used often); a
 * book is added either way. With no answer, the books are kept as long as
 * the browser keeps them.
 */
function keepStorage(): void {
  navigator.storage.persist?.().catch(() => {})
}

/** Why storing failed, as a problem. */
function problemOf(error: unknown): BookProblem {
  if (error instanceof DamagedFile) return { kind: 'damaged', file: error.file }
  if (error instanceof DOMException && error.name === 'QuotaExceededError') return { kind: 'no-room' }
  return { kind: 'not-stored', details: [String(error)] }
}

/**
 * Adds the book in a zip the learner chose: checks it, then copies its files
 * into this browser's storage, reporting progress. Gives the stored book, or
 * the problems that kept it out; then nothing of it is stored.
 */
export async function addBook(zip: Blob, options: AddOptions = {}): Promise<AddResult> {
  const books = await booksFolder()
  if (!books) return { problems: [{ kind: 'no-storage' }] }
  const opened = await openBookZip(zip)
  if ('problems' in opened) return opened
  const { description, files, size } = opened.book
  const { id } = description

  return withLock(async () => {
    const index = await readIndex(books)
    const before = index.find((book) => book.id === id)
    if (before && !options.replace) return { problems: [{ kind: 'already-added', id, name: description.name }] }
    await sweep(books, index)
    keepStorage()

    const folderName = `${id}.${crypto.randomUUID().slice(0, 8)}`
    const progress = { copied: 0, total: size }
    options.onProgress?.({ ...progress })
    try {
      const folder = await books.getDirectoryHandle(folderName, { create: true })
      for (const file of files) {
        const writable = await (await fileHandle(folder, file.path, true)).createWritable()
        const reader = file.open().getReader()
        try {
          for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            await writable.write(value as Uint8Array<ArrayBuffer>)
            progress.copied += value.length
            options.onProgress?.({ ...progress })
          }
          await writable.close()
        } catch (error) {
          await writable.abort().catch(() => {})
          await reader.cancel().catch(() => {})
          throw error
        }
      }
      await writeIndex(books, [...index.filter((book) => book !== before), { id, folder: folderName }])
    } catch (error) {
      await books.removeEntry(folderName, { recursive: true }).catch(() => {})
      return { problems: [problemOf(error)] }
    }

    if (before) {
      forgetAddresses(id)
      await books.removeEntry(before.folder, { recursive: true }).catch(() => {})
    }
    return { book: { id, description } }
  })
}

/** Removes a book and its files. Nothing happens when there is no such book. */
export async function removeBook(id: string): Promise<void> {
  const books = await booksFolder()
  if (!books) return
  await withLock(async () => {
    const index = await readIndex(books)
    await writeIndex(
      books,
      index.filter((book) => book.id !== id),
    )
    forgetAddresses(id)
    await sweep(books, await readIndex(books))
  })
}
