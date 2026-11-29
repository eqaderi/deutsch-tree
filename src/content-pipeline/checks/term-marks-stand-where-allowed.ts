import { EXPLAINING_TEXTS } from '../explaining-texts.ts'
import { markedTextsOf } from '../marked-texts.ts'
import { type ContentCheck, type ContentProblem, problemIn } from './check.ts'

/**
 * A term mark stands only in an English or Persian text that explains
 * (explaining-texts.ts). Only those are shown with their marks resolved;
 * anywhere else the brackets would be shown. Simple German marks no term:
 * the glossary has no German entries yet.
 */
export const termMarksStandWhereAllowed: ContentCheck = ({ nodes }) => {
  const problems: ContentProblem[] = []
  for (const checked of nodes) {
    for (const { where, question, place } of markedTextsOf(checked.node)) {
      if (place === 'allowed') continue
      const message =
        place === 'simple-german'
          ? 'a term mark in simple German: the glossary has no German explanations yet, so simple German names the term in words'
          : `a term mark is allowed only in ${EXPLAINING_TEXTS}; anywhere else it shows as written`
      problems.push(problemIn(checked, { ...(question ? { question } : {}), where, message }))
    }
  }
  return problems
}
