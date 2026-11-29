import { markedTextsOf } from '../marked-texts.ts'
import { type ContentCheck, type ContentProblem, GLOSSARY_FILE, problemIn } from './check.ts'

/**
 * A term mark names an entry of the glossary. Its name and its explanation
 * are written there once, so a mark that names nothing would leave a term
 * unexplained. Marks where no mark may stand are the business of
 * `termMarksStandWhereAllowed`.
 */
export const termMarksNameGlossaryEntries: ContentCheck = ({ nodes, glossary }) => {
  // An unusable glossary is reported where it is read.
  if (!glossary) return []
  const ids = new Set(glossary.map((entry) => entry.id))
  const problems: ContentProblem[] = []
  for (const checked of nodes) {
    for (const { where, question, marks, language } of markedTextsOf(checked.node)) {
      if (language === undefined || language === 'de') continue
      for (const { id } of marks) {
        if (ids.has(id)) continue
        problems.push(
          problemIn(checked, {
            ...(question ? { question } : {}),
            where,
            message: `the term mark [[${id}]] names no entry of ${GLOSSARY_FILE}: add the term there, or mark one that is in it`,
          }),
        )
      }
    }
  }
  return problems
}
