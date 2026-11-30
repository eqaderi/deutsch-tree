import { withoutTermMarks } from '../../content-model/term-marks.ts'
import { explainingTextsOf } from '../explaining-texts.ts'
import { type ContentCheck, type ContentProblem, GLOSSARY_FILE, problemIn, type Severity } from './check.ts'

/**
 * No paragraph or point of an explanation is longer than three sentences
 * (content/README.md, "A published grammar node"), so that a page never shows
 * a wall of text.
 *
 * A **warning** for now: the real content is rewritten chapter by chapter,
 * and the chapters not yet rewritten give it. Once every chapter is done, it
 * becomes an error by changing `SEVERITY` below.
 *
 * It looks at the texts that explain (explaining-texts.ts) and the
 * explanation of each glossary term, in English and Persian. The simple German is left as
 * it is until it gets its own pass.
 */
const SEVERITY: Severity = 'warning'

/** The most sentences in one paragraph or point. */
const MOST_SENTENCES = 3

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
 * stands for one word. A sentence ends at `.`, `!`, `?` or the Persian `؟`
 * before a space or the end; a run such as `?!` or `...` is one end, and the
 * dots of "e.g." and "i.e." end nothing. Text after the last end is one
 * sentence more.
 */
function sentenceCount(text: string): number {
  const visible = withoutTermMarks(text, 'X')
  const outsideGerman = visible.replace(/\*[^*]+\*/g, 'X').replace(/\b(e\.g|i\.e)\./gi, '$1')
  const parts = outsideGerman.split(/[.!?؟]+(?=[\s)"'»”’]|$)/u)
  const last = parts.pop() ?? ''
  return parts.length + (/[\p{L}\p{N}]/u.test(last) ? 1 : 0)
}
