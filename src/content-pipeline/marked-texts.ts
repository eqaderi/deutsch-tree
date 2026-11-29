/**
 * Where term marks stand in a node. A mark is allowed in the texts that
 * explain: a rule and its points, the reason of a mistake, the explanation
 * of a question, and an exam part's task, scoring and approach. Never in
 * simple German, whose glossary is not written yet.
 */
import { LANGUAGES, type Language, type NodeFile } from '../content-model/index.ts'
import { type TermMark, termMarksIn } from '../content-model/term-marks.ts'
import { formatPath } from './checks/check.ts'

/** A text of a node that holds term marks, and its place. */
export interface MarkedText {
  /** The field, such as `explanations.en.rule`. */
  where: string
  /** The question it belongs to, if any. */
  question?: string
  marks: TermMark[]
  /** The language of a text that may hold marks; undefined for a text that may hold none in any language. */
  language?: Language
}

/** Every text of the node that holds a term mark, in file order. */
export function markedTextsOf(node: NodeFile): MarkedText[] {
  const found: MarkedText[] = []
  const visit = (value: unknown, at: PropertyKey[]) => {
    if (typeof value === 'string') {
      const marks = termMarksIn(value)
      if (marks.length === 0) return
      const language = languageOfMarkable(at)
      const question = questionOf(node, at)
      found.push({
        where: formatPath(at) ?? '',
        ...(question ? { question } : {}),
        marks,
        ...(language ? { language } : {}),
      })
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => {
        visit(item, [...at, index])
      })
    } else if (value !== null && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) visit(item, [...at, key])
    }
  }
  visit(node, [])
  return found
}

/** The language of the text at `at` if it is one that may mark terms (in some language), or undefined. */
function languageOfMarkable(at: readonly PropertyKey[]): Language | undefined {
  const [section, first, field, language, itemField, itemLanguage] = at
  const inLanguage = (value: PropertyKey | undefined) =>
    (LANGUAGES as readonly PropertyKey[]).includes(value as PropertyKey) ? (value as Language) : undefined
  if (section === 'explanations') return inLanguage(first)
  if (section === 'mistakes' && typeof first === 'number' && field === 'why') return inLanguage(language)
  if (section === 'questions' && typeof first === 'number' && field === 'explanation') return inLanguage(language)
  if (section === 'practice' && field === 'items' && itemField === 'explanation') return inLanguage(itemLanguage)
  return undefined
}

/** The id of the question that the place `at` lies in, if any. */
function questionOf(node: NodeFile, at: readonly PropertyKey[]): string | undefined {
  const [section, first, field, second] = at
  if (section === 'questions' && typeof first === 'number') return node.questions?.[first]?.id
  if (section === 'practice' && typeof first === 'number' && field === 'items' && typeof second === 'number') {
    const task = node.practice?.[first]
    const item = task?.items[second]
    return task && item ? `${task.id}/${item.id}` : undefined
  }
  return undefined
}
