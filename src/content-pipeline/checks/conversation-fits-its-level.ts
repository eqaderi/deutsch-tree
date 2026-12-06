import { CONVERSATION_SIZES, type ConversationItemFile, LEVELS_WITH_GERMAN_ITEMS } from '../../content-model/index.ts'
import { type ContentCheck, type ContentProblem, problemIn } from './check.ts'

/**
 * A conversation is written for its level.
 *
 * - A published conversation has the size of its level: so many lines, and
 *   exactly so many items (`CONVERSATION_SIZES`). The first conversations are
 *   very short and they grow with the levels. A level without a size has no
 *   conversations, so one of that level cannot be published. A conversation
 *   that is coming soon may still be growing.
 * - The text of an item, and each option of a choice, is written in three
 *   languages below B1, where the learner is tested on understanding the
 *   talk and not on reading the item, and in German only in B1, as in the
 *   exam. This holds for a draft too.
 *
 * This is what the pool minimum is for other nodes: a conversation is asked
 * whole, never as a draw.
 */
export const conversationFitsItsLevel: ContentCheck = ({ nodes }) =>
  nodes.flatMap((checked) => {
    const { node } = checked
    if (node.kind !== 'conversation') return []
    const problems: ContentProblem[] = []
    const named = `${/^A/.test(node.level) ? 'an' : 'a'} ${node.level} conversation`

    const german = LEVELS_WITH_GERMAN_ITEMS.includes(node.level)
    for (const [index, item] of (node.items ?? []).entries()) {
      for (const { where, text } of textsOf(item)) {
        if ((typeof text === 'string') === german) continue
        problems.push(
          problemIn(checked, {
            question: item.id,
            where: `items[${index}].${where}`,
            message: german
              ? `is written in three languages: an item of ${named} is German only, as in the exam`
              : `is German only: an item of ${named} is written in en, fa and de`,
          }),
        )
      }
    }

    if (node.status !== 'published') return problems
    const size = CONVERSATION_SIZES[node.level]
    if (size === undefined) {
      const levels = Object.keys(CONVERSATION_SIZES)
      problems.push(
        problemIn(checked, {
          where: 'status',
          message: `a conversation of level ${node.level} cannot be published: conversations are written for ${levels.slice(0, -1).join(', ')} and ${levels.at(-1)}`,
        }),
      )
      return problems
    }
    const lines = node.lines?.length ?? 0
    if (lines < size.lines.min || lines > size.lines.max) {
      problems.push(
        problemIn(checked, {
          where: 'lines',
          message: `${named} has ${size.lines.min} to ${size.lines.max} lines, this one has ${lines}`,
        }),
      )
    }
    const items = node.items?.length ?? 0
    if (items !== size.items) {
      problems.push(
        problemIn(checked, {
          where: 'items',
          message: `${named} has ${size.items} items, this one has ${items}`,
        }),
      )
    }
    return problems
  })

/** The texts of an item that a learner reads before answering: its prompt, and the options of a choice. */
function textsOf(item: ConversationItemFile): Array<{ where: string; text: ConversationItemFile['prompt'] }> {
  return [
    { where: 'prompt', text: item.prompt },
    ...(item.type === 'multiple-choice'
      ? item.options.map((text, index) => ({ where: `options[${index}]`, text }))
      : []),
  ]
}
