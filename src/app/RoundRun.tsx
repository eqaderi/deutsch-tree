import { useEffect, useRef, useState } from 'react'
import type { Question } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import {
  type Answer,
  isAnswered,
  type Round,
  type RoundAnswer,
  rightAnswer,
  roundEnded,
  roundQuestion,
} from '../learning-engine/index.ts'
import { RichText } from './German.tsx'
import { AnswerText, QuestionView } from './QuestionView.tsx'
import { ReportProblem } from './ReportProblem.tsx'

interface RoundRunProps {
  /**
   * The node the questions belong to, for the "report a problem" link. A
   * checkpoint asks several nodes and gives one node per question instead,
   * in the order of the round's questions.
   */
  nodeId: string | readonly string[]
  /** The round as it stands. The learning engine made it, and `onAnswer` asks for its next state. */
  round: Round
  /** Moves the keyboard and a screen reader to the first question (after "New round"). */
  focusOnStart?: boolean
  /** Called with the answer to the question the round asks now. The owner gives back the round after it. */
  onAnswer: (answer: Answer | undefined) => void
  /** Called once, when the learner has read the feedback to the last answer and asks for the result. */
  onFinish: () => void
}

/**
 * A round while it runs, one question per screen: a segmented progress bar,
 * the question in a panel, and one main button. The button checks the answer;
 * the feedback then stands under the question until the learner goes on.
 *
 * It holds no rule. The round says which question is asked and how an answer
 * was checked; this component only keeps the answer being given and whether
 * the feedback to the last answer is still on screen.
 *
 * Mount it with a new `key` for a new round.
 */
export function RoundRun({ nodeId, round, focusOnStart = false, onAnswer, onFinish }: RoundRunProps) {
  const { strings } = useLanguage()
  /** The answer being given to the question on screen. */
  const [draft, setDraft] = useState<Answer | undefined>(undefined)
  /** How many answers of the round the learner has gone on from. One more than that has its feedback on screen. */
  const [passed, setPassed] = useState(round.answered.length)

  const checked = round.answered.length > passed ? round.answered.at(-1) : undefined
  const asked = checked
    ? { place: checked.place, question: round.questions[checked.place] }
    : (roundQuestion(round) ?? { place: -1, question: undefined })
  const { place, question } = asked
  const ended = roundEnded(round)

  // A new question takes the place of the old one: take the keyboard and a screen reader to it.
  const heading = useRef<HTMLHeadingElement>(null)
  const focusedAt = useRef(focusOnStart ? -1 : passed)
  useEffect(() => {
    if (focusedAt.current === passed) return
    focusedAt.current = passed
    heading.current?.focus()
  }, [passed])

  // The feedback appears under the question: bring it into view, and put the keyboard on the button
  // that goes on. The fields of the question are switched off by then, so the focus cannot stay there.
  const feedback = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const isChecked = checked !== undefined
  useEffect(() => {
    if (!isChecked) return
    button.current?.focus({ preventScroll: true })
    feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [isChecked])

  if (!question) return null
  // An answer built in steps (an order of words, pairs) is in `draft` before it is whole.
  const answered = isAnswered(question, draft)
  // How often the question on screen was answered before this time.
  const timesBefore = round.answered.filter((given) => given.place === place).length - (checked ? 1 : 0)
  const nodeOfQuestion = typeof nodeId === 'string' ? nodeId : (nodeId[place] ?? '')

  return (
    <>
      <div className="test-progress">
        <div className="segments" aria-hidden="true">
          {round.questions.map((_, index) => (
            <span
              key={index}
              className={index === place ? 'segment-current' : round.queue.includes(index) ? '' : 'segment-done'}
            />
          ))}
        </div>
        <h2 ref={heading} tabIndex={-1}>
          {strings.questionOf(place + 1, round.questions.length)}
          {timesBefore > 0 && (
            <>
              {' '}
              <span className="asked-again">{strings.askedAgain}</span>
            </>
          )}
        </h2>
      </div>

      {/* A form, so that Enter in a typed answer checks it as the button does. */}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!checked) {
            if (answered) onAnswer(draft)
          } else if (ended) {
            onFinish()
          } else {
            setDraft(undefined)
            setPassed(round.answered.length)
          }
        }}
        // A key held down must not go on from the feedback before it was read.
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.repeat) event.preventDefault()
        }}
      >
        <section className="panel question">
          {/* Once checked, the answer stands as it was given and cannot be changed. */}
          <fieldset className="question-lock" disabled={isChecked}>
            <QuestionView
              key={passed}
              question={question}
              answer={checked ? checked.answer : draft}
              onAnswer={setDraft}
            />
          </fieldset>
          {!checked && <ReportProblem nodeId={nodeOfQuestion} question={question} />}
        </section>

        <div ref={feedback} className={checked ? 'panel feedback' : undefined}>
          {/* Always on the page, so that a screen reader announces the feedback when it arrives. */}
          <div role="status">{checked && <Feedback question={question} given={checked} />}</div>
          {/* The link is not part of what is announced. */}
          {checked && <ReportProblem nodeId={nodeOfQuestion} question={question} />}
        </div>

        <div className="action-bar">
          <button ref={button} type="submit" className="btn btn-main" disabled={!checked && !answered}>
            {!checked ? strings.check : ended ? strings.seeResult : strings.next}
          </button>
        </div>
      </form>
    </>
  )
}

/**
 * What the learner reads right after an answer: whether it was right, the
 * right answer, and the reason. A wrong answer is quoted beside the right
 * one; a typed answer accepted with a note is shown with its exact spelling
 * and the note, as a result shows it.
 */
function Feedback({ question, given }: { question: Question; given: RoundAnswer }) {
  const { language, strings } = useLanguage()
  const noted = given.correct && given.notes.length > 0
  return (
    <>
      <p className="feedback-verdict">
        <span className={given.correct ? 'verdict verdict-right' : 'verdict verdict-wrong'}>
          {given.correct ? strings.answerIsRight : strings.answerIsWrong}
        </span>
      </p>
      <dl>
        {(noted || !given.correct) && (
          <div className={noted ? 'answer-noted' : 'answer-given'}>
            <dt>{strings.yourAnswer}</dt>
            <dd>
              <AnswerText question={question} answer={given.answer} />
            </dd>
          </div>
        )}
        <div className="answer-right">
          <dt>{noted ? strings.exactSpelling : strings.rightAnswer}</dt>
          <dd>
            {/* A right answer is shown as the accepted answer it is, where a question accepts several. */}
            <AnswerText question={question} answer={(given.correct && given.accepted) || rightAnswer(question)} />
          </dd>
        </div>
      </dl>
      {given.notes.map((note) => (
        <p key={note} className="feedback-note">
          {strings.answerNotes[note]}
        </p>
      ))}
      <p className="feedback-reason">
        <RichText parts={question.explanation[language]} prose />
      </p>
    </>
  )
}
