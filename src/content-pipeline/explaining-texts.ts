/**
 * The texts of a node that explain: a grammar rule and its points (with the
 * label and the text of each line under a point), an exam part's task,
 * scoring and approach steps, the reason of each mistake, and the
 * explanation of each question and practice item. This is the one list of
 * them. They are the texts that may mark a term of the glossary
 * (marked-texts.ts), which the pipeline compiles with `markedText`
 * (index.ts), and the texts that are kept short
 * (checks/paragraphs-are-short.ts).
 */
import type { Language, NodeFile, RulePointFile } from '../content-model/index.ts'

/** One text that explains, and its place: the field, and the question or practice item it belongs to. */
export interface ExplainingText {
  where: string
  text: string
  question?: string
}

/** What `explainingTextsOf` gives, in words, for a message. */
export const EXPLAINING_TEXTS =
  'a rule and its points, the reason of a mistake, the explanation of a question or practice item and the explanations of an exam part'

/** Every text of the node that explains, in one language, in file order. */
export function explainingTextsOf(node: NodeFile, language: Language): ExplainingText[] {
  return [
    ...explanationTextsOf(node, language),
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
  ]
}

/**
 * The node's explanations in one language, each point or step apart: a
 * grammar rule and its points, or an exam part's task, scoring and approach.
 * A point with lines gives its text, then the label and the text of each line.
 */
export function explanationTextsOf(node: NodeFile, language: Language): ExplainingText[] {
  return Object.entries(node.explanations?.[language] ?? {}).flatMap(([name, value]) =>
    typeof value === 'string'
      ? [{ where: `explanations.${language}.${name}`, text: value }]
      : value.flatMap((point: RulePointFile, index) => {
          const where = `explanations.${language}.${name}[${index}]`
          if (typeof point === 'string') return [{ where, text: point }]
          return [{ where: `${where}.text`, text: point.text }, ...lineTextsOf(point, where)]
        }),
  )
}

/**
 * The lines under the points of the node's rule in one language, each as
 * one text: its label, if it has one, then its text. A line is held to one
 * sentence as a whole (checks/paragraphs-are-short.ts).
 */
export function linesOf(node: NodeFile, language: Language): ExplainingText[] {
  return (node.explanations?.[language]?.points ?? []).flatMap((point, index) =>
    typeof point === 'string'
      ? []
      : point.lines.map((line, lineIndex) => ({
          where: `explanations.${language}.points[${index}].lines[${lineIndex}]`,
          text: typeof line === 'string' ? line : [line.label ?? '', line.text].join(' '),
        })),
  )
}

/** The label and the text of each line under a point, apart, as texts that explain. */
function lineTextsOf(point: Exclude<RulePointFile, string>, where: string): ExplainingText[] {
  return point.lines.flatMap((line, index) => {
    const at = `${where}.lines[${index}]`
    if (typeof line === 'string') return [{ where: at, text: line }]
    return [
      ...(line.label === undefined ? [] : [{ where: `${at}.label`, text: line.label }]),
      { where: `${at}.text`, text: line.text },
    ]
  })
}
