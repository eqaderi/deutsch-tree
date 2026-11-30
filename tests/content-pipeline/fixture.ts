import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse, stringify } from 'yaml'
import { type CompiledNode, type GrammarContent, nodeFileSchema } from '../../src/content-model/index.ts'
import { questionFingerprints } from '../../src/content-pipeline/review.ts'

/** The small, valid content folder that tests start from. */
export const fixtureContent = fileURLToPath(new URL('../fixtures/content', import.meta.url))

/** The fixture's published node and its "coming soon" node. */
export const PUBLISHED = 'nodes/grammar/grammar-001.yaml'
export const COMING_SOON = 'nodes/grammar/grammar-002.yaml'
/** The fixture's published exam-part node: Lesen, Teil 1, with two practice tasks. */
export const EXAM_PART = 'nodes/exam-part/exam-lesen-1.yaml'
/** The fixture's published listening part: Hören, Teil 3, with two conversations in two voices. */
export const LISTENING_PART = 'nodes/exam-part/exam-hoeren-3.yaml'

/** The fixture's glossary, and the published node that marks its terms (in its rule and the reason of its mistake). */
export const GLOSSARY = 'glossary.yaml'
export const MARKS_TERMS = 'nodes/grammar/grammar-010.yaml'

/** The fixture's published vocabulary node. */
export const VOCABULARY = 'nodes/vocabulary/vocabulary-fixture-home.yaml'
/** The fixture's published writing node and speaking node: exam parts that an AI assistant grades. */
export const WRITING = 'nodes/exam-part/exam-schreiben-1.yaml'
export const SPEAKING = 'nodes/exam-part/exam-sprechen-1.yaml'

/** The compiled explanations of the grammar node `id` among `nodes`, if it is there. */
export const explanationsOf = (nodes: CompiledNode[] | undefined, id: string) =>
  (nodes?.find((node) => node.id === id)?.content as GrammarContent | undefined)?.explanations

/**
 * A temporary copy of the fixture content with some files rewritten or added.
 * Keys are paths inside the content folder; each function gets the file's
 * text (empty for a new file) and returns the new text. An edit that changes
 * nothing is a mistake in the test, so it throws.
 */
export async function fixtureContentWith(edits: Record<string, (text: string) => string>): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'deutsch-tree-content-'))
  await cp(fixtureContent, dir, { recursive: true })
  for (const [file, edit] of Object.entries(edits)) {
    const target = path.join(dir, file)
    const before = await readFile(target, 'utf8').catch(() => '')
    const after = edit(before)
    if (after === before) throw new Error(`the edit of ${file} changed nothing`)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, after)
  }
  return dir
}

// biome-ignore lint/suspicious/noExplicitAny: a test breaks a node on purpose, in ways the schema forbids.
export type LooseNode = any

// biome-ignore lint/suspicious/noExplicitAny: the same for the list of official mock exams.
export type LooseExams = any[]

/**
 * An edit for `fixtureContentWith` that changes a node as data instead of as
 * text: `changeNode((node) => { delete node.title.fa })`.
 */
export function changeNode(change: (node: LooseNode) => void): (text: string) => string {
  return (text) => {
    const node = parse(text)
    change(node)
    return stringify(node)
  }
}

/** The text of a new, valid "coming soon" grammar node, for a test that needs more nodes than the fixture has. */
export function comingSoonNode(id: string, fields: Record<string, unknown> = {}): string {
  return stringify({
    id,
    kind: 'grammar',
    level: 'A1',
    chapter: 'fixture-later',
    order: Number(id.replace(/\D/g, '')),
    status: 'coming-soon',
    title: { en: `Extra topic ${id}`, fa: `موضوع اضافه *${id}*`, de: `Zusatzthema ${id}` },
    ...fields,
  })
}

/**
 * `changeNode` for a change to the questions or practice tasks of a published node, in a test
 * that is not about the review: the review record is brought up to date, as
 * a new review would do. Without it the test also gets "needs a new review".
 */
export function changeReviewedNode(change: (node: LooseNode) => void): (text: string) => string {
  return changeNode((node) => {
    change(node)
    // The record is of the questions and practice tasks as the pipeline reads
    // them. A node that breaks the content model is rejected before its
    // review is looked at.
    const read = nodeFileSchema.safeParse(node)
    // The pool of a vocabulary node is made from its words, so the whole node is fingerprinted.
    if (read.success) node.review = [{ ...node.review[0], questions: questionFingerprints(read.data) }]
  })
}

/** An edit for `fixtureContentWith`: the node as it is before any review. */
export const withoutReviewRecord = changeNode((node) => {
  delete node.review
})
