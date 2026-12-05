import type { NodeFile } from '../../content-model/index.ts'
import { passMark } from '../../learning-engine/index.ts'
import { type ContentCheck, problemIn } from './check.ts'

/** The question types in which the learner writes the German, and does not pick it from what is shown. */
const TYPED: ReadonlySet<NonNullable<NodeFile['questions']>[number]['type']> = new Set([
  'typed-answer',
  'typed-gap-fill',
])

/**
 * The test of a published phrases node proves recall, not only recognition.
 *
 * A round ends only when every question it drew has been answered right. A
 * learner who knows a phrase when they see it, and cannot say it, gets every
 * question right that is answered without typing, and no typed one. So every
 * round must hold typed questions, and more than one: the pool holds fewer
 * questions answered without typing than 90% of a round (`passMark`, the
 * number this rule has had since a test was passed at that mark).
 */
export const phrasesTestNeedsATypedAnswer: ContentCheck = ({ nodes }) =>
  nodes.flatMap((checked) => {
    const { kind, status, questions = [], attemptSize } = checked.node
    if (kind !== 'phrases' || status !== 'published') return []

    const notTyped = questions.filter((question) => !TYPED.has(question.type)).length
    const needed = passMark(attemptSize)
    if (notTyped < needed) return []
    return [
      problemIn(checked, {
        where: 'questions',
        message: `a round of the test could ask too few phrases to write: ${notTyped} questions are answered without typing, and a round draws ${attemptSize}. Keep them under ${needed}, or make more of the questions typed ones`,
      }),
    ]
  })
