import { use, useState } from 'react'
import { Link } from 'react-router'
import type { Question } from '../content-model/index.ts'
import { poolOf } from '../content-model/scoring.ts'
import { useLanguage } from '../language/index.tsx'
import {
  answerRound,
  applyPracticeAnswer,
  type PracticeSource,
  practiceOfWeakPoints,
  questionsOfWeakPoint,
  RIGHT_DAYS_TO_LEAVE,
  rightAnswer,
  rightDaysOf,
  roundResult,
  type WeakPoint,
  type WeakPointsPractice,
  weakPointsByNode,
} from '../learning-engine/index.ts'
import { loadIndex, loadNodes } from './content.ts'
import { RichText } from './German.tsx'
import { BackToTree } from './NotFound.tsx'
import { PageTitle } from './PageTitle.tsx'
import { updateProgress, useProgress } from './progress.ts'
import { AnswerText, QuestionPrompt } from './QuestionView.tsx'
import { RoundRun } from './RoundRun.tsx'
import { RoundResultView } from './TestResult.tsx'
import { today } from './today.ts'
import { lastTreeAddress } from './treeAddress.ts'

/** Practice of the weak points as the page holds it. */
interface PracticeTaken {
  practice: WeakPointsPractice
  /** The learner has read the feedback to the last answer and asked for the result. */
  showResult: boolean
}

/**
 * The weak points, at `#/weak-points`: what the learner missed and has not
 * yet answered right on enough later days, listed by topic, and practice of
 * them. Which things are weak points, what practice asks and what an answer
 * does to a weak point are the learning engine's rules; this page lays them
 * out and passes in the day.
 */
export function WeakPointsPage() {
  const { strings } = useLanguage()
  /** The practice the learner is in, or null while the page lists the weak points. */
  const [run, setRun] = useState<PracticeTaken | null>(null)

  return (
    <main className="wrap">
      <PageTitle title={strings.weakPointsTitle} />
      <BackToTree />
      <header className="page-head">
        <h1>{strings.weakPointsTitle}</h1>
        {run === null && <p className="page-note">{strings.weakPointsIntro(RIGHT_DAYS_TO_LEAVE)}</p>}
      </header>

      {run === null ? (
        <WeakPointsList onPractise={(practice) => setRun({ practice, showResult: false })} />
      ) : run.showResult ? (
        <RoundResultView
          nodeId={run.practice.asked.map((point) => point.nodeId)}
          result={roundResult(run.practice.round)}
          heading={strings.practiceFinished}
          message={strings.practiceCounts(RIGHT_DAYS_TO_LEAVE)}
        >
          <button type="button" className="btn btn-main" onClick={() => setRun(null)}>
            {strings.backToWeakPoints}
          </button>
          <Link to={lastTreeAddress()} className="btn btn-quiet">
            {strings.allTopics}
          </Link>
        </RoundResultView>
      ) : (
        <RoundRun
          nodeId={run.practice.asked.map((point) => point.nodeId)}
          round={run.practice.round}
          focusOnStart
          onAnswer={(answer) => {
            const practice = { ...run.practice, round: answerRound(run.practice.round, answer) }
            setRun({ ...run, practice })
            // Each answer is saved as it is given: a practice that is left keeps what was answered.
            updateProgress((before) => applyPracticeAnswer(before, practice, today()))
          }}
          onFinish={() => setRun({ ...run, showResult: true })}
        />
      )}
    </main>
  )
}

/**
 * The weak points by topic, each topic's name a link to its page, and the
 * button that starts practice of them. The files of the topics with weak
 * points are loaded here, for the text of each question and word; no other
 * page loads more for it.
 */
function WeakPointsList({ onPractise }: { onPractise: (practice: WeakPointsPractice) => void }) {
  const { language, strings } = useLanguage()
  const { nodes } = use(loadIndex())
  const progress = useProgress()
  const groups = weakPointsByNode(nodes, progress)
  const contents = use(loadNodes(groups.map((group) => group.node.id)))

  /** What practice needs of each topic: its pool, and whether its words are only to be recognised. */
  const sources: Record<string, PracticeSource> = Object.fromEntries(
    groups.map(({ node }, index) => [
      node.id,
      { pool: poolOf(contents[index]), recogniseOnly: contents[index]?.recogniseOnly ?? false },
    ]),
  )
  const listed = groups.flatMap(({ node, points }) => {
    // A weak point whose question the topic does not have any more cannot be shown or asked. It stays saved.
    const shown = points.flatMap((point) => {
      const questions = questionsOfWeakPoint(point, sources[node.id]?.pool ?? [])
      return questions.length > 0 ? [{ point, questions }] : []
    })
    return shown.length > 0 ? [{ node, shown }] : []
  })

  if (listed.length === 0) {
    return (
      <section className="panel message">
        <p>{strings.noWeakPoints}</p>
      </section>
    )
  }
  return (
    <>
      {listed.map(({ node, shown }) => (
        <section key={node.id} className="panel weak-points" aria-labelledby={`weak-points-${node.id}`}>
          <h2 id={`weak-points-${node.id}`} className="panel-heading">
            <Link to={`/node/${node.id}`} className="weak-points-topic">
              <RichText parts={node.title[language]} />
            </Link>
          </h2>
          <ul>
            {shown.map(({ point, questions }) => (
              <li key={`${point.kind} ${point.key}`}>
                <WeakPointText point={point} questions={questions} />
                {rightDaysOf(point) > 0 && <span className="tag">{strings.rightOnDays(rightDaysOf(point))}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="action-bar">
        <button
          type="button"
          className="btn btn-main"
          onClick={() =>
            onPractise(
              practiceOfWeakPoints(
                listed.flatMap(({ shown }) => shown.map(({ point }) => point)),
                sources,
                Math.random,
              ),
            )
          }
        >
          {strings.practiseWeakPoints}
        </button>
      </div>
    </>
  )
}

/**
 * What a weak point is, as the list names it: a missed question by what it
 * asks, a word as it is learned with its meaning.
 */
function WeakPointText({ point, questions }: { point: WeakPoint; questions: Question[] }) {
  // The question from German shows the word itself; its right answer is the word's meaning.
  const fromGerman =
    point.kind === 'word' ? questions.find((question) => question.type === 'meaning-of-word') : undefined
  const [question] = questions
  if (fromGerman) {
    return (
      <>
        <QuestionPrompt question={fromGerman} className="weak-point-text" />
        <span className="secondary">
          <AnswerText question={fromGerman} answer={rightAnswer(fromGerman)} />
        </span>
      </>
    )
  }
  return question ? <QuestionPrompt question={question} className="weak-point-text" /> : null
}
