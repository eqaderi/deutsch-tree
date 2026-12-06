/**
 * Where term marks stand in a node. A mark is allowed in the English and
 * Persian texts that explain (explaining-texts.ts). Never in simple German,
 * whose glossary is not written yet, and never in a text that explains
 * nothing, which the page shows as written.
 */
import { GLOSSARY_LANGUAGES, LANGUAGES, type Language, type NodeFile } from '../content-model/index.ts'
import { type TermMark, termMarksIn } from '../content-model/term-marks.ts'
import { formatPath } from './checks/check.ts'
import { explainingTextsOf } from './explaining-texts.ts'

/**
 * Where a text with marks stands: an English or Persian text that explains,
 * where marks are allowed; simple German that explains; or any other text.
 */
export type MarkPlace = 'allowed' | 'simple-german' | 'elsewhere'

/** A text of a node that holds term marks, and its place. */
export interface MarkedText {
  /** The field, such as `explanations.en.rule`. */
  where: string
  /** The question or practice item it belongs to, if any. */
  question?: string
  marks: TermMark[]
  place: MarkPlace
}

/** Every text of the node that holds a term mark, in file order. */
export function markedTextsOf(node: NodeFile): MarkedText[] {
  const explaining = new Map(
    LANGUAGES.flatMap((language) => explainingTextsOf(node, language).map(({ where }) => [where, language] as const)),
  )
  const found: MarkedText[] = []
  const visit = (value: unknown, at: PropertyKey[]) => {
    if (typeof value === 'string') {
      const marks = termMarksIn(value)
      if (marks.length === 0) return
      const where = formatPath(at) ?? ''
      const question = questionOf(node, at)
      found.push({ where, ...(question ? { question } : {}), marks, place: placeOf(explaining.get(where)) })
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

/** The place of a text that explains in `language`, or of one that explains nothing (undefined). */
function placeOf(language: Language | undefined): MarkPlace {
  if (language === undefined) return 'elsewhere'
  return (GLOSSARY_LANGUAGES as readonly Language[]).includes(language) ? 'allowed' : 'simple-german'
}

/** The id of the question or of the item of a conversation, or the `task/item` of the practice item, that the place `at` lies in, if any. */
function questionOf(node: NodeFile, at: readonly PropertyKey[]): string | undefined {
  const [section, first, field, second] = at
  if (section === 'questions' && typeof first === 'number') return node.questions?.[first]?.id
  if (section === 'practice' && typeof first === 'number' && field === 'items' && typeof second === 'number') {
    const task = node.practice?.[first]
    const item = task?.items[second]
    return task && item ? `${task.id}/${item.id}` : undefined
  }
  if (section === 'items' && typeof first === 'number') return node.items?.[first]?.id
  return undefined
}
