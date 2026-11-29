import { markedTextsOf } from '../marked-texts.ts'
import { type ContentCheck, type ContentProblem, problemIn } from './check.ts'

/**
 * A term mark stands only in an English or Persian text that explains: a
 * rule and its points, the reason of a mistake, the explanation of a
 * question, and an exam part's task, scoring and approach. Only those are
 * shown with their marks resolved; anywhere else the brackets would be shown.
 * Simple German marks no term: the glossary has no German entries yet.
 */
export const termMarksStandWhereAllowed: ContentCheck = ({ nodes }) => {
  const problems: ContentProblem[] = []
  for (const checked of nodes) {
    for (const { where, question, language } of markedTextsOf(checked.node)) {
      if (language === 'en' || language === 'fa') continue
      const message =
        language === 'de'
          ? 'a term mark in simple German: the glossary has no German explanations yet, so simple German names the term in words'
          : 'a term mark is allowed only in a rule and its points, the reason of a mistake, the explanation of a question or practice item and the explanations of an exam part; anywhere else it shows as written'
      problems.push(problemIn(checked, { ...(question ? { question } : {}), where, message }))
    }
  }
  return problems
}
