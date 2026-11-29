import type { Glossary, RichText } from './index.ts'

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
    .map((part) => {
      if (typeof part === 'string') return part
      if ('term' in part) return part.text ? textOf(part.text) : part.term
      return part.de
    })
    .join('')
}

/**
 * The text with each marked term replaced by what the page shows for it: the
 * mark's visible text, or else the term's name in `glossary`. For text that
 * is used without the glossary beside it, such as search.
 */
export function withTermNames(text: RichText, glossary: Glossary): RichText {
  return text.flatMap((part) =>
    typeof part !== 'string' && 'term' in part ? (part.text ?? glossary[part.term]?.name ?? [part.term]) : [part],
  )
}
