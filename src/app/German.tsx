import { type ReactNode, use } from 'react'
import type { RichText as RichTextParts, TermPart } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { loadGlossary } from './content.ts'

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
    .map((part) => {
      if (typeof part === 'string') return part
      if ('term' in part) return part.text ? plainText(part.text) : part.term
      return `⁦${part.de}⁩`
    })
    .join('')
}

/** Learner-language text with its German parts marked as German, and each marked term by its name. */
export function RichText({ parts }: { parts: RichTextParts }) {
  return parts.map((part, index) => {
    if (typeof part === 'string') return part
    if ('term' in part) return <TermName key={index} term={part} />
    return <German key={index}>{part.de}</German>
  })
}

/** A marked term as plain text: what the mark shows, or else the term's name in the glossary. */
function TermName({ term }: { term: TermPart }) {
  const { language } = useLanguage()
  // The glossary is loaded only for a mark that shows the name.
  const name = term.text ?? use(loadGlossary(language))[term.term]?.name ?? [term.term]
  return <RichText parts={name} />
}
