/**
 * Pack loader: finds the learner's exam books at run time and hands them to
 * the private exam view. It runs in the browser.
 *
 * Books come from the book store (src/book-store/): the zips a learner added
 * on "Your exam books", kept in this browser. Their pages and recordings are
 * addresses of the stored files.
 *
 * Until the old way is removed, packs are also found in the `private`
 * folder beside the site's index.html, as the start files serve them. A
 * browser cannot list a folder, so the loader reads `private/packs.json` (the
 * ids of the packs, `packListSchema`), then each pack's `pack.json`:
 *
 *   - `pnpm dev` answers packs.json from the project's private folder as it is;
 *   - a start file's server rewrites it when it starts (src/start-files/), and
 *     also writes `private/address.json`, the address a phone on the same
 *     network opens;
 *   - on the public site there is no private folder: the request fails and
 *     the loader finds only the added books.
 *
 * Any answer that is not a readable list (a 404, a page instead of JSON, a
 * newer format) counts as "no pack". A listed pack whose description cannot
 * be read is reported as such, so the learner sees which one is broken. A
 * book added in the app hides a pack in the folder with the same id.
 */
import * as bookStore from '../book-store/index.ts'
import {
  LOCAL_ADDRESS_FILE,
  localAddressSchema,
  PACK_ANSWER_KEY_FILE,
  PACK_DESCRIPTION_FILE,
  PACK_LIST_FILE,
  PACKS_FOLDER,
  type PackAnswerKey,
  type PackDescription,
  type PackExam,
  type PackModule,
  type PackPart,
  packAnswerKeySchema,
  packDescriptionSchema,
  packListSchema,
} from '../content-model/pack.ts'
import type { KeyedAnswer } from '../learning-engine/index.ts'

/** A book the loader found: added in the app (`stored`), or a pack in the private folder. */
export type FoundPack =
  | { id: string; description: PackDescription; stored: boolean }
  | { id: string; unreadable: true; stored: boolean }

/** The address of a file of the private folder, relative to the page, as the browser requests it. */
function packFileUrl(file: string): string {
  return new URL(`${PACKS_FOLDER}/${file}`, document.baseURI).href
}

/** The address of a file inside one pack in the private folder. */
function fileOfFolderPack(packId: string, file: string): string {
  return packFileUrl(`${packId}/${file}`)
}

const files = new Map<string, Promise<string>>()

/**
 * The address of a file of a book, for example its recordings and pages.
 * The same promise for every call, until `packsChanged`.
 */
export function fileOfPack(pack: Pick<FoundPack, 'id' | 'stored'>, file: string): Promise<string> {
  const key = `${pack.stored}/${pack.id}/${file}`
  let address = files.get(key)
  if (!address) {
    address = pack.stored ? bookStore.fileAddress(pack.id, file) : Promise.resolve(fileOfFolderPack(pack.id, file))
    files.set(key, address)
  }
  return address
}

/** The JSON of a file, or undefined when there is none or it is not JSON. */
async function json(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) return undefined
    return await response.json()
  } catch {
    return undefined
  }
}

async function findInFolder(): Promise<FoundPack[]> {
  const list = packListSchema.safeParse(await json(packFileUrl(PACK_LIST_FILE)))
  if (!list.success) return []
  return Promise.all(
    list.data.packs.map(async (id): Promise<FoundPack> => {
      const description = packDescriptionSchema.safeParse(await json(fileOfFolderPack(id, PACK_DESCRIPTION_FILE)))
      return description.success && description.data.id === id
        ? { id, description: description.data, stored: false }
        : { id, unreadable: true, stored: false }
    }),
  )
}

async function findAll(): Promise<FoundPack[]> {
  const [stored, inFolder] = await Promise.all([bookStore.listBooks(), findInFolder()])
  const ids = new Set(stored.map((book) => book.id))
  return [
    ...stored.map((book): FoundPack => ({ ...book, stored: true })),
    ...inFolder.filter((pack) => !ids.has(pack.id)),
  ]
}

let found: Promise<FoundPack[]> | undefined

/**
 * The books added in this browser, by name, then the packs in the private
 * folder, in the order of packs.json; empty when there are none. The same
 * promise for every call until `packsChanged`, so it can be passed to React's `use()`.
 */
export function findPacks(): Promise<FoundPack[]> {
  found ??= findAll()
  return found
}

/** After a book was added, replaced or removed: the next calls read the books again. */
export function packsChanged(): void {
  found = undefined
  files.clear()
  keys.clear()
}

let phone: Promise<string | undefined> | undefined

/**
 * The address a phone or tablet on the same network opens to reach the app
 * on this computer, as the start file's server wrote it into the private
 * folder when it started; undefined anywhere else. The same promise for every call.
 */
export function findPhoneAddress(): Promise<string | undefined> {
  phone ??= json(packFileUrl(LOCAL_ADDRESS_FILE)).then((data) => {
    const parsed = localAddressSchema.safeParse(data)
    return parsed.success ? (parsed.data.phone ?? undefined) : undefined
  })
  return phone
}

const keys = new Map<string, Promise<PackAnswerKey | undefined>>()

/** A book's answer key; undefined when it cannot be read. The same promise for every call. */
export function loadAnswerKey(pack: Pick<FoundPack, 'id' | 'stored'>): Promise<PackAnswerKey | undefined> {
  const id = `${pack.stored}/${pack.id}`
  let key = keys.get(id)
  if (!key) {
    key = pack.stored
      ? bookStore.readAnswerKey(pack.id)
      : json(fileOfFolderPack(pack.id, PACK_ANSWER_KEY_FILE)).then((data) => {
          const parsed = packAnswerKeySchema.safeParse(data)
          return parsed.success ? parsed.data : undefined
        })
    keys.set(id, key)
  }
  return key
}

/** One module of one exam of a pack, with the exam it belongs to. */
export interface PackModuleOf {
  exam: PackExam
  module: PackModule
}

/** The module `moduleId` of exam `examNumber`, or undefined when the pack has none such. */
export function moduleOf(description: PackDescription, examNumber: number, moduleId: string): PackModuleOf | undefined {
  const exam = description.exams.find((candidate) => candidate.number === examNumber)
  const module = exam?.modules.find((candidate) => candidate.id === moduleId)
  return exam && module ? { exam, module } : undefined
}

/** The key's answers for one part, by item number; undefined when the key has no such part. */
export function answersOf(
  key: PackAnswerKey,
  examNumber: number,
  moduleId: string,
  part: Pick<PackPart, 'number'>,
): KeyedAnswer[] | undefined {
  return key.exams
    .find((exam) => exam.number === examNumber)
    ?.modules.find((module) => module.id === moduleId)
    ?.parts.find((candidate) => candidate.number === part.number)?.answers
}
