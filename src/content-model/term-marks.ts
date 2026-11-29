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
  return [...source.matchAll(TERM_MARK)].map(markOf)
}

/** A source text cut at its term marks: the text before, between and after them (maybe empty), and each mark, in order. */
export function splitAtTermMarks(source: string): Array<string | TermMark> {
  const pieces: Array<string | TermMark> = []
  let from = 0
  for (const match of source.matchAll(TERM_MARK)) {
    pieces.push(source.slice(from, match.index), markOf(match))
    from = match.index + match[0].length
  }
  pieces.push(source.slice(from))
  return pieces
}

function markOf([, id = '', text]: RegExpMatchArray): TermMark {
  return { id: id.trim(), ...(text === undefined ? {} : { text: text.trim() }) }
}

/**
 * The text with each mark replaced by its visible text, or by `name` when it
 * shows the glossary name (a space, unless a rule needs a word there). For
 * the rules about how a text is written, which hold the glossary's names to
 * them where the glossary is checked.
 */
export function withoutTermMarks(source: string, name = ' '): string {
  return source.replace(TERM_MARK, (_mark, _id, text: string | undefined) => text ?? name)
}
