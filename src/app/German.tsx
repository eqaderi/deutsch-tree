import type { ReactNode } from 'react'
import type { RichText as RichTextParts, TermPart } from '../content-model/index.ts'
import { matchPart } from '../content-model/rich-text.ts'
import { isGermanSentence } from '../language/german-sentence.ts'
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
 *
 * `prose` says the text is an explanation written in sentences (a rule, a
 * point, the reason of a mistake, the explanation of an answer or a term, an
 * exam part's texts, a caption), not a label such as a title. Its German
 * sentences and half sentences (`isGermanSentence`) are then marked
 * `de-sentence`, which a Persian page sets off from the Persian around them
 * as one piece. The marks right after such a sentence («.», «،») are kept
 * with it, so that a Persian row never starts with them. Its other German
 * parts, a word or a short phrase (*sie wohnt*), are marked `de-phrase`,
 * which a Persian page keeps on one row.
 */
export function RichText({
  parts,
  termAt,
  prose = false,
}: {
  parts: RichTextParts
  termAt?: (term: TermPart, index: number) => ReactNode
  prose?: boolean
}) {
  const sentenceAt = (index: number) => {
    const part = parts[index]
    return prose && part !== undefined && matchPart(part, { ...FALSE_FOR_TEXT_AND_TERM, german: isGermanSentence })
  }
  /** The marks that open the text after the part at `index`, where that part is a German sentence. */
  const marksAfter = (index: number) => {
    const next = parts[index + 1]
    if (!sentenceAt(index) || next === undefined) return ''
    return matchPart(next, {
      text: (text) => MARKS_AFTER_A_SENTENCE.exec(text)?.[0] ?? '',
      german: () => '',
      term: () => '',
    })
  }

  return parts.map((part, index) =>
    matchPart<ReactNode>(part, {
      text: (whole) => {
        const text = whole.slice(marksAfter(index - 1).length)
        return index > 0 && text.startsWith(HALF_SPACE) ? <HalfSpaceAfterGerman key={index} text={text} /> : text
      },
      german: (de) => {
        const german = (
          <German key={index} className={sentenceAt(index) ? 'de-sentence' : prose ? 'de-phrase' : undefined}>
            {wholeWords(de)}
          </German>
        )
        const marks = marksAfter(index)
        return marks ? (
          <span key={index} className="de-sentence-and-marks">
            {german}
            {marks}
          </span>
        ) : (
          german
        )
      },
      term: (term) => termAt?.(term, index) ?? <TermName key={index} term={term} />,
    }),
  )
}

/** The cases of `matchPart` for a part that is not German: text and a term are never a German sentence. */
const FALSE_FOR_TEXT_AND_TERM = { text: () => false, term: () => false } as const

/** Punctuation that closes or follows a sentence, which no row may start with. */
const MARKS_AFTER_A_SENTENCE = /^[.,;:!?)\]»،؛؟]+/

const HALF_SPACE = '\u200C'

/** A character after which a browser may break a row inside a word: a hyphen, a dash or a slash. */
const BREAKS_INSIDE_A_WORD = /[-\u2010\u2013\u2014/]/

/**
 * German with each word that a browser could break inside (after its hyphen
 * or slash: *-en*, *er/sie/es*) kept whole, so that no row ends in «-» with
 * «en» on the next. The text wraps only between words.
 */
function wholeWords(de: string): ReactNode {
  const words = de.split(/(\s+)/)
  if (!words.some((word) => BREAKS_INSIDE_A_WORD.test(word))) return de
  return words.map((word, index) =>
    BREAKS_INSIDE_A_WORD.test(word) ? (
      <span key={index} className="de-word">
        {word}
      </span>
    ) : (
      word
    ),
  )
}

/**
 * Persian text that a half-space joins to the German before it: a German name
 * with a Persian ending, «*Modalverb*‌ها» (content/persian-style.md, §3).
 * Between Persian letters the half-space shows as a little room; next to
 * Latin letters it has no width, and the ending would touch the name. The
 * half-space keeps that room here.
 */
function HalfSpaceAfterGerman({ text }: { text: string }) {
  return (
    <>
      <span className="half-space">{HALF_SPACE}</span>
      {text.slice(HALF_SPACE.length)}
    </>
  )
}

/**
 * A title inside a flex box such as a link: one box, since in a flex box each
 * loose piece of text would lose its spaces.
 */
export function TitleInFlexBox({ parts }: { parts: RichTextParts }) {
  return (
    <span>
      <RichText parts={parts} />
    </span>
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
