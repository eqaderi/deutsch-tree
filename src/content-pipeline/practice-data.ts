/**
 * Builds the practice file of each published node with a pool: its made
 * questions, the listening questions that are made from what the node
 * already has. A grammar node gives its examples, a phrases node the
 * examples of its phrases, and a vocabulary node its words; the learning
 * engine makes the questions from them (`hearAndChooseQuestions`,
 * `hearAWordQuestions`), so that the rule for the meanings offered together
 * is the one of the vocabulary pool.
 *
 * Nothing is recorded for a made question: it plays the recording of its
 * example or word. It stands in no pool, so the blind review of a node does
 * not cover it, and no review record changes when an example does.
 *
 * A node that is coming soon has no file, and neither has an exam part,
 * which is practised by whole tasks. A node whose examples are too few to
 * choose among has a file without questions, so the app can ask for the file
 * of any node it can test by a round.
 */
import type { CompiledNode, MadeQuestion, NodeContent, NodePractice } from '../content-model/index.ts'
import { hasPool, isPhrases, isVocabulary } from '../content-model/scoring.ts'
import { hearAndChooseQuestions, hearAWordQuestions } from '../learning-engine/index.ts'

/** `nodes` in curriculum order; the practice files come in the same order. */
export function practiceData(nodes: readonly CompiledNode[]): NodePractice[] {
  return nodes.flatMap((node) =>
    node.content && hasPool(node.content) ? [{ node: node.id, questions: madeQuestions(node.content) }] : [],
  )
}

function madeQuestions(content: Extract<NodeContent, { questions: unknown }>): MadeQuestion[] {
  if (isVocabulary(content)) return hearAWordQuestions(content.words)
  if (isPhrases(content)) return hearAndChooseQuestions(content.phrases.map((phrase) => phrase.example))
  return hearAndChooseQuestions(content.examples)
}
