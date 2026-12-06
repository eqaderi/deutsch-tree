import { use, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { NodeSummary } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import {
  answerRound,
  type Checkpoint,
  type CheckpointResult,
  type CheckpointSource,
  checkpointRound,
  countedAnswers,
  drawCheckpoint,
  isRightAtSecondTry,
  type Round,
  roundResult,
  scoreCheckpoint,
} from '../learning-engine/index.ts'
import { loadCheckpoint, loadIndex } from './content.ts'
import { RichText } from './German.tsx'
import { BackToTree, NotFound } from './NotFound.tsx'
import { PageTitle } from './PageTitle.tsx'
import { RoundRun } from './RoundRun.tsx'
import { AnswerList, isNoted, NotedAnswers } from './TestResult.tsx'
import { treeAddress } from './treeAddress.ts'

/** The address of a level's checkpoint in the app. */
const checkpointPath = (level: string) => `/checkpoint/${level}`

/**
 * Whether a node gives questions to the checkpoint of its level. An exam part
 * gives none: what it asks is a whole task, and an item of a task cannot be
 * asked without the text it is about. The content pipeline writes the pools of
 * exactly these nodes into the level's checkpoint file (`checkpoint-data.ts`).
 */
export function givesToCheckpoint(node: NodeSummary): boolean {
  return node.hasTest && node.kind !== 'exam-part' && node.kind !== 'conversation'
}

/**
 * The last stop of a level's line in the tree: its checkpoint, or a line that
 * says why there is none yet, then the way on to the next level. `ready` says
 * whether the level has a published topic with a pool; a writing or speaking
 * topic has none. The last level has no `nextLevel`: the exam follows it.
 */
export function CheckpointStop({ level, ready, nextLevel }: { level: string; ready: boolean; nextLevel?: string }) {
  const { strings } = useLanguage()
  return (
    <div className="stop">
      <span className="stop-dot" aria-hidden="true" />
      <section className="panel checkpoint-stop" aria-labelledby="checkpoint-stop-heading">
        <h3 id="checkpoint-stop-heading" className="stop-name">
          {strings.checkpointTitle(level)}
        </h3>
        <p>{ready ? strings.checkpointIntro : strings.checkpointNothingYet}</p>
        {ready && (
          <Link to={checkpointPath(level)} className="btn btn-quiet">
            {strings.startCheckpoint}
          </Link>
        )}
        {nextLevel !== undefined && (
          <p className="next-level">
            <Link to={treeAddress({ level: nextLevel })}>{strings.onToLevel(nextLevel)}</Link>
          </p>
        )}
      </section>
    </div>
  )
}

/** A level's checkpoint, at `#/checkpoint/<level>`. */
export function CheckpointPage() {
  const { level = '' } = useParams()
  const topics = use(loadIndex()).nodes.filter((node) => node.level === level)
  if (topics.length === 0) return <NotFound />

  // The checkpoint draws across every published topic of the level that has a pool: one file holds all their pools.
  const published = topics.filter(givesToCheckpoint)
  const sources = use(loadCheckpoint(level))
  return <LevelCheckpoint key={level} level={level} topics={published} sources={sources} />
}

interface LevelCheckpointProps {
  level: string
  /** The published topics of the level, in curriculum order. */
  topics: NodeSummary[]
  /** What each of them gives to the checkpoint, in the same order. */
  sources: CheckpointSource[]
}

interface Take {
  /** 1 for the first checkpoint of this visit, 2 for the next, and so on. */
  number: number
  checkpoint: Checkpoint
  /** The checkpoint's questions as a round: each answer is checked at once, and none is asked again. */
  round: Round
  /** Set when the learner has read the feedback to the last answer and asked for the result. */
  result?: CheckpointResult
}

/**
 * The checkpoint of one level: drawn afresh by the learning engine as often
 * as the learner likes, asked through the same screens as a topic's test,
 * each answer checked at once, then scored. It is advice: nothing here reads
 * or changes the progress.
 */
function LevelCheckpoint({ level, topics, sources }: LevelCheckpointProps) {
  const { strings } = useLanguage()
  const draw = (number: number): Take => {
    const checkpoint = drawCheckpoint(sources, Math.random)
    return { number, checkpoint, round: checkpointRound(checkpoint) }
  }
  const [take, setTake] = useState(() => draw(1))
  const { checkpoint } = take

  const title = strings.checkpointTitle(level)
  return (
    <main className="wrap">
      <PageTitle title={title} />
      <BackToTree level={level} />
      <header className="page-head">
        <h1>{title}</h1>
        {checkpoint.questions.length > 0 && (
          <p className="page-note">{strings.checkpointSize(checkpoint.questions.length, checkpoint.nodeIds.length)}</p>
        )}
      </header>

      {checkpoint.questions.length === 0 ? (
        <section className="panel message">
          <p>{strings.checkpointNothingYet}</p>
        </section>
      ) : take.result ? (
        <CheckpointResultPanel
          level={level}
          result={take.result}
          round={take.round}
          topics={topics}
          onRetry={() => setTake(draw(take.number + 1))}
        />
      ) : (
        <RoundRun
          key={take.number}
          nodeId={checkpoint.questions.map(({ nodeId }) => nodeId)}
          round={take.round}
          focusOnStart={take.number > 1}
          onAnswer={(answer) => setTake({ ...take, round: answerRound(take.round, answer) })}
          onFinish={() => setTake({ ...take, result: scoreCheckpoint(checkpoint, countedAnswers(take.round)) })}
        />
      )}
    </main>
  )
}

interface CheckpointResultPanelProps {
  level: string
  result: CheckpointResult
  /** The round that was scored: it knows which words were only right at the second try. */
  round: Round
  /** The topics the checkpoint could ask, for their names. */
  topics: NodeSummary[]
  onRetry: () => void
}

/**
 * The result of a checkpoint: one panel with the score as a big number, the
 * topics with wrong answers as links to their pages, the wrong answers with
 * their reasons, the words that were right at the second try, and two
 * buttons. A word right at the second try counts as right in the score; it
 * is listed with its first answer, as the result of a round lists it, so
 * that the near miss leaves a trace.
 */
function CheckpointResultPanel({ level, result, round, topics, onRetry }: CheckpointResultPanelProps) {
  const { language, strings } = useLanguage()
  const answered = result.questions.map((item, index) => ({ ...item, place: index + 1 }))
  const wrong = answered.filter((item) => !item.correct)
  const noted = answered.filter(isNoted)
  // The round's own result has, for each question, the first answer given to it.
  const atSecondTry = roundResult(round).questions.flatMap((item, index) =>
    isRightAtSecondTry(item) ? [{ ...item, nodeId: result.questions[index]?.nodeId ?? '', place: index + 1 }] : [],
  )

  // The result takes the place of the last question: take the keyboard and a screen reader to it.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  return (
    <section className="panel result" aria-labelledby="result-heading">
      <h2 id="result-heading" ref={heading} tabIndex={-1} className="cap">
        {strings.checkpointResult}
      </h2>
      <p className="score">
        <span className="big-number">{strings.number(result.correct)}</span>{' '}
        <span className="secondary">{strings.ofTotalRight(result.total)}</span>
      </p>
      <div className="message">
        <p>{result.nodesToRevisit.length > 0 ? strings.checkpointSomeWrong : strings.checkpointAllRight}</p>
        <p>{strings.checkpointChangesNothing}</p>
      </div>

      {result.nodesToRevisit.length > 0 && (
        <>
          <h3 id="revisit-heading" className="cap">
            {strings.topicsToRevisit}
          </h3>
          <ul className="revisit" aria-labelledby="revisit-heading">
            {result.nodesToRevisit.map(({ nodeId, asked, wrong: wrongOfNode }) => (
              <li key={nodeId}>
                <Link to={`/node/${nodeId}`} className="row">
                  <span className="row-text">
                    <span className="row-title">
                      <RichText parts={topics.find((topic) => topic.id === nodeId)?.title[language] ?? [nodeId]} />
                    </span>
                  </span>
                  <span className="row-state">{strings.wrongOfAsked(wrongOfNode, asked)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <AnswerList answers={wrong} heading={strings.wrongAnswers} />
      <AnswerList answers={atSecondTry} heading={strings.rightAtSecondTry} />
      <NotedAnswers noted={noted} />

      <div className="result-actions">
        <Link to={treeAddress({ level })} className="btn btn-main">
          {strings.allTopics}
        </Link>
        <button type="button" className="btn btn-quiet" onClick={onRetry}>
          {strings.tryAgain}
        </button>
      </div>
    </section>
  )
}
