/**
 * The Persian texts of the content and the rules of content/persian-style.md
 * that a program can see in them.
 *
 * `persianProblem(text)` is every such rule for one Persian text in which
 * asterisks mark German: German stands in asterisks (`unmarkedGerman`), and
 * the spelling (`misspeltPersian`). A file that is not a node (a mock exam,
 * the official mock exams) asks it of each of its Persian texts, and the
 * interface strings are held to it in tests/language/strings.test.ts. The
 * texts of nodes, of the chapters and of the glossary are held to the same
 * rules by one check each, `german-in-persian-is-marked.ts` and
 * `persian-is-spelt-to-the-style-guide.ts`, over `persianTextsOf`,
 * `persianTextsOfChapters` and `persianTextsOfGlossary`: a new rule goes
 * into `persianProblem` and gets its own check, and a new Persian text of a
 * chapter gets its line in `persianTextsOfChapters`.
 */
import type { ChapterEntry, GlossaryEntry, NodeFile } from '../content-model/index.ts'
import { withoutTermMarks } from '../content-model/term-marks.ts'
import { misspeltPersian } from '../language/persian-spelling.ts'
import { explanationTextsOf } from './explaining-texts.ts'

/** One Persian text and its place: the field ("title.fa"), and the question or item it belongs to. */
export interface PersianText {
  where: string
  text: string
  question?: string
}

/** What breaks the rules for Persian text in the text, or nothing. Only the first problem is named. */
export function persianProblem(text: string): string | undefined {
  return unmarkedGerman(text) ?? misspeltPersian(text)
}

/**
 * Every Persian text of a node in which asterisks mark German: titles,
 * purposes, explanations, the headings of a table, captions of
 * diagrams, the meanings of phrases,
 * and the one-line reasons of mistakes, questions and practice items. The
 * meaning of a vocabulary word is not among them: it is plain text.
 */
export function persianTextsOf(node: NodeFile): PersianText[] {
  return writtenTextsOf(node).map((written) => ({ ...written, text: withoutTermMarks(written.text) }))
}

/**
 * The same texts as written. `persianTextsOf` takes a term mark for its
 * visible text, which is held to the rules here; a glossary name is held to
 * them where the glossary is checked.
 */
function writtenTextsOf(node: NodeFile): PersianText[] {
  return [
    { where: 'title.fa', text: node.title.fa },
    ...(node.purpose ? [{ where: 'purpose.fa', text: node.purpose.fa }] : []),
    ...explanationTextsOf(node, 'fa'),
    ...(node.table?.columns ?? []).map((column, index) => ({ where: `table.columns[${index}].fa`, text: column.fa })),
    ...(node.diagrams ?? []).map((diagram, index) => ({
      where: `diagrams[${index}].caption.fa`,
      text: diagram.caption.fa,
    })),
    ...(node.mistakes ?? []).map((mistake, index) => ({ where: `mistakes[${index}].why.fa`, text: mistake.why.fa })),
    ...(node.phrases ?? []).map((phrase, index) => ({
      where: `phrases[${index}].meaning.fa`,
      text: phrase.meaning.fa,
    })),
    ...(node.questions ?? []).map((question, index) => ({
      where: `questions[${index}].explanation.fa`,
      text: question.explanation.fa,
      question: question.id,
    })),
    ...(node.practice ?? []).flatMap((task, taskIndex) =>
      task.items.map((item, index) => ({
        where: `practice[${taskIndex}].items[${index}].explanation.fa`,
        text: item.explanation.fa,
        question: `${task.id}/${item.id}`,
      })),
    ),
  ]
}

/** The first run of Latin letters outside asterisks, with the hyphens and dots that belong to it. */
const LATIN_RUN = /[-.’'(]*\p{Script=Latin}[\p{Script=Latin}\p{Mark}\-.’'()]*/u

/** The German in a Persian text that stands outside asterisks, as a problem, or nothing. */
export function unmarkedGerman(text: string): string | undefined {
  const outsideAsterisks = text.replace(/\*[^*]+\*/g, ' ')
  const german = LATIN_RUN.exec(outsideAsterisks)?.[0]
  if (german === undefined) return undefined
  return `German outside asterisks: "${german}". A Persian page shows it in the wrong order; write *${german}*`
}

/** The Persian texts of the chapters: each chapter's name and its "you can now" line, with its place in chapters.yaml. */
export function persianTextsOfChapters(chapters: readonly ChapterEntry[]): PersianText[] {
  return chapters.flatMap((chapter, index) =>
    (['title', 'youCanNow'] as const).map((field) => ({ where: `[${index}].${field}.fa`, text: chapter[field].fa })),
  )
}

/** The Persian texts of the glossary: each term's name, equivalent and explanation, with its place in glossary.yaml. */
export function persianTextsOfGlossary(glossary: readonly GlossaryEntry[]): PersianText[] {
  return glossary.flatMap((entry, index) => [
    { where: `[${index}].name.fa`, text: entry.name.fa },
    ...(entry.equivalent?.fa === undefined ? [] : [{ where: `[${index}].equivalent.fa`, text: entry.equivalent.fa }]),
    { where: `[${index}].explanation.fa`, text: entry.explanation.fa },
  ])
}
