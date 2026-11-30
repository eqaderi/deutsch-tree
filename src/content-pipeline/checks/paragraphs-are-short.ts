import { explainingTextsOf } from '../explaining-texts.ts'
import { SHORT_STYLE_LANGUAGES, sentenceCount } from '../sentences.ts'
import { type ContentCheck, type ContentProblem, GLOSSARY_FILE, problemIn, type Severity } from './check.ts'

/**
 * No paragraph or point of an explanation is longer than three sentences
 * (content/README.md, "A published grammar node"), so that a page never shows
 * a wall of text.
 *
 * An **error**: the grammar and exam-part nodes are rewritten in the short
 * style, and the explanations of the phrase and vocabulary nodes, not yet
 * rewritten, already keep to three sentences, so a wall of text cannot come
 * back. It was a warning while those chapters were rewritten one by
 * one; `SEVERITY` below is the one switch.
 *
 * A line under a point is shorter still (lines-are-one-sentence.ts).
 *
 * It looks at the texts that explain (explaining-texts.ts) and the
 * explanation of each glossary term, in English and Persian. The simple German is left as
 * it is until it gets its own pass.
 */
const SEVERITY: Severity = 'error'

/** The most sentences in one paragraph or point. */
const MOST_SENTENCES = 3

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
