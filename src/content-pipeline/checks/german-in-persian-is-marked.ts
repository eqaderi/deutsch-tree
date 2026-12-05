import { persianTextsOf, persianTextsOfGlossary, unmarkedGerman } from '../persian-texts.ts'
import { CHAPTERS_FILE, type ContentCheck, type ContentProblem, GLOSSARY_FILE, problemIn } from './check.ts'

/**
 * In Persian text, every piece of German stands in asterisks.
 *
 * A Persian page runs right to left. German that is not marked is laid out
 * with the Persian around it, and its hyphens and brackets land on the wrong
 * side: "-st" is shown as "st-". Marked German is shown left to right.
 *
 * The rule takes every Latin letter for German, because Persian is written
 * without any. A level ("B1") or a name in Latin letters goes in asterisks
 * too. It covers the texts in which asterisks mark German: titles, chapter
 * names, purposes, explanations, the headings of tables, the meanings of phrases, captions of
 * diagrams, the one-line reasons of mistakes, questions and the items
 * of practice tasks, and the names and explanations of the glossary. A diagram's labels hold no German at all; the schema
 * says so.
 *
 * The meaning of a vocabulary word is plain text: it is shown as written,
 * asterisks and all, and it is the prompt when the word is asked. So it may
 * hold no Latin letter at all, marked or not.
 */
export const germanInPersianIsMarked: ContentCheck = ({ nodes, chapters, glossary }) => {
  const problems: ContentProblem[] = []

  for (const checked of nodes) {
    for (const { where, text, question } of persianTextsOf(checked.node)) {
      const message = unmarkedGerman(text)
      if (message) problems.push(problemIn(checked, { ...(question ? { question } : {}), where, message }))
    }
  }

  for (const checked of nodes) {
    ;(checked.node.words ?? []).forEach((word, index) => {
      const german = word.meaning === undefined ? undefined : /\p{Script=Latin}+/u.exec(word.meaning.fa)?.[0]
      if (german === undefined) return
      problems.push(
        problemIn(checked, {
          where: `words[${index}].meaning.fa`,
          message: `Latin letters in a meaning: "${german}". A meaning is plain text, shown as it is written, so German in it reads in the wrong order on a Persian page; write the meaning in Persian only`,
        }),
      )
    })
  }

  ;(chapters ?? []).forEach((chapter, index) => {
    for (const field of ['title', 'youCanNow'] as const) {
      const message = unmarkedGerman(chapter[field].fa)
      if (message) problems.push({ file: CHAPTERS_FILE, where: `[${index}].${field}.fa`, message })
    }
  })

  for (const { where, text } of persianTextsOfGlossary(glossary ?? [])) {
    const message = unmarkedGerman(text)
    if (message) problems.push({ file: GLOSSARY_FILE, where, message })
  }

  return problems
}
