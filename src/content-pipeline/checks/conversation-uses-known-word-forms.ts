import { asLearned, type NodeFile, pluralAsLearned, WORD } from '../../content-model/index.ts'
import { byCurriculumOrder } from '../curriculum-order.ts'
import { type ContentCheck, type ContentProblem, problemIn } from './check.ts'

/**
 * A conversation is written with the word forms that the nodes before it in
 * the curriculum order hold. Every other form of its lines is listed as a
 * warning, so that the writer sees where the conversation runs ahead of the
 * learner. A form is listed once per conversation, at the first line that
 * holds it. Its own new words, the names of its speakers and the names that
 * it lists are left out.
 *
 * Forms are compared as written, with no dictionary, so the list is rough on
 * purpose: it names *kommst* when only *kommt* was seen. Only the capital at
 * the start of a sentence makes no difference. An earlier node holds its
 * forms whether it is published or coming soon: the list is read against the
 * curriculum as it will be. It is a list for the writer to read, and it
 * fails nothing.
 */
export const conversationUsesKnownWordForms: ContentCheck = ({ nodes, chapters }) => {
  // Without the chapter list there is no curriculum order; the pipeline reports that itself.
  if (chapters === null) return []
  const place = byCurriculumOrder(chapters)
  const problems: ContentProblem[] = []
  const earlier = new Forms()
  for (const checked of [...nodes].sort((a, b) => place(a.node, b.node))) {
    const { node } = checked
    if (node.kind === 'conversation') {
      const own = new Forms(ownGermanOf(node))
      const listed = new Forms()
      for (const [index, line] of (node.lines ?? []).entries()) {
        for (const form of formsOf(line.de)) {
          if (earlier.has(form) || own.has(form) || listed.has(form)) continue
          listed.add(form)
          problems.push(
            problemIn(checked, {
              severity: 'warning',
              where: `lines[${index}].de`,
              message: `"${form.written}" (line ${index + 1}) stands in no earlier node and is no new word or name of this conversation`,
            }),
          )
        }
      }
    }
    for (const text of taughtGermanOf(node)) earlier.addAll(text)
  }
  return problems
}

/** A word form of a German text, as written, and whether it starts a sentence there. */
interface Form {
  written: string
  startsASentence: boolean
}

/**
 * What stands between the end of a sentence and the first word of the next,
 * beside spaces: an opening quotation mark, a bracket or a dash.
 */
const BEFORE_A_FIRST_WORD = /[\s„“"»«‚‘'(–—-]+$/u

/** A sentence ends at a full stop, a question mark, an exclamation mark or an ellipsis. */
const SENTENCE_END = /[.!?…]$/

/** The word forms of a German text, in the order they stand. */
function formsOf(text: string): Form[] {
  return [...text.matchAll(WORD)].map((match) => {
    const before = text.slice(0, match.index).replace(BEFORE_A_FIRST_WORD, '')
    return { written: match[0], startsASentence: before === '' || SENTENCE_END.test(before) }
  })
}

/** A form without the capital that the start of a sentence gave it. */
function withoutCapital(written: string): string {
  return written.charAt(0).toLocaleLowerCase('de') + written.slice(1)
}

/**
 * A set of word forms, compared as written. The first word of a sentence is
 * in it both ways, with its capital and without: "Trinken wir …?" holds
 * "trinken", and "Trinken" at the start of a sentence is held by "trinken".
 */
class Forms {
  readonly #written = new Set<string>()

  constructor(texts: readonly string[] = []) {
    for (const text of texts) this.addAll(text)
  }

  add({ written, startsASentence }: Form): void {
    this.#written.add(written)
    if (startsASentence) this.#written.add(withoutCapital(written))
  }

  addAll(text: string): void {
    for (const form of formsOf(text)) this.add(form)
  }

  has({ written, startsASentence }: Form): boolean {
    return this.#written.has(written) || (startsASentence && this.#written.has(withoutCapital(written)))
  }
}

/**
 * What a conversation may use without an earlier node: its new words, the
 * names of its speakers and the names that it lists.
 */
function ownGermanOf(node: NodeFile): string[] {
  return [
    ...(node.newWords ?? []).map(({ word }) => word),
    ...(node.speakers ?? []).map(({ name }) => name),
    ...(node.names ?? []),
  ]
}

/**
 * The German of a node in which a learner meets word forms: its words with
 * their plurals and examples, the cells of its table, its examples, its
 * questions, its phrases with their examples, and the lines of a
 * conversation. A conjugation table teaches *ich komme* as surely as an
 * example does. A rule in running text, a mistake, a pattern and a
 * definition are left out: they talk about forms. So is the heading of a
 * column, which names the column.
 */
function taughtGermanOf(node: NodeFile): string[] {
  return [
    ...(node.words ?? []).flatMap((word) => [asLearned(word), pluralAsLearned(word), word.example?.de]),
    ...(node.table?.rows ?? []).flat().map(withoutPartsOfWords),
    ...(node.examples ?? []).map(({ de }) => de),
    ...(node.questions ?? []).flatMap(germanOfQuestion),
    ...(node.phrases ?? []).flatMap((phrase) => [phrase.de, phrase.example.de]),
    ...(node.lines ?? []).map(({ de }) => de),
  ].filter((text) => text !== undefined)
}

/**
 * A part of a word, as a table writes an ending, a prefix or a joining
 * letter: with a hyphen where the rest of the word goes ("-en", "be-",
 * "-s-"). A hyphen inside a word ("E-Mail") makes no part.
 */
const PART_OF_A_WORD = /(?<![\p{L}\p{N}])-[\p{L}\p{N}]+-?|[\p{L}\p{N}]+-(?![\p{L}\p{N}])/gu

/**
 * A cell of a table without the parts of words in it: "-en" is no form that
 * a line could hold. The rest of the cell is read as a whole, also a grammar
 * word in brackets ("die Kollegen (Plural)"): it is German too, and nothing
 * in the cell tells it from the form it describes.
 */
function withoutPartsOfWords(cell: string): string {
  return cell.replace(PART_OF_A_WORD, ' ')
}

/** What a question shows and accepts: its text, its options and its answers. */
function germanOfQuestion(question: NonNullable<NodeFile['questions']>[number]): string[] {
  switch (question.type) {
    case 'multiple-choice':
    case 'gap-fill':
      return [question.prompt, ...question.options]
    case 'true-false':
    case 'find-error':
      return [question.prompt]
    case 'typed-answer':
    case 'typed-gap-fill':
      return [question.prompt, ...question.answers]
    case 'word-order':
      return question.answers.flat()
    case 'matching':
      return question.answer.flat()
  }
}
