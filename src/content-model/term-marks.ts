/**
 * Term marks: how a text points to a term of the glossary (content/README.md,
 * "Terms and the glossary"). `[[dativ]]` shows the term's name from the
 * glossary; `[[dativ|the dative]]` shows the text after the bar instead, for
 * a sentence that needs another form of the name. The mark is a reference:
 * the name and the explanation are written once, in the glossary.
 */

/** One mark: the glossary id between the brackets, and the visible text after a bar. Global, for `split` and `matchAll`. */
export const TERM_MARK = /\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g

/** A term mark in a source text. */
export interface TermMark {
  /** The id of the glossary entry. */
  id: string
  /** What the text shows instead of the term's name, if anything. */
  text?: string
}

/** Every term mark in a source text, in order. */
export function termMarksIn(source: string): TermMark[] {
  return [...source.matchAll(TERM_MARK)].map(([, id = '', text]) => ({
    id: id.trim(),
    ...(text === undefined ? {} : { text: text.trim() }),
  }))
}

/**
 * The text with each mark replaced by its visible text, or by a space when it
 * shows the glossary name. For the rules about how a text is written, which
 * hold the glossary's names to them where the glossary is checked.
 */
export function withoutTermMarks(source: string): string {
  return source.replace(TERM_MARK, (_mark, _id, text: string | undefined) => text ?? ' ')
}
