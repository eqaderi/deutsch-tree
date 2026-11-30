import type { Glossary, RichText, RuleLine, RulePoint, TermPart } from './index.ts'

/** What to make of each kind of part of rich text: plain text, German, or a marked term. */
export interface PartCases<T> {
  text: (text: string) => T
  german: (de: string) => T
  term: (term: TermPart) => T
}

/**
 * The one place that tells the kinds of part of rich text apart. A new kind
 * of part goes into `PartCases`, and the type checker then finds every place
 * that has to show it.
 */
export function matchPart<T>(part: RichText[number], cases: PartCases<T>): T {
  if (typeof part === 'string') return cases.text(part)
  if ('term' in part) return cases.term(part)
  return cases.german(part.de)
}

/**
 * Rich text as one plain string: the German parts lose their mark. For
 * search and for documents written from content. The app shows rich text
 * with `RichText` (src/app/German.tsx), and a label of it with `plainText`
 * there, which keeps the German left to right.
 *
 * A marked term is its visible text, or else its id: for its name, give the
 * text to `withTermNames` first.
 */
export function textOf(text: RichText): string {
  return text
    .map((part) =>
      matchPart(part, {
        text: (plain) => plain,
        german: (de) => de,
        term: (term) => (term.text ? textOf(term.text) : term.term),
      }),
    )
    .join('')
}

/**
 * The text with each marked term replaced by what the page shows for it: the
 * mark's visible text, or else the term's name in `glossary`. For text that
 * is used without the glossary beside it, such as search.
 */
export function withTermNames(text: RichText, glossary: Glossary): RichText {
  return text.flatMap((part) =>
    matchPart<RichText>(part, {
      text: () => [part],
      german: () => [part],
      term: (term) => term.text ?? glossary[term.term]?.name ?? [term.term],
    }),
  )
}

/** A point of a rule as its text and its lines, which a point without lines has none of. */
export function pointParts(point: RulePoint): { text: RichText; lines: RuleLine[] } {
  return Array.isArray(point) ? { text: point, lines: [] } : point
}

/** The texts of a point of a rule in reading order: its text, then the label and the text of each line. */
export function textsOfPoint(point: RulePoint): RichText[] {
  const { text, lines } = pointParts(point)
  return [text, ...lines.flatMap((line) => (line.label ? [line.label, line.text] : [line.text]))]
}
