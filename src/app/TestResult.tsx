import { type ReactNode, useEffect, useId, useRef } from 'react'
import { Link } from 'react-router'
import type { Question } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import {
  type Answer,
  type AnswerNote,
  isRightAtSecondTry,
  type RoundResult,
  rightAnswer,
} from '../learning-engine/index.ts'
import { ChapterFinished } from './ChapterFinished.tsx'
import { RichText } from './German.tsx'
import { AnswerText, QuestionPrompt } from './QuestionView.tsx'
import { ReportProblem } from './ReportProblem.tsx'
import { lastTreeAddress } from './treeAddress.ts'

interface RoundResultPanelProps {
  nodeId: string
  /** The result of the round that has ended. */
  result: RoundResult
  /** The node was done before this round. */
  wasDone: boolean
  onNewRound: () => void
  /** Where "All topics" leads: the tree at the node's level. Left out, the tree as the learner last saw it. */
  treeAddress?: string
}

/**
 * The result of a node's round: its first-try score, what was missed, and
 * two buttons. A round only ends with every question answered right, so the
 * topic is done whatever the score. When the round made the last topic of
 * its chapter done, the result also says what the learner can do now.
 */
export function RoundResultPanel({ nodeId, result, wasDone, onNewRound, treeAddress }: RoundResultPanelProps) {
  const { strings } = useLanguage()
  return (
    <RoundResultView
      nodeId={nodeId}
      result={result}
      heading={strings.roundFinished}
      message={wasDone ? strings.topicStaysDone : strings.topicNowDone}
      note={<ChapterFinished nodeId={nodeId} wasDone={wasDone} />}
    >
      <Link to={treeAddress ?? lastTreeAddress()} className="btn btn-main">
        {strings.allTopics}
      </Link>
      <button type="button" className="btn btn-quiet" onClick={onNewRound}>
        {strings.newRound}
      </button>
    </RoundResultView>
  )
}

interface RoundResultViewProps {
  /** The node of the questions, for their "report a problem" links; or one node per question, in the round's order. */
  nodeId: string | readonly string[]
  /** The result of a round that has ended: every question of it was answered. */
  result: RoundResult
  heading: string
  /** One sentence on what the round did. */
  message: string
  /** What stands between the lists and the buttons: what the learner can go on with. */
  note?: ReactNode
  /** The buttons under the result. */
  children: ReactNode
}

/**
 * The result of a round that asks a miss again (a node's round, practice of
 * the weak points, a session of today's practice): one panel with the first-try score as a big number, a
 * message, the questions missed at the first try with their one-line
 * reasons, the words that were nearly right and right at the second try,
 * and the buttons it is given.
 */
export function RoundResultView({ nodeId, result, heading, message, note, children }: RoundResultViewProps) {
  const { strings } = useLanguage()
  const answered = result.questions.map((item, index) => ({
    ...item,
    nodeId: typeof nodeId === 'string' ? nodeId : (nodeId[index] ?? ''),
    place: index + 1,
  }))
  const atSecondTry = answered.filter(isRightAtSecondTry)
  const missed = answered.filter((item) => !item.correct && !isRightAtSecondTry(item))
  const noted = answered.filter(isNoted)

  // The result takes the place of the last question: take the keyboard and a screen reader to it.
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])

  return (
    <section className="panel result" aria-labelledby="result-heading">
      <h2 id="result-heading" ref={title} tabIndex={-1} className="cap">
        {heading}
      </h2>
      <p className="score">
        <span className="big-number">{strings.number(result.rightAtFirstTry)}</span>{' '}
        <span className="secondary">{strings.ofTotalRightAtFirstTry(result.total)}</span>
      </p>
      <div className="message">
        <p>{message}</p>
      </div>

      <AnswerList answers={missed} heading={strings.missedAtFirstTry} />

      <AnswerList answers={atSecondTry} heading={strings.rightAtSecondTry} />

      <NotedAnswers noted={noted} />

      {note}
      <div className="result-actions">{children}</div>
    </section>
  )
}

/** One answer that a result lists: a wrong one, or the near miss of a word that was right at the second try. */
export interface ListedAnswer {
  /** The place of the question in the test, from 1. */
  place: number
  /** The node the question belongs to. */
  nodeId: string
  question: Question
  answer: Answer | undefined
}

/**
 * A list of answers in a result, under its heading: the wrong answers of a
 * checkpoint, the questions that a round missed at the first try, or the
 * words that were right at the second try. Each question stands there with
 * what was answered first, the right answer and its one-line reason. Shows
 * nothing when there is none.
 */
export function AnswerList({ answers, heading }: { answers: ListedAnswer[]; heading: string }) {
  const { language, strings } = useLanguage()
  const headingId = useId()
  if (answers.length === 0) return null
  return (
    <>
      <h3 id={headingId} className="cap">
        {heading}
      </h3>
      <ol className="wrong-answers" aria-labelledby={headingId}>
        {answers.map(({ nodeId, question, answer, place }) => (
          <li key={place} className="wrong-answer">
            <span className="wrong-answer-place">{strings.questionNumber(place)}</span>
            <QuestionPrompt question={question} className="wrong-answer-prompt" />
            <dl>
              <div className="answer-given">
                <dt>{strings.yourAnswer}</dt>
                <dd>
                  <AnswerText question={question} answer={answer} />
                </dd>
              </div>
              <div className="answer-right">
                <dt>{strings.rightAnswer}</dt>
                <dd>
                  <AnswerText question={question} answer={rightAnswer(question)} />
                </dd>
              </div>
            </dl>
            <p className="wrong-answer-reason">
              <RichText parts={question.explanation[language]} prose />
            </p>
            <ReportProblem nodeId={nodeId} question={question} />
          </li>
        ))}
      </ol>
    </>
  )
}

/** One answer of a finished test or checkpoint that was right, but not written exactly. */
export interface NotedAnswer {
  /** The place of the question in the test, from 1. */
  place: number
  question: Question
  answer: Answer | undefined
  notes: AnswerNote[]
  /** The accepted answer it stands for, written exactly. */
  accepted?: string | undefined
}

/** Whether a checked answer was right but not written exactly: an accepted answer with a note. */
export function isNoted(item: { correct: boolean; notes: AnswerNote[] }): boolean {
  return item.correct && item.notes.length > 0
}

/**
 * The answers of a test or a checkpoint that were accepted with a note,
 * under their heading: what was typed, the exact spelling, and which slip it
 * was. Shows nothing when there is none.
 */
export function NotedAnswers({ noted }: { noted: NotedAnswer[] }) {
  const { strings } = useLanguage()
  if (noted.length === 0) return null
  return (
    <>
      <h3 id="noted-heading" className="cap">
        {strings.acceptedWithNote}
      </h3>
      <ol className="noted-answers" aria-labelledby="noted-heading">
        {noted.map(({ question, answer, notes, accepted, place }) => (
          <li key={place} className="noted-answer">
            <span className="noted-answer-place">{strings.questionNumber(place)}</span>
            <QuestionPrompt question={question} className="noted-answer-prompt" />
            <dl>
              <div className="answer-noted">
                <dt>{strings.yourAnswer}</dt>
                <dd>
                  <AnswerText question={question} answer={answer} />
                </dd>
              </div>
              <div className="answer-right">
                <dt>{strings.exactSpelling}</dt>
                <dd>
                  <AnswerText question={question} answer={accepted} />
                </dd>
              </div>
            </dl>
            {notes.map((note) => (
              <p key={note} className="noted-answer-note">
                {strings.answerNotes[note]}
              </p>
            ))}
          </li>
        ))}
      </ol>
    </>
  )
}
