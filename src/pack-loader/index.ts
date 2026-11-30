/**
 * Pack loader: finds the learner's exam books at run time and hands them to
 * the private exam view. It runs in the browser.
 *
 * Books come only from the book store (src/book-store/): the zips a learner
 * added on "Your exam books", kept in this browser. Their pages and
 * recordings are addresses of the stored files, so they work offline. A
 * listed book whose description cannot be read is reported as such, so the
 * learner sees which one is broken.
 */
import * as bookStore from '../book-store/index.ts'
import type { PackAnswerKey, PackDescription, PackExam, PackModule, PackPart } from '../content-model/pack.ts'
import type { KeyedAnswer } from '../learning-engine/index.ts'

/** A book the loader found: with its description, or listed but unreadable. */
export type FoundPack = bookStore.ListedBook

const files = new Map<string, Promise<string>>()

/**
 * The address of a file of a book, for example its recordings and pages.
 * The same promise for every call, until `packsChanged`.
 */
export function fileOfPack(pack: Pick<FoundPack, 'id'>, file: string): Promise<string> {
  const key = `${pack.id}/${file}`
  let address = files.get(key)
  if (!address) {
    address = bookStore.fileAddress(pack.id, file)
    files.set(key, address)
  }
  return address
}

let found: Promise<FoundPack[]> | undefined

/**
 * The books added in this browser, by name; empty when there are none. The
 * same promise for every call until `packsChanged`, so it can be passed to
 * React's `use()`.
 */
export function findPacks(): Promise<FoundPack[]> {
  found ??= bookStore.listBooks()
  return found
}

/** After a book was added, replaced or removed: the next calls read the books again. */
export function packsChanged(): void {
  found = undefined
  files.clear()
  keys.clear()
}

const keys = new Map<string, Promise<PackAnswerKey | undefined>>()

/** A book's answer key; undefined when it cannot be read. The same promise for every call. */
export function loadAnswerKey(pack: Pick<FoundPack, 'id'>): Promise<PackAnswerKey | undefined> {
  let key = keys.get(pack.id)
  if (!key) {
    key = bookStore.readAnswerKey(pack.id)
    keys.set(pack.id, key)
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
