import { Suspense, use, useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { NodeSummary } from '../content-model/index.ts'
import { poolOf } from '../content-model/scoring.ts'
import { useLanguage } from '../language/index.tsx'
import {
  answerRound,
  applySessionAnswer,
  askable,
  daysUntilAMissIsDue,
  drawSession,
  nextRecommended,
  type Progress,
  questionsDue,
  reviewable,
  roundResult,
  type Session,
  type SessionSource,
  sessionAsksByEar,
  sessionCanGoOn,
  startSession,
  type ThingInReview,
  takeOutOfReview,
} from '../learning-engine/index.ts'
import { loadIndex, loadNodes, loadPractices } from './content.ts'
import { RichText } from './German.tsx'
import { ListeningSwitch } from './ListeningSwitch.tsx'
import { StartOrContinue } from './NodeRow.tsx'
import { BackToTree } from './NotFound.tsx'
import { olderNodesEnter } from './olderNodes.ts'
import { PageTitle } from './PageTitle.tsx'
import { updateProgress, useProgress } from './progress.ts'
import { RoundRun } from './RoundRun.tsx'
import { RoundResultView } from './TestResult.tsx'
import { today } from './today.ts'
import { lastTreeAddress } from './treeAddress.ts'

/** What one session asks about, drawn once: the things in review that are due, the most overdue first. */
interface Drawn {
  /** 1 for the first session of this visit, 2 for the next, and so on. */
  number: number
  things: ThingInReview[]
  /** The listening questions are switched on for this session. */
  listening: boolean
  /** The session was drawn because the learner used a switch (listening, or the language): the keyboard stays on it. */
  bySwitch?: boolean
}

/**
 * Today's practice, at `#/practice`: one short session of what is due in
 * review. The page opens on the session: the tree's panel of the next topic
 * has the button that leads here, with the number that is due.
 *
 * What is due, what a session holds, how a word is asked and what an answer
 * does are the learning engine's rules; this page passes in the day and the
 * dice, loads the topics the session asks about, and saves each answer as it
 * is given. A session is not kept: one that is left is over, and the next
 * visit draws a new one from what is still due.
 */
export function TodaysPracticePage() {
  const { language, strings } = useLanguage()
  const { nodes } = use(loadIndex())
  const progress = useProgress()
  // Topics done before review existed come in first, a few a day, so that this session can ask about them.
  const [entering] = useState(() => olderNodesEnter(nodes, progress))
  if (entering) use(entering)
  // A session is drawn from what can be asked as things stand: with listening on or off, in this language.
  const draw = (number: number, from: Progress, listening: boolean): Drawn => ({
    number,
    things: drawSession(reviewable(nodes, from, { listening, language }), today(), Math.random),
    listening,
  })
  // Drawn once, here and not in the part below that waits for the topics: what was drawn must not change while they load.
  const [drawn, setDrawn] = useState(() => draw(1, progress, true))
  // The learner used a switch (listening, or the language): what is still due is drawn again, the other way.
  const askAnew = (listening: boolean) => setDrawn({ ...draw(drawn.number + 1, progress, listening), bySwitch: true })
  // Nothing was drawn, and with listening on something would be: it needs a recording, and the listening questions are switched off.
  const waitsForListening =
    !drawn.listening &&
    drawn.things.length === 0 &&
    questionsDue(reviewable(nodes, progress, { listening: true, language }), today()) > 0

  return (
    <main className="wrap">
      <PageTitle title={strings.todaysPractice} />
      <BackToTree />
      <header className="page-head">
        <h1>{strings.todaysPractice}</h1>
      </header>
      {drawn.things.length === 0 ? (
        <>
          {/* The switch stays in reach: switched on, what waits is asked. */}
          {waitsForListening && <ListeningSwitch on={drawn.listening} onChange={askAnew} />}
          <NothingDue nodes={nodes} waitsForListening={waitsForListening} />
        </>
      ) : (
        <Suspense fallback={<p className="secondary">{strings.loading}</p>}>
          <SessionRun
            key={drawn.number}
            drawn={drawn}
            nodes={nodes}
            onAnother={() => setDrawn(draw(drawn.number + 1, progress, drawn.listening))}
            // Every answer is saved as it is given, so a session drawn again asks what is still due, the other way.
            onAskAnew={askAnew}
          />
        </Suspense>
      )}
    </main>
  )
}

/** A session as the page holds it. */
interface SessionTaken {
  session: Session
  /** The learner has read the feedback to the last answer and asked for the result. */
  showResult: boolean
}

interface SessionRunProps {
  drawn: Drawn
  nodes: NodeSummary[]
  /** Starts the next session, of what is still due. */
  onAnother: () => void
  /**
   * Starts the session again, of what is still due, with the listening
   * questions switched on or off: the learner used the switch, or changed to
   * a language in which a question of the session cannot be asked.
   */
  onAskAnew: (listening: boolean) => void
}

/**
 * One session, from its first question to its result. It loads the topics
 * whose things it asks about, and their listening questions, which are a
 * file of their own. A conversation is asked by the questions made from its
 * lines alone, so only that file of it is loaded, not its page.
 *
 * The session asks what can be asked in the language it began in. When the
 * language changes and a question still to come cannot be asked in the new
 * one (simple German has no translation of a sentence), the engine says so
 * (`sessionCanGoOn`) and the session is drawn again.
 */
function SessionRun({ drawn, nodes, onAnother, onAskAnew }: SessionRunProps) {
  const { language, strings } = useLanguage()
  const progress = useProgress()
  const ids = [...new Set(drawn.things.map((thing) => thing.nodeId))]
  const conversations = new Set(nodes.filter((node) => node.kind === 'conversation').map((node) => node.id))
  const contents = use(loadNodes(ids.filter((id) => !conversations.has(id))))
  const practices = use(loadPractices(ids))
  /** What the session needs of each topic, with the made questions that can be asked with listening on or off. */
  const sourcesWith = (listening: boolean): Record<string, SessionSource> =>
    Object.fromEntries(
      ids.map((id, index): [string, SessionSource] => {
        const made = askable(practices[index]?.questions ?? [], { listening, language })
        if (conversations.has(id)) return [id, { pool: [], recogniseOnly: false, conversation: true, made }]
        const node = contents.find((one) => one.id === id)
        return [id, { pool: poolOf(node), recogniseOnly: node?.recogniseOnly ?? false, made }]
      }),
    )
  const [run, setRun] = useState(
    (): SessionTaken => ({
      session: startSession(drawn.things, sourcesWith(drawn.listening), Math.random),
      showResult: false,
    }),
  )
  // The switch is there when the session has something to hear, or would have with listening switched on.
  const [canListen] = useState(() => sessionAsksByEar(drawn.things, sourcesWith(true)))
  const { asked, round, gone } = run.session

  // What a topic does not have any more can never be asked: it leaves review, or it would be due for ever.
  useEffect(() => {
    if (gone.length > 0) updateProgress((before) => takeOutOfReview(before, gone))
  }, [gone])

  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of language asks whether the session can go on; the rest is read as it is then.
  useEffect(() => {
    if (!sessionCanGoOn(run.session, { listening: drawn.listening, language })) onAskAnew(drawn.listening)
  }, [language])

  if (asked.length === 0) return <NothingDue nodes={nodes} />

  const askedNodes = asked.map((thing) => thing.nodeId)
  if (!run.showResult) {
    return (
      <>
        {canListen && <ListeningSwitch on={drawn.listening} onChange={onAskAnew} />}
        <RoundRun
          nodeId={askedNodes}
          round={round}
          focusOnStart={drawn.number > 1 && !drawn.bySwitch}
          onAnswer={(answer) => {
            const session = { ...run.session, round: answerRound(round, answer) }
            setRun({ ...run, session })
            // Each answer is saved as it is given: a session that is left keeps what was answered.
            updateProgress((before) => applySessionAnswer(before, session, today()))
          }}
          onFinish={() => setRun({ ...run, showResult: true })}
        />
      </>
    )
  }

  // What is still due and can be asked as things stand: another session would ask it.
  const stillDue = questionsDue(reviewable(nodes, progress, { listening: drawn.listening, language }), today())
  const next = nextRecommended(nodes, progress)
  return (
    <RoundResultView
      nodeId={askedNodes}
      result={roundResult(round)}
      heading={strings.sessionFinished}
      message={strings.sessionCounts(daysUntilAMissIsDue())}
      note={
        <>
          {stillDue > 0 && <p className="still-due">{strings.stillDue(stillDue)}</p>}
          {next && <NextTopicName node={next} heading="h3" />}
        </>
      }
    >
      {stillDue > 0 && (
        <button type="button" className="btn btn-main" onClick={onAnother}>
          {strings.anotherSession}
        </button>
      )}
      {next && <NextTopicLink node={next} main={stillDue === 0} />}
      <Link to={lastTreeAddress()} className="btn btn-quiet">
        {strings.allTopics}
      </Link>
    </RoundResultView>
  )
}

/**
 * The page when there is nothing to ask: it says so, and offers the next
 * topic. With `waitsForListening`, something is due that can only be asked
 * by ear, while the listening questions are switched off: the page says
 * that in place of "nothing to repeat", which would not be true.
 */
function NothingDue({ nodes, waitsForListening = false }: { nodes: NodeSummary[]; waitsForListening?: boolean }) {
  const { strings } = useLanguage()
  const next = nextRecommended(nodes, useProgress())
  return (
    <section className="panel message">
      {waitsForListening ? (
        <p>{strings.restNeedsListening}</p>
      ) : (
        <>
          <p>{strings.nothingDue}</p>
          <p className="secondary">{strings.todaysPracticeIntro}</p>
        </>
      )}
      {next && <NextTopicName node={next} heading="h2" />}
      <div className="result-actions">
        {next && <NextTopicLink node={next} main />}
        <Link to={lastTreeAddress()} className="btn btn-quiet">
          {strings.allTopics}
        </Link>
      </div>
    </section>
  )
}

/**
 * The next recommended topic by its name, under the words the tree uses for
 * it. `heading` is the level of those words where they stand: under the
 * heading of a result, or right under the title of the page.
 */
function NextTopicName({ node, heading: Heading }: { node: NodeSummary; heading: 'h2' | 'h3' }) {
  const { language, strings } = useLanguage()
  return (
    <div className="next-after-session">
      <Heading className="cap">{strings.yourNextTopic}</Heading>
      <p id="next-after-session-title" className="next-topic-title">
        <RichText parts={node.title[language]} />
      </p>
    </div>
  )
}

/** The way to the next recommended topic, worded as in the tree: "Start", or "Continue" for a topic in progress. */
function NextTopicLink({ node, main }: { node: NodeSummary; main: boolean }) {
  return (
    <Link
      to={`/node/${node.id}`}
      className={main ? 'btn btn-main' : 'btn btn-quiet'}
      aria-describedby="next-after-session-title"
    >
      <StartOrContinue nodeId={node.id} />
    </Link>
  )
}
