import { use, useEffect, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import type { CompiledNode, MadeQuestion, Question } from '../content-model/index.ts'
import { hasPool, hasPractice } from '../content-model/scoring.ts'
import { useLanguage } from '../language/index.tsx'
import {
  type Asking,
  answerNodeRound,
  applyRound,
  applyRoundAnswer,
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
      roundSize={node.content.attemptSize}
      made={askedInARound(practice.questions)}
    />
  )
}

interface NodeTestProps {
  node: CompiledNode
  /** Every question written for the node. */
  pool: Question[]
  /** How many of them one round draws (`attemptSize` in the node's file). */
  roundSize: number
  /** The made questions of the node that a round asks (`askedInARound`): its listening questions. */
  made: MadeQuestion[]
}

/** A round of a topic's test as the page holds it: the round, and how it is asked. */
interface RoundTaken {
  /** 1 for the first round of this visit, 2 for the next, and so on. */
  number: number
  round: Round
  /** Set when the round ended: whether the node was done before it. */
  wasDone?: boolean
  /** The learner has read the feedback to the last answer and asked for the result. */
  showResult: boolean
  /** The round was begun on an earlier visit and no answer has been given on this one yet. */
  continued?: boolean
  /**
   * How the round was last asked: whether its listening questions are
   * switched on, and the language it was brought in line with (simple German
   * is asked no sentence for its meaning).
   */
  asking: Asking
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
 * one. A miss is saved as it is made, so a round that never ends loses none.
 *
 * A round asks some of the node's listening questions (`made`), as far as
 * they can be asked: the switch above the round turns them off, and simple
 * German is asked no sentence for its meaning. When either changes while a
 * round goes on, the engine brings the round in line (`roundAsking`).
 */
export function NodeTest({ node, pool, roundSize, made }: NodeTestProps) {
  const { language, strings } = useLanguage()
  const progress = useProgress()
  const start = (number: number, listening: boolean): RoundTaken => {
    const asking = { listening, language }
    const round = startRound(pool, roundSize, Math.random, askable(made, asking))
    return { number, round, showResult: false, asking, reshaped: 0 }
  }
  const [taken, setTaken] = useState((): RoundTaken => {
    const kept = roundInProgress(node.id, [...pool, ...made])
    if (!kept) return start(1, true)
    // The language may have changed since the round was kept.
    const asking = { listening: kept.listening, language }
    const round = roundAsking(kept.round, pool, askable(made, asking), Math.random)
    // What the round still had to ask may all be gone in this language (sentences to hear, in simple
    // German): the round has then ended, and the page opens on its result.
    const ended = roundEnded(round)
    return {
      number: 1,
      round,
      showResult: ended,
      continued: !ended,
      asking,
      reshaped: 0,
      ...(ended ? { wasDone: isDone(progress, node.id) } : {}),
    }
  })

  /** The end of a round: the node is done, what the round showed is saved, and the round is not kept any more. */
  const finish = (round: Round) => {
    updateProgress((before) => applyRound(before, node.id, round, today(), pool))
    forgetRound(node.id)
  }

  // A kept round that ended as the page opened on it (above) is finished here, once.
  const endedOnOpening = useRef(taken.showResult ? taken.round : undefined)
  useEffect(() => {
    if (endedOnOpening.current) finish(endedOnOpening.current)
    endedOnOpening.current = undefined
  })

  /** What the page holds after its round changed: the round is kept, or, when that ended it, the node is done. */
  const goOnWith = (next: RoundTaken) => {
    // The round ends with the last right answer, not with the look at the result: the node is done now,
    // what the round missed is saved, due tomorrow, and every word of a vocabulary node is in review.
    if (roundEnded(next.round)) {
      setTaken({ ...next, wasDone: isDone(progress, node.id) })
      finish(next.round)
    } else {
      setTaken(next)
      keepRound(node.id, next.round, next.asking.listening)
    }
  }

  /** Brings the round in line with what can be asked now: the switch was used, or the language changed. */
  const askAs = (listening: boolean) => {
    const asking = { listening, language }
    const round = roundAsking(taken.round, pool, askable(made, asking), Math.random)
    if (round === taken.round) {
      // Nothing of the round changes: only how it is asked from here on, which is kept with it.
      setTaken({ ...taken, asking })
      keepRound(node.id, round, listening)
      return
    }
    // Taking out the last open question ends the round: there is no feedback to read, so the result comes at once.
    goOnWith({ ...taken, round, asking, reshaped: taken.reshaped + 1, showResult: roundEnded(round) })
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of language brings the round in line; the rest is read as it is then.
  useEffect(() => {
    if (taken.asking.language !== language) askAs(taken.asking.listening)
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

      {taken.showResult ? (
        <RoundResultPanel
          nodeId={node.id}
          result={roundResult(taken.round)}
          wasDone={taken.wasDone ?? false}
          onNewRound={() => setTaken(start(taken.number + 1, taken.asking.listening))}
          treeAddress={treeAddressOf(node)}
        />
      ) : (
        <>
          {canListen && <ListeningSwitch on={taken.asking.listening} onChange={askAs} />}
          {taken.continued && (
            <p className="round-continued">
              {strings.continuedRound}{' '}
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  forgetRound(node.id)
                  setTaken(start(taken.number + 1, taken.asking.listening))
                }}
              >
                {strings.newRound}
              </button>
            </p>
          )}
          <RoundRun
            key={`${taken.number} ${taken.reshaped}`}
            nodeId={node.id}
            round={taken.round}
            // After the switch was used the keyboard stays on the switch.
            focusOnStart={taken.number > 1 && taken.reshaped === 0}
            onAnswer={(answer) => {
              const round = answerNodeRound(taken.round, answer)
              // Every miss is saved as it is made: a round that is left, or given up for a new one, loses none.
              // The round remembers that, so its end, which may come days later, leaves the miss as it stands then.
              updateProgress((before) => applyRoundAnswer(before, node.id, round, today(), pool))
              goOnWith({ ...taken, round, continued: false })
            }}
            onFinish={() => setTaken({ ...taken, showResult: true })}
          />
        </>
      )}
    </main>
  )
}
