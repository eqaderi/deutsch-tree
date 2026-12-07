import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse, stringify } from 'yaml'
import { type CompiledNode, type GrammarContent, nodeFileSchema } from '../../src/content-model/index.ts'
import { type ContentProblem, compileContent, type PipelineReport } from '../../src/content-pipeline/index.ts'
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
/** The fixture's published conversation, the last node of the chapter "fixture-basics" (A1): seven lines, four items. */
export const CONVERSATION = 'nodes/conversation/conversation-fixture-basics.yaml'
/** The fixture's conversation that is coming soon, of the chapter "fixture-set-phrases": a title and nothing more. */
export const CONVERSATION_COMING_SOON = 'nodes/conversation/conversation-fixture-set-phrases.yaml'

let fixtureWarnings: Promise<ContentProblem[]> | undefined

/**
 * The warnings that the fixture content always has: the word forms of its
 * published conversation that no earlier node holds (unknown-word-forms.test.ts).
 * A test of another rule compares with them to say that its change adds no warning.
 */
export function warningsOfTheFixture(): Promise<ContentProblem[]> {
  fixtureWarnings ??= compileContent(fixtureContent).then(({ report }) => report.warnings)
  return fixtureWarnings
}

/**
 * `report` with its errors only, for a test of what is printed about them:
 * the printed report of the fixture lists the warnings above under the errors.
 */
export function errorsOf(report: PipelineReport): PipelineReport {
  return { ...report, warnings: [] }
}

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

const NUMBER_WORDS = [
  ['eins', 'one', 'یک'],
  ['zwei', 'two', 'دو'],
  ['drei', 'three', 'سه'],
  ['vier', 'four', 'چهار'],
  ['fünf', 'five', 'پنج'],
  ['sechs', 'six', 'شش'],
  ['sieben', 'seven', 'هفت'],
  ['acht', 'eight', 'هشت'],
  ['neun', 'nine', 'نه'],
  ['zehn', 'ten', 'ده'],
  ['elf', 'eleven', 'یازده'],
  ['zwölf', 'twelve', 'دوازده'],
  ['dreizehn', 'thirteen', 'سیزده'],
  ['vierzehn', 'fourteen', 'چهارده'],
  ['fünfzehn', 'fifteen', 'پانزده'],
  ['sechzehn', 'sixteen', 'شانزده'],
  ['siebzehn', 'seventeen', 'هفده'],
  ['achtzehn', 'eighteen', 'هجده'],
  ['neunzehn', 'nineteen', 'نوزده'],
  ['zwanzig', 'twenty', 'بیست'],
  ['einundzwanzig', 'twenty-one', 'بیست‌ویک'],
] as const

/**
 * The text of a new, valid conversation of `chapter`, for a test that needs
 * one of another level or size than the fixture's: Anna (Mia) and Tom
 * (Klaus) say "Das ist Satz eins.", "Das ist Satz zwei." … in turn. Item 2
 * is a choice of three and the others are statements; in B1 the items are
 * German only, below it in three languages. A published one carries the
 * review record of its lines and items as they are. Its recordings do not
 * exist: compile it with `requireAudio: false`.
 *
 * `says` is the German of its first lines, in place of "Das ist Satz …",
 * for a test about the words of a conversation; the translations stay.
 */
export function conversationNode({
  chapter,
  level = 'A1',
  lines = 6,
  items = 4,
  status = 'published',
  says = [],
}: {
  chapter: string
  level?: string
  lines?: number
  items?: number
  status?: 'published' | 'coming-soon'
  says?: string[]
}): string {
  const speakers = ['Anna', 'Tom'] as const
  const speakerOf = (line: number) => speakers[line % 2] as string
  const inLevel = (text: { en: string; fa: string; de: string }) => (level === 'B1' ? text.de : text)
  const node: LooseNode = {
    id: `conversation-${chapter}`,
    kind: 'conversation',
    level,
    chapter,
    status,
    title: { en: `Extra conversation of ${chapter}`, fa: 'گفت‌وگوی اضافه', de: `Zusatzgespräch von ${chapter}` },
    setting: {
      en: 'Anna and Tom count sentences at home.',
      fa: 'آنا و تام در خانه جمله‌ها را می‌شمارند.',
      de: 'Anna und Tom zählen zu Hause Sätze.',
    },
    speakers: [
      { name: 'Anna', voice: 'mia' },
      { name: 'Tom', voice: 'klaus' },
    ],
    lines: NUMBER_WORDS.slice(0, lines).map(([de, en, fa], index) => ({
      speaker: speakerOf(index),
      de: says[index] ?? `Das ist Satz ${de}.`,
      en: `This is sentence ${en}.`,
      fa: `این جملهٔ ${fa} است.`,
    })),
    items: NUMBER_WORDS.slice(0, items).map(([de, en, fa], index) => ({
      id: `i${index + 1}`,
      ...(index === 1
        ? {
            type: 'multiple-choice',
            prompt: inLevel({
              en: `Who says sentence ${en}?`,
              fa: `چه کسی جملهٔ ${fa} را می‌گوید؟`,
              de: `Wer sagt Satz ${de}?`,
            }),
            options: [
              inLevel({ en: 'Tom', fa: 'تام', de: 'Tom' }),
              inLevel({ en: 'Anna', fa: 'آنا', de: 'Anna' }),
              inLevel({ en: 'Nobody', fa: 'هیچ‌کس', de: 'Niemand' }),
            ],
            answer: 'Tom',
          }
        : {
            type: 'richtig-falsch',
            prompt: inLevel({
              en: `${speakerOf(index)} says sentence ${en}.`,
              fa: `${speakerOf(index) === 'Anna' ? 'آنا' : 'تام'} جملهٔ ${fa} را می‌گوید.`,
              de: `${speakerOf(index)} sagt Satz ${de}.`,
            }),
            answer: true,
          }),
      line: index + 1,
      explanation: {
        en: `${speakerOf(index)} says *Das ist Satz ${de}.*`,
        fa: `${speakerOf(index) === 'Anna' ? 'آنا' : 'تام'} می‌گوید *Das ist Satz ${de}.*`,
        de: `${speakerOf(index)} sagt *Das ist Satz ${de}.*`,
      },
    })),
  }
  if (status === 'published') {
    const read = nodeFileSchema.safeParse(node)
    if (read.success) {
      node.review = [{ reviewer: 'Fixture reviewer', date: '2026-12-06', questions: questionFingerprints(read.data) }]
    }
  }
  return stringify(node)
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

/** The problems of the fixture content with its published conversation changed, as place and message. Its recordings are not asked for. */
export async function conversationProblemsWith(change: Parameters<typeof changeReviewedNode>[0]) {
  const content = await fixtureContentWith({ [CONVERSATION]: changeReviewedNode(change) })
  const { report } = await compileContent(content, { requireAudio: false })
  return report.errors.map(({ where, message }) => ({ where, message }))
}

/** The problems of the fixture content with one more conversation (`conversationNode`), as file, place and message. */
export async function problemsWithAnotherConversation(options: Parameters<typeof conversationNode>[0]) {
  const file = `nodes/conversation/conversation-${options.chapter}.yaml`
  const content = await fixtureContentWith({ [file]: () => conversationNode(options) })
  const { report } = await compileContent(content, { requireAudio: false })
  return report.errors.map(({ file, where, message }) => ({ file, where, message }))
}
