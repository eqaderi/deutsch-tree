import { Fragment, useEffect, useRef, useState } from 'react'
import type { Question, SelfMark } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import {
  type Answer,
  type ComparedWord,
  germanToPlay,
  isAnswered,
  isAnsweredByTheSentence,
  isHeardQuestion,
  isMadeFromExample,
  isMarkedByLearner,
  type NearMiss,
  questionAnswered,
  type Round,
  type RoundAnswer,
  rightAnswer,
  roundEnded,
  roundQuestion,
} from '../learning-engine/index.ts'
import { German, RichText } from './German.tsx'
import { PlayButton } from './PlayButton.tsx'
import { AnswerText, isSelfMark, QuestionView } from './QuestionView.tsx'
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
 * After a near miss the round asks the same question once more: the question
 * stays open with what was typed, and a hint stands where the feedback will.
 * A question that the learner marks themselves ("say it in German") has
 * nothing to check: its marks are its buttons, and the main button comes
 * with the feedback.
 *
 * It holds no rule. The round says which question is asked, whether it was
 * asked before, whether it is a second try, and how an answer was checked;
 * this component only keeps the
 * answer being given and whether the feedback to the last answer is still on
 * screen.
 *
 * Mount it with a new `key` for a new round.
 */
export function RoundRun({ nodeId, round, focusOnStart = false, onAnswer, onFinish }: RoundRunProps) {
  const { strings } = useLanguage()
  /** The answer being given to the question on screen. */
  const [draft, setDraft] = useState<Answer | undefined>(undefined)
  /** How many answers of the round the learner has gone on from. One more than that has its feedback on screen. */
  const [seen, setSeen] = useState(round.answered.length)

  const now = roundQuestion(round)
  /** The fault of the answer just given, when the round asks for a second try: the question stays open. */
  const hint = now?.secondTry
  const last = round.answered.at(-1)
  const checked = !hint && round.answered.length > seen ? last : undefined
  // The question on screen: the one whose answer was just checked, while its feedback is read, or the one asked now.
  const onScreen = checked ? questionAnswered(round) : now
  const ended = roundEnded(round)

  // A new question takes the place of the old one: take the keyboard and a screen reader to it.
  const heading = useRef<HTMLHeadingElement>(null)
  const focusedAt = useRef(focusOnStart ? -1 : seen)
  useEffect(() => {
    if (focusedAt.current === seen) return
    focusedAt.current = seen
    heading.current?.focus()
  }, [seen])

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

  // The hint for a second try appears in the same place: bring it into view, and put the keyboard
  // back into the field, where the learner corrects what they typed. Not for a hint that was
  // already there when the round was opened again.
  const lock = useRef<HTMLFieldSetElement>(null)
  const hintAt = hint ? round.answered.length : 0
  const hintShownAt = useRef(hintAt)
  useEffect(() => {
    if (hintAt === hintShownAt.current) return
    hintShownAt.current = hintAt
    if (hintAt === 0) return
    lock.current?.querySelector('input')?.focus({ preventScroll: true })
    feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [hintAt])

  if (!onScreen) return null
  const { place, question } = onScreen
  // An answer built in steps (an order of words, pairs) is in `draft` before it is whole. At a
  // second try, the answer that was the near miss is not an answer yet: it has to be changed
  // first, so that a second press of Enter does not spend the try.
  const answered = isAnswered(question, draft) && !(hint && draft === last?.answer)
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
          {onScreen.again && (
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
            setSeen(round.answered.length)
          }
        }}
        // A key held down must not go on from the feedback before it was read.
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.repeat) event.preventDefault()
        }}
      >
        <section className="panel question">
          {/* Once checked, the answer stands as it was given and cannot be changed. */}
          <fieldset ref={lock} className="question-lock" disabled={isChecked}>
            <QuestionView
              key={seen}
              question={question}
              answer={checked ? checked.answer : draft}
              onAnswer={setDraft}
              onGive={onAnswer}
            />
          </fieldset>
          {!checked && <ReportProblem nodeId={nodeOfQuestion} question={question} />}
        </section>

        <div
          ref={feedback}
          className={checked ? 'panel feedback' : hint ? 'panel feedback feedback-second-try' : undefined}
        >
          {/* Always on the page, so that a screen reader announces the feedback, or the hint, when it arrives. */}
          <div role="status">
            {checked ? (
              <Feedback question={question} given={checked} />
            ) : (
              hint && <SecondTryHint question={question} fault={hint} />
            )}
          </div>
          {/* The link is not part of what is announced. */}
          {checked && <ReportProblem nodeId={nodeOfQuestion} question={question} />}
        </div>

        {/* The learner's own mark is given with a button of the question: there is nothing to check. */}
        {(checked || !isMarkedByLearner(question)) && (
          <div className="action-bar">
            <button ref={button} type="submit" className="btn btn-main" disabled={!checked && !answered}>
              {!checked ? strings.check : ended ? strings.seeResult : strings.next}
            </button>
          </div>
        )}
      </form>
    </>
  )
}

/**
 * What the learner reads right after an answer: whether it was right, the
 * right answer, and the reason. A wrong answer is quoted beside the right
 * one; a typed answer accepted with a note is shown with its exact spelling
 * and the note, as a result shows it. After a listening question it shows
 * what was heard, with its play button: the learner reads the German for the
 * first time here, and can hear it again. After a written question about a
 * word the word stands there with its play button too, so that the right
 * answer is heard as well as read. The engine says what there is to play
 * (`germanToPlay`).
 *
 * A sentence that was typed by ear and is wrong stands there with the words
 * marked that differ from what was typed. After "say it in German" the
 * verdict is the learner's own mark, and the German sentence stands under
 * it with its play button.
 */
function Feedback({ question, given }: { question: Question; given: RoundAnswer }) {
  const { language, strings } = useLanguage()
  const noted = given.correct && given.notes.length > 0
  const mark = isMarkedByLearner(question) && isSelfMark(given.answer) ? given.answer : undefined
  const toPlay = germanToPlay(question)
  // The sentence is the right answer, and it stands above with its play button.
  const answerIsTheSentence = isAnsweredByTheSentence(question)
  // The reason of a question made from an example is the example and its meaning, and they stand on the page already.
  const reasonIsTheSentence = isMadeFromExample(question)
  return (
    <>
      <p className="feedback-verdict">
        {mark ? (
          <span className={`verdict ${VERDICT_OF_MARK[mark]}`}>{strings.selfMarks[mark]}</span>
        ) : (
          <span className={given.correct ? 'verdict verdict-right' : 'verdict verdict-wrong'}>
            {!given.correct
              ? strings.answerIsWrong
              : given.secondTry
                ? strings.rightAtSecondTry
                : strings.answerIsRight}
          </span>
        )}
      </p>
      {toPlay && (
        <p className="feedback-heard">
          <PlayButton audio={toPlay.audio} />
          {isHeardQuestion(question) && <span className="visually-hidden">{strings.youHeard}</span>}
          {isMarkedByLearner(question) && <span className="visually-hidden">{strings.inGerman}</span>}
          {given.words ? <ComparedSentence words={given.words} /> : <German>{toPlay.german}</German>}
        </p>
      )}
      {!mark && (
        <dl>
          {(noted || !given.correct) && (
            <div className={noted ? 'answer-noted' : 'answer-given'}>
              <dt>{strings.yourAnswer}</dt>
              <dd>
                <AnswerText question={question} answer={given.answer} />
              </dd>
            </div>
          )}
          {!answerIsTheSentence && (
            <div className="answer-right">
              <dt>{noted ? strings.exactSpelling : strings.rightAnswer}</dt>
              <dd>
                {/* A right answer is shown as the accepted answer it is, where a question accepts several. */}
                <AnswerText question={question} answer={(given.correct && given.accepted) || rightAnswer(question)} />
              </dd>
            </div>
          )}
        </dl>
      )}
      {given.notes.map((note) => (
        <p key={note} className="feedback-note">
          {strings.answerNotes[note]}
        </p>
      ))}
      {!reasonIsTheSentence && (
        <p className="feedback-reason">
          <RichText parts={question.explanation[language]} prose />
        </p>
      )}
    </>
  )
}

/** How the verdict of each mark looks: only "I had it" counts as right, and "almost" is neither green nor red. */
export const VERDICT_OF_MARK: Record<SelfMark, string> = {
  'had-it': 'verdict-right',
  almost: 'verdict-almost',
  'not-yet': 'verdict-wrong',
}

/**
 * A heard sentence that was typed wrong, with the words marked that differ
 * from what was typed. The mark is a look and not only a colour, and the
 * marked words are also named in words for a screen reader.
 */
function ComparedSentence({ words }: { words: ComparedWord[] }) {
  const { strings } = useLanguage()
  const differing = words.filter((word) => word.differs)
  return (
    <>
      <German>
        {words.map((word, place) => (
          <Fragment key={place}>
            {place > 0 && ' '}
            {word.differs ? <mark className="word-differs">{word.text}</mark> : word.text}
          </Fragment>
        ))}
      </German>
      {differing.length > 0 && (
        <span className="visually-hidden">
          {strings.wordsThatDiffer} <German>{differing.map((word) => word.text).join(', ')}</German>
        </span>
      )}
    </>
  )
}

/**
 * What the learner reads after a near miss, while the question waits for its
 * second try: that the answer was nearly right, and which fault to look for.
 * It does not show the right answer. For a sibling word it names what was
 * typed and its kind, and the kind of word that is asked for.
 */
function SecondTryHint({ question, fault }: { question: Question; fault: NearMiss }) {
  const { strings } = useLanguage()
  const hints = strings.secondTryHints
  const kinds = strings.wordKinds
  const askedKind = question.type === 'word-for-meaning' ? question.class : undefined
  return (
    <>
      <p className="feedback-verdict">
        <span className="verdict verdict-almost">{strings.almostRight}</span>
      </p>
      <p className="feedback-hint">
        {fault.kind !== 'sibling' ? (
          hints[fault.kind]
        ) : (
          <RichText
            parts={
              askedKind === undefined || askedKind === fault.class
                ? hints.siblingOfSameKind(fault.word)
                : hints.sibling(fault.word, kinds[fault.class], kinds[askedKind])
            }
          />
        )}
      </p>
      <p className="feedback-note">{strings.tryOnceMore}</p>
    </>
  )
}
