import type { NodeFile } from '../../content-model/index.ts'
import { TERM_MARK } from '../../content-model/term-marks.ts'
import { type ContentCheck, type ContentProblem, GLOSSARY_FILE, problemIn } from './check.ts'

/**
 * No paragraph or point of an explanation is longer than three sentences
 * (content/README.md, "A published grammar node"), so that a page never shows
 * a wall of text.
 *
 * A **warning** for now: the real content is rewritten chapter by chapter,
 * and the chapters not yet rewritten give it. Once every chapter is done, it
 * becomes an error by changing `SEVERITY` below.
 *
 * It looks at the explanations (a grammar rule and its points; an exam
 * part's task, scoring and approach steps), the reason of each mistake, and
 * the explanation of each question and practice item, and the explanation
 * of each glossary term, in English and Persian. The simple German is left as
 * it is until it gets its own pass.
 */
const SEVERITY: 'error' | 'warning' = 'warning'

/** The most sentences in one paragraph or point. */
const MOST_SENTENCES = 3

export const paragraphsAreShort: ContentCheck = ({ nodes, glossary }) => [
  ...nodes.flatMap((checked) =>
    paragraphsOf(checked.node).flatMap(({ where, text, question }) => {
      const message = tooLong(text)
      return message
        ? [problemIn(checked, { severity: SEVERITY, ...(question ? { question } : {}), where, message })]
        : []
    }),
  ),
  ...(glossary ?? []).flatMap((entry, index) =>
    LANGUAGES.flatMap((language): ContentProblem[] => {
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

/** The languages whose explanations are written in the short style. */
const LANGUAGES = ['en', 'fa'] as const

interface Paragraph {
  where: string
  text: string
  question?: string
}

function paragraphsOf(node: NodeFile): Paragraph[] {
  return LANGUAGES.flatMap((language) => [
    ...Object.entries(node.explanations?.[language] ?? {}).flatMap(([name, value]) =>
      typeof value === 'string'
        ? [{ where: `explanations.${language}.${name}`, text: value }]
        : value.map((text, index) => ({ where: `explanations.${language}.${name}[${index}]`, text })),
    ),
    ...(node.mistakes ?? []).map((mistake, index) => ({
      where: `mistakes[${index}].why.${language}`,
      text: mistake.why[language],
    })),
    ...(node.questions ?? []).map((question, index) => ({
      where: `questions[${index}].explanation.${language}`,
      text: question.explanation[language],
      question: question.id,
    })),
    ...(node.practice ?? []).flatMap((task, taskIndex) =>
      task.items.map((item, index) => ({
        where: `practice[${taskIndex}].items[${index}].explanation.${language}`,
        text: item.explanation[language],
        question: `${task.id}/${item.id}`,
      })),
    ),
  ])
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
  const visible = text.replace(TERM_MARK, (_mark, _id, shown: string | undefined) => shown ?? 'X')
  const outsideGerman = visible.replace(/\*[^*]+\*/g, 'X').replace(/\b(e\.g|i\.e)\./gi, '$1')
  const parts = outsideGerman.split(/[.!?؟]+(?=[\s)"'»”’]|$)/u)
  const last = parts.pop() ?? ''
  return parts.length + (/[\p{L}\p{N}]/u.test(last) ? 1 : 0)
}
