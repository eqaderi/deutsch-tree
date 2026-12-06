import { useId } from 'react'
import { Link } from 'react-router'
import type { NodeSummary } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { type NodeState, needsAnotherLook, nodeState } from '../learning-engine/index.ts'
import { RichText } from './German.tsx'
import { KindLabel } from './KindLabel.tsx'
import { useProgress } from './progress.ts'
import { RecogniseOnlyLabel } from './RecogniseOnly.tsx'

/** The circle that supports a state word: empty ring, half-filled ring, or a dark circle with a tick. */
export function StateMark({ state }: { state: NodeState | 'coming-soon' }) {
  return <span className={`mark mark-${state}`} aria-hidden="true" />
}

/** What leads to a topic that is not done: "Start", or "Continue" for a topic in progress. */
export function StartOrContinue({ nodeId }: { nodeId: string }) {
  const { strings } = useLanguage()
  return nodeState(useProgress(), nodeId) === 'in-progress' ? strings.continueTopic : strings.start
}

/**
 * One topic in a list: its state as a mark and a word, a link to its page
 * and, beside it, a link straight to its test. A topic that is not written
 * yet is shown, but leads nowhere.
 *
 * `isNext` marks the next recommended topic: the one place in a list where
 * the accent colour is used.
 *
 * A done topic that the learner keeps missing in review carries the mark
 * "needs another look" (the learning engine's `needsAnotherLook`). It stays
 * done, and the mark is part of the link to its page, where the explanation
 * is. The mark is a word and never the accent.
 *
 * A conversation carries its kind label: it is the one topic of a chapter
 * that is of another kind than the chapter.
 */
export function NodeRow({ node, isNext = false }: { node: NodeSummary; isNext?: boolean }) {
  const { language, strings } = useLanguage()
  const progress = useProgress()
  const state = nodeState(progress, node.id)
  const titleId = useId()
  const title = (
    <span className="row-title" id={titleId}>
      <RichText parts={node.title[language]} />
    </span>
  )

  if (node.status === 'coming-soon') {
    return (
      <div className="row row-soon">
        <StateMark state="coming-soon" />
        <span className="row-text">
          {title}
          <span className="row-meta">
            <span className="row-state">{strings.comingSoon}</span>
            {node.kind === 'conversation' && <KindLabel kind={node.kind} />}
            {node.recogniseOnly && <RecogniseOnlyLabel />}
          </span>
        </span>
      </div>
    )
  }
  return (
    <div className={isNext ? 'topic topic-next' : 'topic'}>
      <Link to={`/node/${node.id}`} className="row">
        <StateMark state={state} />
        <span className="row-text">
          {title}
          <span className="row-meta">
            {state === 'done' ? (
              <span className="row-state">{strings.done}</span>
            ) : (
              <span className={isNext ? 'pill pill-next' : 'pill'}>
                <StartOrContinue nodeId={node.id} />
              </span>
            )}
            {needsAnotherLook(progress, node.id) && <span className="pill">{strings.needsAnotherLook}</span>}
            {isNext && <span className="row-next-word">{strings.yourNextTopic}</span>}
            {node.kind === 'conversation' && <KindLabel kind={node.kind} />}
            {node.recogniseOnly && <RecogniseOnlyLabel />}
          </span>
        </span>
      </Link>
      {node.hasTest && (
        // Every row's link says "Test" (an exam part's: "Practice task"); the title it belongs to is its description.
        <Link to={`/node/${node.id}/test`} className="row-test" aria-describedby={titleId}>
          {node.kind === 'exam-part' ? strings.practice : strings.test}
        </Link>
      )}
    </div>
  )
}
