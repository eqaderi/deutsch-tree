/**
 * Builds the practice file of each published node with a pool, and of each
 * published conversation: its made questions, the questions that are made
 * from what the node already has. A
 * grammar node gives its examples, a phrases node the examples of its
 * phrases, and a vocabulary node its words; the learning engine makes the
 * questions from them, so that the rule for the meanings offered together
 * is the one of the vocabulary pool.
 *
 * An example gives a sentence to hear and choose the meaning of
 * (`hearAndChooseQuestions`), which a round asks; and, for the checks of the
 * node, a sentence to hear and type (`hearAndTypeQuestions`, a short example
 * only) and a sentence to say in German (`sayItInGermanQuestions`). A
 * recognise-only node gets neither of the last two: it is asked by ear and
 * by meaning only, never to produce. A vocabulary node has no node check, so
 * the examples of its words give nothing: a word gives its question by ear
 * (`hearAWordQuestions`).
 *
 * A conversation, which has no pool, gives its lines (spec #248): each line
 * a sentence to hear and choose the meaning of, among the meanings of lines
 * of the same conversation, a sentence to say in German, and, when it has
 * eight words at most, a sentence to hear and type
 * (`conversationQuestions`). They are for the node check of the
 * conversation in review; nothing else asks them.
 *
 * Nothing is recorded for a made question: it plays the recording of its
 * example, word or line. It stands in no pool, so the blind review of a
 * node does not cover it, and no review record changes when an example
 * does. (A changed line of a conversation needs a new review of its items,
 * which the talk decides; a changed translation needs none.)
 *
 * A node that is coming soon has no file, and neither has an exam part,
 * which is practised by whole tasks. A node whose examples give no question
 * has a file without questions, so the app can ask for the file of any node
 * it can test by a round, and of any published conversation.
 */
import type {
  CompiledNode,
  ConversationContent,
  HeardExample,
  MadeQuestion,
  NodeContent,
  NodePractice,
} from '../content-model/index.ts'
import { hasPool, isConversation, isPhrases, isVocabulary } from '../content-model/scoring.ts'
import {
  conversationQuestions,
  hearAndChooseQuestions,
  hearAndTypeQuestions,
  hearAWordQuestions,
  sayItInGermanQuestions,
} from '../learning-engine/index.ts'

/** `nodes` in curriculum order; the practice files come in the same order. */
export function practiceData(nodes: readonly CompiledNode[]): NodePractice[] {
  return nodes.flatMap((node): NodePractice[] => {
    if (!node.content) return []
    if (isConversation(node.content)) return [{ node: node.id, questions: conversationQuestions(node.content.lines) }]
    return hasPool(node.content) ? [{ node: node.id, questions: madeQuestions(node.content, node.recogniseOnly) }] : []
  })
}

/**
 * Whether one of the lines of a conversation can be heard and typed, for its
 * summary in the index (`NodeSummary.lineToType`): whether its practice
 * file, made by the same function, has such a question.
 */
export function hasLineToType(content: ConversationContent): boolean {
  return conversationQuestions(content.lines).some((question) => question.type === 'hear-and-type')
}

function madeQuestions(content: Extract<NodeContent, { questions: unknown }>, recogniseOnly: boolean): MadeQuestion[] {
  if (isVocabulary(content)) return hearAWordQuestions(content.words)
  const examples: HeardExample[] = isPhrases(content)
    ? content.phrases.map((phrase) => phrase.example)
    : content.examples
  return [
    ...hearAndChooseQuestions(examples),
    ...(recogniseOnly ? [] : [...hearAndTypeQuestions(examples), ...sayItInGermanQuestions(examples)]),
  ]
}
