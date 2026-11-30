import { use } from 'react'
import type { GlossaryTerm } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { loadGlossary } from './content.ts'

/**
 * A term of the glossary in the language of the page, or undefined when the
 * glossary has no such term (the pipeline lets no mark through without its
 * entry). The glossary is loaded on first use.
 */
export function useGlossaryEntry(term: string): GlossaryTerm | undefined {
  const { language } = useLanguage()
  return use(loadGlossary(language))[term]
}
