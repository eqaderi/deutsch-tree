import { use, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import type { CompiledNode, Question } from '../content-model/index.ts'
import { hasPool, hasPractice } from '../content-model/scoring.ts'
import { useLanguage } from '../language/index.tsx'
import {
  answerRound,
  applyRound,
  isDone,
  type Round,
  roundEnded,
  roundResult,
  startRound,
} from '../learning-engine/index.ts'
import { loadNode } from './content.ts'
import { plainText } from './German.tsx'
import { isNodeId } from './NodePage.tsx'
import { NotFound } from './NotFound.tsx'
import { BackLink, PageTitle } from './PageTitle.tsx'
import { PracticeTest } from './PracticeTest.tsx'
import { updateProgress, useProgress } from './progress.ts'
import { RecogniseOnlyLabel, RecogniseOnlyNote } from './RecogniseOnly.tsx'
import { RoundRun } from './RoundRun.tsx'
import { RoundResultPanel } from './TestResult.tsx'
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
  if (hasPractice(node.content)) {
    return <PracticeTest key={node.id} node={node} tasks={node.content.practice} />
  }
  // A writing or speaking node has no test of questions: its page holds the task and the score.
  if (!hasPool(node.content)) return <Navigate to=".." relative="path" replace />

  return <NodeTest key={node.id} node={node} pool={node.content.questions} attemptSize={node.content.attemptSize} />
}

interface NodeTestProps {
  node: CompiledNode
  /** Every question written for the node. */
  pool: Question[]
  /** How many of them one round draws. */
  attemptSize: number
}

interface Run {
  /** 1 for the first round of this visit, 2 for the next, and so on. */
  number: number
  round: Round
  /** Set when the round ended: whether the node was done before it. */
  wasDone?: boolean
  /** The learner has read the feedback to the last answer and asked for the result. */
  showResult: boolean
}

/**
 * A node's test, for any kind of node with a pool: a round drawn afresh from
 * the pool, as often as the learner likes. The learning engine draws it,
 * checks each answer, brings a missed question back, and marks the node done
 * when the round ends.
 */
export function NodeTest({ node, pool, attemptSize }: NodeTestProps) {
  const { language, strings } = useLanguage()
  const progress = useProgress()
  const start = (number: number): Run => ({
    number,
    round: startRound(pool, attemptSize, Math.random),
    showResult: false,
  })
  const [run, setRun] = useState(() => start(1))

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
          onNewRound={() => setRun(start(run.number + 1))}
          treeAddress={treeAddressOf(node)}
        />
      ) : (
        <RoundRun
          key={run.number}
          nodeId={node.id}
          round={run.round}
          focusOnStart={run.number > 1}
          onAnswer={(answer) => {
            const round = answerRound(run.round, answer)
            // The round ends with the last right answer, not with the look at the result: the node is done now.
            if (roundEnded(round)) {
              setRun({ ...run, round, wasDone: isDone(progress, node.id) })
              updateProgress((before) => applyRound(before, node.id, round))
            } else {
              setRun({ ...run, round })
            }
          }}
          onFinish={() => setRun({ ...run, showResult: true })}
        />
      )}
    </main>
  )
}
