/**
 * The book zip: one pack, in the pack format, as one file a learner carries
 * on a flash disk and adds in the app. Its entries sit at the zip's top
 * level, in this order: pack.json, answers.json, then every file the
 * description names (packFiles), each exam's pages before its recordings.
 * Nothing else is in it. Entries are stored, not compressed (zip.ts).
 */
import { mkdir, readFile, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import type { z } from 'zod'
import {
  PACK_ANSWER_KEY_FILE,
  PACK_DESCRIPTION_FILE,
  type PackDescription,
  packAnswerKeySchema,
  packDescriptionSchema,
  packFiles,
} from '../content-model/pack.ts'
import { writeStoredZip } from './zip.ts'

export interface PackFolderZipResult {
  /** Why no zip was written; empty when it was. */
  problems: string[]
  /** The finished book zip, or null when there were problems. */
  zipFile: string | null
}

/** A file of the pack folder, read with a schema; or the problems with it. */
async function readPackJson<T>(
  packDir: string,
  name: string,
  schema: z.ZodType<T>,
): Promise<{ value?: T; problems: string[] }> {
  let text: string
  try {
    text = await readFile(path.join(packDir, name), 'utf8')
  } catch {
    return { problems: [`${name} is missing, so ${packDir} is not a pack folder`] }
  }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (error) {
    return { problems: [`${name} is not readable JSON: ${(error as Error).message}`] }
  }
  const parsed = schema.safeParse(data)
  if (parsed.success) return { value: parsed.data, problems: [] }
  return {
    problems: parsed.error.issues.map(
      (issue) => `${name}: ${issue.path.length > 0 ? `${issue.path.join('.')}: ` : ''}${issue.message}`,
    ),
  }
}

/**
 * Turns a pack folder that is already built into its book zip,
 * `<outDir>/<id>.zip`. The zip gets the folder's description, its answer key
 * and the files the description names, and nothing else the folder holds.
 * Nothing is written when the description or the answer key does not follow
 * the pack format, or a file it names is not in the folder.
 */
export async function zipPackFolder(
  packDir: string,
  options: { outDir: string; replace?: boolean },
): Promise<PackFolderZipResult> {
  const description = await readPackJson(packDir, PACK_DESCRIPTION_FILE, packDescriptionSchema)
  const answerKey = await readPackJson(packDir, PACK_ANSWER_KEY_FILE, packAnswerKeySchema)
  const problems = [...description.problems, ...answerKey.problems]
  if (!description.value) return { problems, zipFile: null }

  for (const name of packFiles(description.value)) {
    const file = path.resolve(packDir, ...name.split('/'))
    const inside = file.startsWith(path.resolve(packDir) + path.sep)
    const found = inside && (await stat(file).catch(() => null))?.isFile()
    if (!found) problems.push(`${name}, named in ${PACK_DESCRIPTION_FILE}, is not in the pack folder`)
  }
  const zipFile = bookZipFile(options.outDir, description.value.id)
  if (!options.replace && (await stat(zipFile).catch(() => null))) {
    problems.push(`The book zip ${zipFile} already exists. Remove it, or run again with --replace`)
  }
  if (problems.length > 0) return { problems, zipFile: null }

  try {
    await writeBookZip(packDir, description.value, zipFile)
  } catch (error) {
    return { problems: [`The book zip could not be written: ${(error as Error).message}`], zipFile: null }
  }
  return { problems: [], zipFile }
}

/** Where the zip of the book `id` goes in `outDir`: it is named after the book's id. */
export function bookZipFile(outDir: string, id: string): string {
  return path.join(outDir, `${id}.zip`)
}

/**
 * Writes the pack in `packDir`, whose description is `description`, as the
 * zip `zipFile`. The zip is written beside its place and moved there when
 * complete, so a zip by that name is never half-written.
 */
export async function writeBookZip(packDir: string, description: PackDescription, zipFile: string): Promise<void> {
  const names = [PACK_DESCRIPTION_FILE, PACK_ANSWER_KEY_FILE, ...packFiles(description)]
  const writing = `${zipFile}.${process.pid}.part`
  await mkdir(path.dirname(zipFile), { recursive: true })
  try {
    await writeStoredZip(
      writing,
      names.map((name) => ({ name, file: path.join(packDir, ...name.split('/')) })),
    )
    await rename(writing, zipFile)
  } finally {
    await rm(writing, { force: true })
  }
}
