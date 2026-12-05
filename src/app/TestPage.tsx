import { use, useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import type { CompiledNode, Language, MadeQuestion, Question } from '../content-model/index.ts'
import { hasPool, hasPractice } from '../content-model/scoring.ts'
import { useLanguage } from '../language/index.tsx'
import {
  answerRound,
  applyRound,
  askable,
  askedInARound,
  isDone,
  type Round,
  roundAsking,
  roundEnded,
  roundResult,
  startRound,
} from '../learning-engine/index.ts'
import { loadIndex, loadNode, loadPractice } from './content.ts'
import { plainText } from './German.tsx'
import { ListeningSwitch } from './ListeningSwitch.tsx'
import { isNodeId } from './NodePage.tsx'
import { NotFound } from './NotFound.tsx'
import { BackLink, PageTitle } from './PageTitle.tsx'
import { PracticeTest } from './PracticeTest.tsx'
import { updateProgress, useProgress } from './progress.ts'
import { RecogniseOnlyLabel, RecogniseOnlyNote } from './RecogniseOnly.tsx'
import { RoundRun } from './RoundRun.tsx'
import { forgetRound, keepRound, roundInProgress } from './roundInProgress.ts'
import { RoundResultPanel } from './TestResult.tsx'
import { today } from './today.ts'
import { treeAddressOf } from './treeAddress.ts'

/**
 * The address of a node's test: for an exam part, its practice task. It can
 * be opened without opening the node's page first.
 */
export function TestPage() {
  const { id = '' } = useParams()
  if (!isNodeId(id)) return <NotFound />

  const node = use(loadNode(id))
  if (!node.content) return <NotFound />
  // The result names the chapter that the test finished, which the index tells. It is asked for now,
  // not waited for, so that it is there when the result comes (`ChapterFinished`).
  void loadIndex()
  if (hasPractice(node.content)) {
    return <PracticeTest key={node.id} node={node} tasks={node.content.practice} />
  }
  // A writing or speaking node has no test of questions: its page holds the task and the score.
  if (!hasPool(node.content)) return <Navigate to=".." relative="path" replace />

  // The listening questions of the node are a file of their own, which its page never loads.
  const practice = use(loadPractice(node.id))
  return (
    <NodeTest
      key={node.id}
      node={node}
      pool={node.content.questions}
      attemptSize={node.content.attemptSize}
      made={askedInARound(practice.questions)}
    />
  )
}

interface NodeTestProps {
  node: CompiledNode
  /** Every question written for the node. */
  pool: Question[]
  /** How many of them one round draws. */
  attemptSize: number
  /** The made questions of the node that a round asks (`askedInARound`): its listening questions. */
  made: MadeQuestion[]
}

interface Run {
  /** 1 for the first round of this visit, 2 for the next, and so on. */
  number: number
  round: Round
  /** Set when the round ended: whether the node was done before it. */
  wasDone?: boolean
  /** The learner has read the feedback to the last answer and asked for the result. */
  showResult: boolean
  /** The round was begun on an earlier visit and no answer has been given on this one yet. */
  continued?: boolean
  /** The listening questions are switched on for this round. */
  listening: boolean
  /** The language the round was last brought in line with: simple German is asked no sentence for its meaning. */
  language: Language
  /** Grows when the round was changed by something else than an answer: its screen then starts on the round as it is. */
  reshaped: number
}

/**
 * A node's test, for any kind of node with a pool: a round drawn afresh from
 * the pool, as often as the learner likes. The learning engine draws it,
 * checks each answer, brings a missed question back, and marks the node done
 * when the round ends.
 *
 * A round in progress is kept on the device after each answer
 * (`roundInProgress.ts`), so the page opens on the round the learner left,
 * at the same question, until that round ends or the learner starts a new
 * one.
 *
 * A round asks some of the node's listening questions (`made`), as far as
 * they can be asked: the switch above the round turns them off, and simple
 * German is asked no sentence for its meaning. When either changes while a
 * round goes on, the engine brings the round in line (`roundAsking`).
 */
export function NodeTest({ node, pool, attemptSize, made }: NodeTestProps) {
  const { language, strings } = useLanguage()
  const progress = useProgress()
  const start = (number: number, listening: boolean): Run => ({
    number,
    round: startRound(pool, attemptSize, Math.random, askable(made, { listening, language })),
    showResult: false,
    listening,
    language,
    reshaped: 0,
  })
  const [run, setRun] = useState((): Run => {
    const kept = roundInProgress(node.id, [...pool, ...made])
    if (!kept) return start(1, true)
    // The language may have changed since the round was kept.
    const round = roundAsking(kept.round, pool, askable(made, { listening: kept.listening, language }), Math.random)
    return { number: 1, round, showResult: false, continued: true, listening: kept.listening, language, reshaped: 0 }
  })

  /** The run after its round changed: the round is kept, or, when that ended it, the node is done. */
  const goOnWith = (next: Run) => {
    // The round ends with the last right answer, not with the look at the result: the node is done now,
    // what the round missed is saved, due tomorrow, and every word of a vocabulary node is in review.
    if (roundEnded(next.round)) {
      setRun({ ...next, wasDone: isDone(progress, node.id) })
      updateProgress((before) => applyRound(before, node.id, next.round, today(), pool))
      forgetRound(node.id)
    } else {
      setRun(next)
      // A round without an answer is not kept: opening a test drops no round of another topic. A round
      // of this topic that lost its only answers with its listening questions is not kept any more either.
      if (next.round.answered.length > 0) keepRound(node.id, next.round, next.listening)
      else forgetRound(node.id)
    }
  }

  /** Brings the round in line with what can be asked now: the switch was used, or the language changed. */
  const askAs = (listening: boolean) => {
    const round = roundAsking(run.round, pool, askable(made, { listening, language }), Math.random)
    if (round === run.round) {
      setRun({ ...run, listening, language })
      if (round.answered.length > 0 && !roundEnded(round)) keepRound(node.id, round, listening)
      return
    }
    // Taking out the last open question ends the round: there is no feedback to read, so the result comes at once.
    goOnWith({ ...run, round, listening, language, reshaped: run.reshaped + 1, showResult: roundEnded(round) })
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of language brings the round in line; the rest is read as it is then.
  useEffect(() => {
    if (run.language !== language) askAs(run.listening)
  }, [language])

  const canListen = askable(made, { listening: true, language }).length > 0

  const title = strings.testTitle(plainText(node.title[language]))
  return (
    <main className="wrap">
      <PageTitle title={title} />
      <BackLink to=".." relative="path">
        {strings.backToTopic}
      </BackLink>
      <header className="page-head">
        <h1>{title}</h1>
        {node.recogniseOnly && (
          <>
            <div className="meta">
              <RecogniseOnlyLabel />
            </div>
            <RecogniseOnlyNote on="test" />
          </>
        )}
      </header>

      {run.showResult ? (
        <RoundResultPanel
          nodeId={node.id}
          result={roundResult(run.round)}
          wasDone={run.wasDone ?? false}
          onNewRound={() => setRun(start(run.number + 1, run.listening))}
          treeAddress={treeAddressOf(node)}
        />
      ) : (
        <>
          {canListen && <ListeningSwitch on={run.listening} onChange={askAs} />}
          {run.continued && (
            <p className="round-continued">
              {strings.continuedRound}{' '}
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  forgetRound(node.id)
                  setRun(start(run.number + 1, run.listening))
                }}
              >
                {strings.newRound}
              </button>
            </p>
          )}
          <RoundRun
            key={`${run.number} ${run.reshaped}`}
            nodeId={node.id}
            round={run.round}
            // After the switch was used the keyboard stays on the switch.
            focusOnStart={run.number > 1 && run.reshaped === 0}
            onAnswer={(answer) => goOnWith({ ...run, round: answerRound(run.round, answer), continued: false })}
            onFinish={() => setRun({ ...run, showResult: true })}
          />
        </>
      )}
    </main>
  )
}
