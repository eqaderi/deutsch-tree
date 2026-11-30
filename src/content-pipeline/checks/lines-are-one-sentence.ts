import { linesOf } from '../explaining-texts.ts'
import { SHORT_STYLE_LANGUAGES, sentenceCount } from '../sentences.ts'
import { type ContentCheck, problemIn } from './check.ts'

/**
 * A line under a point is one sentence at most, its label and its text
 * together (content/README.md, "A published grammar node"), so that the
 * lines can be scanned. A longer line is shortened or made a point of its
 * own. It looks at the lines in English and Persian, and counts sentences as
 * paragraphs-are-short.ts does (sentences.ts).
 */
export const linesAreOneSentence: ContentCheck = ({ nodes }) =>
  nodes.flatMap((checked) =>
    SHORT_STYLE_LANGUAGES.flatMap((language) => linesOf(checked.node, language)).flatMap(({ where, text }) => {
      const sentences = sentenceCount(text)
      if (sentences <= MOST_SENTENCES_IN_A_LINE) return []
      const message = `${sentences} sentences in one line; a line under a point, with its label, is at most ${MOST_SENTENCES_IN_A_LINE} sentence. Shorten it, or make it a point of its own`
      return [problemIn(checked, { severity: 'error', where, message })]
    }),
  )

/** The most sentences in one line under a point, its label included. */
const MOST_SENTENCES_IN_A_LINE = 1
