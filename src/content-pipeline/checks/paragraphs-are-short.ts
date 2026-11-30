import { withoutTermMarks } from '../../content-model/term-marks.ts'
import { explainingTextsOf, linesOf } from '../explaining-texts.ts'
import { type ContentCheck, type ContentProblem, GLOSSARY_FILE, problemIn, type Severity } from './check.ts'

/**
 * No paragraph or point of an explanation is longer than three sentences
 * (content/README.md, "A published grammar node"), so that a page never shows
 * a wall of text.
 *
 * An **error**: the grammar and exam-part nodes are rewritten in the short
 * style, and the explanations of the phrase and vocabulary nodes, not yet
 * rewritten, already keep to three sentences, so a wall of text cannot come
 * back. It was a warning while those chapters were rewritten one by
 * one; `SEVERITY` below is the one switch.
 *
 * A line under a point is shorter still: its label and its text together
 * are one sentence at most, so that the lines can be scanned.
 *
 * It looks at the texts that explain (explaining-texts.ts) and the
 * explanation of each glossary term, in English and Persian. The simple German is left as
 * it is until it gets its own pass.
 */
const SEVERITY: Severity = 'error'

/** The most sentences in one paragraph or point. */
const MOST_SENTENCES = 3

/** The most sentences in one line under a point, its label included. */
const MOST_SENTENCES_IN_A_LINE = 1

/** The languages whose explanations are written in the short style so far. */
const SHORT_STYLE_LANGUAGES = ['en', 'fa'] as const

export const paragraphsAreShort: ContentCheck = ({ nodes, glossary }) => [
  ...nodes.flatMap((checked) =>
    SHORT_STYLE_LANGUAGES.flatMap((language) => explainingTextsOf(checked.node, language)).flatMap(
      ({ where, text, question }) => {
        const message = tooLong(text)
        return message
          ? [problemIn(checked, { severity: SEVERITY, ...(question ? { question } : {}), where, message })]
          : []
      },
    ),
  ),
  ...nodes.flatMap((checked) =>
    SHORT_STYLE_LANGUAGES.flatMap((language) => linesOf(checked.node, language)).flatMap(({ where, text }) => {
      const sentences = sentenceCount(text)
      if (sentences <= MOST_SENTENCES_IN_A_LINE) return []
      const message = `${sentences} sentences in one line; a line under a point, with its label, is at most ${MOST_SENTENCES_IN_A_LINE} sentence. Shorten it, or make it a point of its own`
      return [problemIn(checked, { severity: SEVERITY, where, message })]
    }),
  ),
  ...(glossary ?? []).flatMap((entry, index) =>
    SHORT_STYLE_LANGUAGES.flatMap((language): ContentProblem[] => {
      const message = tooLong(entry.explanation[language])
      return message
        ? [{ severity: SEVERITY, file: GLOSSARY_FILE, where: `[${index}].explanation.${language}`, message }]
        : []
    }),
  ),
]

/** What is wrong with a paragraph that is too long, or undefined. */
function tooLong(text: string): string | undefined {
  const sentences = sentenceCount(text)
  if (sentences <= MOST_SENTENCES) return undefined
  return `${sentences} sentences in one paragraph; a paragraph or point has at most ${MOST_SENTENCES}. Keep the main point short and put the details in points of their own`
}

/**
 * The sentences of a text. A term mark counts as what the page shows: its
 * text after the bar, or one word for the glossary name (term-marks.ts).
 * German in asterisks is an example, not a sentence of the explanation, so it
 * stands for one word. A quote («…», "…", “…”, „…“) or a bracket stands for
 * one word too (`withoutQuotesAndBrackets`). A sentence ends at `.`, `!`, `?` or the
 * Persian `؟` before a space or the end; a run such as `?!` or `...` is one
 * end, and the dots of "e.g." and "i.e." end nothing. Text after the last end
 * is one sentence more.
 */
function sentenceCount(text: string): number {
  const visible = withoutTermMarks(text, 'X')
  const outsideGerman = visible.replace(/\*[^*]+\*/g, 'X').replace(/\b(e\.g|i\.e)\./gi, '$1')
  const parts = withoutQuotesAndBrackets(outsideGerman).split(/[.!?؟]+(?=[\s)"'»”’]|$)/u)
  const last = parts.pop() ?? ''
  return parts.length + (/[\p{L}\p{N}]/u.test(last) ? 1 : 0)
}

/** A quote or a bracket, with nothing of its own kind inside it. */
const QUOTE_OR_BRACKET = /«[^«»]*»|“[^“”]*”|„[^„“”]*[“”]|"[^"]*"|\([^()]*\)/gu

/**
 * The text with each quote and bracket as one word, so that a «؟» in a
 * quoted Persian phrase or in the translation of an example ends no
 * sentence. A quote that ends with an end mark before a capital letter, as
 * in `asks "Do you know where she lives?" German does`, ends its sentence
 * still; Persian has no capitals, so there the sentence goes on (its own
 * mark stands after the quote). Quotes inside quotes go first.
 */
function withoutQuotesAndBrackets(text: string): string {
  let rest = text
  for (let before = ''; before !== rest; ) {
    before = rest
    rest = rest.replace(QUOTE_OR_BRACKET, (quote: string, at: number, whole: string) =>
      /[.!?؟][»”“"')]*$/u.test(quote) && /^\s+\p{Lu}/u.test(whole.slice(at + quote.length)) ? 'X.' : 'X',
    )
  }
  return rest
}
