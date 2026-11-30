/**
 * How many sentences a text that explains has, for the checks that keep
 * explanations short (checks/paragraphs-are-short.ts,
 * checks/lines-are-one-sentence.ts).
 */
import { withoutTermMarks } from '../content-model/term-marks.ts'

/** The languages whose explanations are written in the short style so far. */
export const SHORT_STYLE_LANGUAGES = ['en', 'fa'] as const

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
export function sentenceCount(text: string): number {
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
