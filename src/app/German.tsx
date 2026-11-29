import type { ReactNode } from 'react'
import type { RichText as RichTextParts, TermPart } from '../content-model/index.ts'
import { matchPart } from '../content-model/rich-text.ts'
import { useGlossaryEntry } from './glossary.ts'

/** German text. It always reads left to right, also inside a right-to-left page. */
export function German({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span lang="de" dir="ltr" className={className ? `de ${className}` : 'de'}>
      {children}
    </span>
  )
}

/**
 * The same text as one string, for the places that take nothing else: the
 * name of the browser tab, and a string that an interface string is built
 * around. The German parts are wrapped in the Unicode marks that keep them
 * left to right ("first strong isolate" U+2066 … U+2069), since a string
 * cannot hold a <span>. A marked term is its visible text, or else its id:
 * none of these texts marks terms.
 */
export function plainText(parts: RichTextParts): string {
  return parts
    .map((part) =>
      matchPart(part, {
        text: (text) => text,
        german: (de) => `\u2066${de}\u2069`,
        term: (term) => (term.text ? plainText(term.text) : term.term),
      }),
    )
    .join('')
}

/**
 * Learner-language text with its German parts marked as German, and each
 * marked term by its name. `termAt` may show a term part (by its index in
 * `parts`) some other way, as the rule panel does with the first mention of a
 * term; where it gives nothing, the term is its name.
 */
export function RichText({
  parts,
  termAt,
}: {
  parts: RichTextParts
  termAt?: (term: TermPart, index: number) => ReactNode
}) {
  return parts.map((part, index) =>
    matchPart<ReactNode>(part, {
      text: (text) => text,
      german: (de) => <German key={index}>{de}</German>,
      term: (term) => termAt?.(term, index) ?? <TermName key={index} term={term} />,
    }),
  )
}

/** A marked term as plain text: what the mark shows, or else the term's name in the glossary. */
function TermName({ term }: { term: TermPart }) {
  // The glossary is loaded only for a mark that shows the name.
  return term.text ? <RichText parts={term.text} /> : <GlossaryName term={term.term} />
}

function GlossaryName({ term }: { term: string }) {
  return <RichText parts={useGlossaryEntry(term)?.name ?? [term]} />
}
