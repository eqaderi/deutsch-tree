import { misspeltPersian } from '../../language/persian-spelling.ts'
import { type PersianText, persianTextsOf, persianTextsOfGlossary } from '../persian-texts.ts'
import { CHAPTERS_FILE, type ContentCheck, type ContentProblem, GLOSSARY_FILE, problemIn } from './check.ts'

/**
 * Persian text follows the spelling of content/persian-style.md: Persian ی
 * and ک, Persian digits, and a half-space after می and before ها. German in
 * asterisks is left alone. It covers the same texts as the rule that German
 * stands in asterisks, the meanings of words, the chapter names and the glossary.
 */
export const persianIsSpeltToTheStyleGuide: ContentCheck = ({ nodes, chapters, glossary }) => {
  const problems: ContentProblem[] = []

  for (const checked of nodes) {
    const texts: PersianText[] = [
      ...persianTextsOf(checked.node),
      ...(checked.node.words ?? []).flatMap((word, index) =>
        word.meaning === undefined ? [] : [{ where: `words[${index}].meaning.fa`, text: word.meaning.fa }],
      ),
    ]
    for (const { where, text, question } of texts) {
      const message = misspeltPersian(text)
      if (message) problems.push(problemIn(checked, { ...(question ? { question } : {}), where, message }))
    }
  }

  ;(chapters ?? []).forEach((chapter, index) => {
    for (const field of ['title', 'youCanNow'] as const) {
      const message = misspeltPersian(chapter[field].fa)
      if (message) problems.push({ file: CHAPTERS_FILE, where: `[${index}].${field}.fa`, message })
    }
  })

  for (const { where, text } of persianTextsOfGlossary(glossary ?? [])) {
    const message = misspeltPersian(text)
    if (message) problems.push({ file: GLOSSARY_FILE, where, message })
  }

  return problems
}
