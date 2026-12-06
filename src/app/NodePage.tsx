import { type ReactNode, use, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { GrammarContent, NodeSummary } from '../content-model/index.ts'
import { hasPool, hasPractice, isConversation, isPhrases, isVocabulary } from '../content-model/scoring.ts'
import { useLanguage } from '../language/index.tsx'
import { examModuleOf, isDone, unmarkDone } from '../learning-engine/index.ts'
import { loadIndex, loadNode } from './content.ts'
import { DiagramView } from './DiagramView.tsx'
import { ExamPartSections } from './ExamPartSections.tsx'
import { ExamTaskSections } from './ExamTaskPage.tsx'
import { ExplainedRule } from './ExplainedRule.tsx'
import { German, plainText, RichText, TitleInFlexBox } from './German.tsx'
import { GrammarTableView } from './GrammarTableView.tsx'
import { KindLabel } from './KindLabel.tsx'
import { BackToTree, NotFound } from './NotFound.tsx'
import { PageTitle } from './PageTitle.tsx'
import { Panel } from './Panel.tsx'
import { PatternView } from './PatternView.tsx'
import { PhraseSections } from './PhraseSections.tsx'
import { PlayButton, SpokenExample } from './PlayButton.tsx'
import { updateProgress, useProgress } from './progress.ts'
import { RecogniseOnlyLabel, RecogniseOnlyNote } from './RecogniseOnly.tsx'
import { VocabularySections } from './VocabularySections.tsx'

/**
 * A node's page: a column of panels in one fixed order, with the main action
 * at the bottom of the screen. A grammar page is rule, sentence patterns, table, diagrams,
 * examples, common mistakes, test; a phrases page is what the phrases are for and the
 * phrases (PhraseSections.tsx), then the test. Every exam-part page begins
 * with what the part asks, how it is scored and how to approach it; then
 * comes what the learner does with it: a practice task the app scores
 * (reading), or a task, the prompt for an AI assistant and the score (writing
 * and speaking). A conversation's page is still a placeholder: its title and
 * the line that says where the people are.
 */
export function NodePage() {
  const { id = '' } = useParams()
  const { language, strings } = useLanguage()

  // Ask for the page content straight away, not after the index has arrived.
  const nodeRequest = isNodeId(id) ? loadNode(id) : null
  const summary = use(loadIndex()).nodes.find((node) => node.id === id)
  if (!summary || !nodeRequest) return <NotFound />

  if (summary.status === 'coming-soon') {
    return (
      <NodeFrame node={summary}>
        <section className="panel message">
          <p>{strings.comingSoonPage}</p>
        </section>
      </NodeFrame>
    )
  }

  const { content } = use(nodeRequest)
  if (!content) return <NotFound />
  if (isConversation(content)) {
    // A placeholder until the conversation page is built (spec #248): the title, and where the people are.
    return (
      <NodeFrame node={summary}>
        <section className="panel message">
          <p>
            <RichText parts={content.setting[language]} prose />
          </p>
        </section>
      </NodeFrame>
    )
  }
  if (!hasPool(content)) {
    return (
      <NodeFrame node={summary}>
        <ExamPartSections explanations={content.explanations} />
        {hasPractice(content) ? (
          <section className="action-bar" aria-labelledby="section-practice">
            <h2 id="section-practice" className="visually-hidden">
              {strings.practice}
            </h2>
            <Link to="test" relative="path" className="btn btn-main">
              {strings.startPractice}
            </Link>
          </section>
        ) : (
          <ExamTaskSections nodeId={summary.id} task={content.task} />
        )}
      </NodeFrame>
    )
  }
  return (
    <NodeFrame node={summary}>
      {isVocabulary(content) ? (
        <VocabularySections nodeId={summary.id} content={content} />
      ) : isPhrases(content) ? (
        <PhraseSections node={summary} content={content} />
      ) : (
        <GrammarSections content={content} />
      )}
      <section className="action-bar" aria-labelledby="section-test">
        <h2 id="section-test" className="visually-hidden">
          {strings.test}
        </h2>
        <Link to="test" relative="path" className="btn btn-main">
          {strings.takeTheTest}
        </Link>
      </section>
    </NodeFrame>
  )
}

export function isNodeId(id: string): boolean {
  return /^[a-z0-9-]+$/.test(id)
}

function NodeFrame({ node, children }: { node: NodeSummary; children: ReactNode }) {
  const { language, strings } = useLanguage()
  const done = isDone(useProgress(), node.id)
  return (
    <main className="wrap">
      <PageTitle title={plainText(node.title[language])} />
      <BackToTree from={node} />
      <header className="page-head">
        <h1>
          <RichText parts={node.title[language]} />
        </h1>
        <div className="meta">
          <span className="tag">{node.level}</span>
          <KindLabel kind={node.kind} />
          {node.module !== undefined && <span className="tag">{strings.examModules[examModuleOf(node.module)]}</span>}
          {node.part !== undefined && <span className="tag">{strings.examPartNumber(node.part)}</span>}
          {node.status === 'coming-soon' && <span className="tag">{strings.comingSoon}</span>}
          {node.recogniseOnly && <RecogniseOnlyLabel />}
          {done && <span className="tag tag-done">{strings.done}</span>}
        </div>
        {node.recogniseOnly && <RecogniseOnlyNote on="page" />}
        <Unmark key={node.id} nodeId={node.id} />
        <BuildsOn node={node} />
      </header>
      {children}
    </main>
  )
}

/**
 * Un-marks a done node, for a learner who has forgotten the topic. It asks
 * once before it does: the only way back to "done" is to pass again.
 */
function Unmark({ nodeId }: { nodeId: string }) {
  const { strings } = useLanguage()
  const done = isDone(useProgress(), nodeId)
  const [step, setStep] = useState<'offered' | 'asking' | 'unmarked'>('offered')
  return (
    <div className="unmark">
      {done && step !== 'asking' && (
        <button type="button" className="text-button" onClick={() => setStep('asking')}>
          {strings.unmark}
        </button>
      )}
      {done && step === 'asking' && (
        <div className="unmark-question">
          <p>{strings.unmarkQuestion}</p>
          <div className="unmark-actions">
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                updateProgress((progress) => unmarkDone(progress, nodeId))
                setStep('unmarked')
              }}
            >
              {strings.unmarkConfirm}
            </button>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setStep('offered')}>
              {strings.keepDone}
            </button>
          </div>
        </div>
      )}
      {/* Always there, so that a screen reader hears the words when they arrive. */}
      <p role="status">{!done && step === 'unmarked' ? strings.unmarked : ''}</p>
    </div>
  )
}

/**
 * The nodes this one builds on, as links. They are advice on what to review:
 * nothing here, or anywhere, locks a node.
 */
function BuildsOn({ node }: { node: NodeSummary }) {
  const { language, strings } = useLanguage()
  const { nodes } = use(loadIndex())
  const progress = useProgress()
  const earlier = node.prerequisites.flatMap((id) => nodes.find((candidate) => candidate.id === id) ?? [])
  if (earlier.length === 0) return null
  return (
    <section className="builds-on" aria-labelledby="builds-on-heading">
      <h2 id="builds-on-heading" className="cap">
        {strings.buildsOn}
      </h2>
      <ul>
        {earlier.map((other) => (
          <li key={other.id}>
            <Link to={`/node/${other.id}`}>
              <TitleInFlexBox parts={other.title[language]} />
            </Link>
            {other.status === 'coming-soon' ? (
              <span className="tag">{strings.comingSoon}</span>
            ) : (
              isDone(progress, other.id) && <span className="tag tag-done">{strings.done}</span>
            )}
          </li>
        ))}
      </ul>
      <p>{strings.buildsOnNote}</p>
    </section>
  )
}

function GrammarSections({ content }: { content: GrammarContent }) {
  const { language, strings } = useLanguage()
  const { rule, points } = content.explanations[language]
  return (
    <>
      <Panel id="section-rule" heading={strings.rule}>
        <ExplainedRule rule={rule} points={points} />
      </Panel>

      {content.patterns && (
        <Panel id="section-pattern" heading={strings.pattern}>
          <p className="pattern-key">{strings.patternKey}</p>
          {content.patterns.map((pattern, index) => (
            <PatternView key={index} pattern={pattern} />
          ))}
        </Panel>
      )}

      {content.table && (
        <Panel id="section-table" heading={strings.table}>
          <GrammarTableView table={content.table} />
        </Panel>
      )}

      {content.diagrams && (
        <Panel id="section-diagram" heading={strings.diagram}>
          {content.diagrams.map((diagram, index) => (
            <DiagramView key={index} diagram={diagram} />
          ))}
        </Panel>
      )}

      <Panel id="section-examples" heading={strings.examples}>
        <ul className="examples">
          {content.examples.map((example, index) => (
            <li key={index} className="example heard">
              <SpokenExample example={example} />
            </li>
          ))}
        </ul>
      </Panel>

      <Panel id="section-mistakes" heading={strings.commonMistakes}>
        <ul className="mistakes">
          {content.mistakes.map((mistake, index) => (
            <li key={index} className="mistake">
              <div className="mistake-line mistake-wrong">
                <span className="mistake-word">{strings.wrong}</span>
                <German>{mistake.wrong}</German>
              </div>
              <div className="mistake-line mistake-right">
                <span className="mistake-word">{strings.right}</span>
                <German>{mistake.right}</German>
                <PlayButton audio={mistake.audio} />
              </div>
              <p>
                <RichText parts={mistake.why[language]} prose />
              </p>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  )
}
