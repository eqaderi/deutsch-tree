/**
 * Pack format: what a book holds, in its zip or in a pack folder the build
 * command made. The pack builder writes it; the book store checks it when a
 * zip is added, and the private exam view reads it. The prose version, with
 * an example, is docs/private-packs.md.
 *
 *   private/<pack id>/
 *     pack.json                 the description (packDescriptionSchema)
 *     answers.json              the answer key (packAnswerKeySchema)
 *     exams/01/pages.pdf        every page of exam 1, copied from the book
 *     exams/01/hoeren-1.mp3     the recording of exam 1, Hören, part 1
 *
 * Every path inside the two JSON files is relative to the pack folder and
 * uses forward slashes. Pages and items are counted from 1.
 */
import { z } from 'zod'

/** Raised when a change would make older packs unreadable. */
export const PACK_FORMAT = 1

/** The folder, inside the project, that holds one subfolder per pack. Never published. */
export const PACKS_FOLDER = 'private'
export const PACK_DESCRIPTION_FILE = 'pack.json'
export const PACK_ANSWER_KEY_FILE = 'answers.json'

/**
 * A pack's id, which is also its folder's name and its zip's name, and the
 * id of a module of a book: lower-case words joined by hyphens.
 */
export const PACK_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/

const count = z.number().int().positive()
const id = z.string().regex(PACK_ID, 'must be lower-case words joined by hyphens')

/** A run of pages, both ends included. */
const pageRange = z.strictObject({ first: count, last: count })

const packItem = z.strictObject({
  /** The item's number as printed on the page, for example 7. */
  number: count,
  /** Every answer the answer sheet offers for this item, for example ["a", "b", "c"]. */
  choices: z.array(z.string().min(1)).min(2),
})

const packRecording = z.strictObject({
  /** Path of the copied recording inside the pack. */
  file: z.string().min(1),
  /** The file's name in the learner's audio folder, kept for checking by hand. */
  source: z.string().min(1),
})

const packPart = z.strictObject({
  number: count,
  /** Pages of this part inside the exam's own PDF (`pagesFile`). */
  pages: pageRange,
  /** The same pages counted in the learner's original PDF, for checking against the book. */
  sourcePages: pageRange,
  items: z.array(packItem).min(1),
  /** In playing order. Empty for a part that has no recording. */
  recordings: z.array(packRecording),
})

const packModule = z.strictObject({
  /** For example "lesen" or "hoeren". Matches the module id in the answer key. */
  id,
  /** The module's German name, for example "Hören". */
  title: z.string().min(1),
  pages: pageRange,
  sourcePages: pageRange,
  /** Empty for a module that is not scored from the answer key (Schreiben, Sprechen). */
  parts: z.array(packPart),
})

const packExam = z.strictObject({
  number: count,
  /** Path of the PDF that holds this exam's pages. */
  pagesFile: z.string().min(1),
  pageCount: count,
  sourcePages: pageRange,
  /** In the order they appear in the book. */
  modules: z.array(packModule).min(1),
})

/** pack.json: which pages and recordings belong to which exam part. */
export const packDescriptionSchema = z.strictObject({
  format: z.literal(PACK_FORMAT),
  /** The name of the pack's folder. */
  id,
  name: z.string().min(1),
  examCount: count,
  exams: z.array(packExam).min(1),
})

const packAnswer = z.strictObject({
  /** The item's number, as in the description. */
  item: count,
  /** One of the item's choices. */
  answer: z.string().min(1),
})

const packAnswerRepair = z.strictObject({
  exam: count,
  module: id,
  part: count,
  /** The item the answer belongs to, by its place in the key. */
  item: count,
  /** The number the book's key prints at that place; null when it prints the answer without a number. */
  printed: count.nullable(),
})

/** answers.json: the right answer for every item of every scored part. */
export const packAnswerKeySchema = z.strictObject({
  format: z.literal(PACK_FORMAT),
  exams: z.array(
    z.strictObject({
      number: count,
      modules: z.array(
        z.strictObject({
          id,
          parts: z.array(z.strictObject({ number: count, answers: z.array(packAnswer).min(1) })).min(1),
        }),
      ),
    }),
  ),
  /**
   * Places where the book's key prints a wrong item number, or none. The builder reads
   * the key in order, so the answers above are already right; this list is
   * for checking those places against the book by hand.
   */
  repairs: z.array(packAnswerRepair),
})

export type PageRange = z.infer<typeof pageRange>
export type PackItem = z.infer<typeof packItem>
export type PackRecording = z.infer<typeof packRecording>
export type PackPart = z.infer<typeof packPart>
export type PackModule = z.infer<typeof packModule>
export type PackExam = z.infer<typeof packExam>
export type PackDescription = z.infer<typeof packDescriptionSchema>
export type PackAnswer = z.infer<typeof packAnswer>
export type PackAnswerRepair = z.infer<typeof packAnswerRepair>
export type PackAnswerKey = z.infer<typeof packAnswerKeySchema>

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

/** A JSON file of a pack, read with its schema: the value, or what is wrong with it, one line each. */
export type ReadPackJson<T> = { value: T } | { problems: string[] }

/**
 * Reads the text of a JSON file of a pack (pack.json, answers.json) and
 * checks it against its schema. A problem names the place in the file
 * (`exams.0.number: ...`), or none when it is about the whole file.
 */
export function readPackJson<T>(text: string, schema: z.ZodType<T>): ReadPackJson<T> {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (error) {
    return { problems: [`it is not JSON: ${(error as Error).message}`] }
  }
  const parsed = schema.safeParse(json)
  if (parsed.success) return { value: parsed.data }
  return {
    problems: parsed.error.issues.map((issue) =>
      issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
    ),
  }
}

/**
 * Every file a pack's description names, besides the two JSON files: each
 * exam's pages, then its recordings in playing order. A pack holds these
 * and nothing else.
 */
export function packFiles(description: PackDescription): string[] {
  return description.exams.flatMap((exam) => [
    exam.pagesFile,
    ...exam.modules.flatMap((module) =>
      module.parts.flatMap((part) => part.recordings.map((recording) => recording.file)),
    ),
  ])
}

/**
 * Where an answer key does not fit a description, for example
 * `exam 2, lesen, part 3, item 14: no answer`. Empty when every scored part
 * of the description has exactly one answer for each of its items, each
 * answer one of its item's choices, and the key holds nothing else. The pack
 * builder makes keys that fit; this is for a pack that comes from elsewhere,
 * such as a book zip a learner adds.
 */
export function answerKeyMismatches(description: PackDescription, key: PackAnswerKey): string[] {
  const mismatches: string[] = []
  const keyExams = new Map(key.exams.map((exam) => [exam.number, exam]))
  for (const exam of description.exams) {
    const keyModules = new Map(keyExams.get(exam.number)?.modules.map((module) => [module.id, module]))
    for (const module of exam.modules) {
      const keyParts = new Map(keyModules.get(module.id)?.parts.map((part) => [part.number, part]))
      for (const part of module.parts) {
        const place = `exam ${exam.number}, ${module.id}, part ${part.number}`
        const answers = keyParts.get(part.number)?.answers
        if (!answers) {
          mismatches.push(`${place}: no answers`)
          continue
        }
        const byItem = new Map(answers.map((answer) => [answer.item, answer.answer]))
        for (const item of part.items) {
          const answer = byItem.get(item.number)
          if (answer === undefined) mismatches.push(`${place}, item ${item.number}: no answer`)
          else if (!item.choices.includes(answer))
            mismatches.push(`${place}, item ${item.number}: the answer "${answer}" is not one of its choices`)
        }
        const items = new Set(part.items.map((item) => item.number))
        for (const answer of answers)
          if (!items.has(answer.item))
            mismatches.push(`${place}: an answer for item ${answer.item}, which it does not have`)
        keyParts.delete(part.number)
      }
      for (const extra of keyParts.keys())
        mismatches.push(`exam ${exam.number}, ${module.id}: answers for part ${extra}, which it does not have`)
      keyModules.delete(module.id)
    }
    for (const extra of keyModules.keys())
      mismatches.push(`exam ${exam.number}: answers for ${extra}, which it does not have`)
    keyExams.delete(exam.number)
  }
  for (const extra of keyExams.keys()) mismatches.push(`answers for exam ${extra}, which the book does not have`)
  return mismatches
}
