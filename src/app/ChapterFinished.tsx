import { type ReactNode, Suspense, use, useId } from 'react'
import { Link } from 'react-router'
import type { ChapterSummary, ProgressPageData } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { chapterFinishedWith, conversationToOffer, finishedChapters } from '../learning-engine/index.ts'
import { loadIndex, loadProgressPage } from './content.ts'
import { RichText } from './German.tsx'
import { useProgress } from './progress.ts'

interface ChapterFinishedProps {
  /** The node whose test has just been finished. */
  nodeId: string
  /** The node was done before that test. */
  wasDone: boolean
}

/**
 * In the result of a test: the chapter that the test has just finished, with
 * its "you can now" line. It shows nothing when the test finished no chapter
 * (`chapterFinishedWith` in the learning engine decides), so most results do
 * not have it. It is calm like the rest of a result: a small label, the
 * chapter's name and one sentence. Where the chapter ends with a conversation
 * that the learner can take, the line is followed by a link to it
 * (`ConversationOffer`).
 *
 * The line is in the file of the progress page, which is asked for only
 * here and on that page. The result does not wait for it: the chapter's name
 * stands at once, with room for the line, which comes a moment later. When
 * the file cannot be loaded the name stands alone.
 */
export function ChapterFinished(props: ChapterFinishedProps) {
  return (
    <Suspense fallback={null}>
      <FinishedChapter {...props} />
    </Suspense>
  )
}

function FinishedChapter({ nodeId, wasDone }: ChapterFinishedProps) {
  const { strings } = useLanguage()
  const { chapters, nodes } = use(loadIndex())
  const progress = useProgress()

  const finished = chapterFinishedWith(nodes, progress, nodeId, wasDone)
  const chapter = chapters.find(({ id }) => id === finished)
  if (!chapter) return null

  return (
    <ChapterLine chapter={chapter} label={strings.chapterFinished}>
      <ConversationOffer chapter={chapter.id} />
    </ChapterLine>
  )
}

/**
 * In the result of a conversation: its chapter, with the chapter's "you can
 * now" line once more. A conversation finishes no chapter, so this does not
 * go by `chapterFinishedWith`: the line stands under "Chapter finished" when
 * the learner has finished the chapter, and under the plain word "Chapter"
 * when they took the conversation before the rest of it.
 */
export function ChapterOfConversation({ nodeId }: { nodeId: string }) {
  return (
    <Suspense fallback={null}>
      <ChapterOfNode nodeId={nodeId} />
    </Suspense>
  )
}

function ChapterOfNode({ nodeId }: { nodeId: string }) {
  const { strings } = useLanguage()
  const { chapters, nodes } = use(loadIndex())
  const progress = useProgress()

  const node = nodes.find(({ id }) => id === nodeId)
  const chapter = chapters.find(({ id }) => id === node?.chapter)
  if (!chapter) return null
  const finished = finishedChapters(nodes, progress).includes(chapter.id)
  return <ChapterLine chapter={chapter} label={finished ? strings.chapterFinished : strings.conversationChapter} />
}

/** A chapter in a result: a small label, the chapter's name, its "you can now" line, and what follows the line. */
function ChapterLine({ chapter, label, children }: { chapter: ChapterSummary; label: string; children?: ReactNode }) {
  const { language } = useLanguage()
  const id = useId()
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group with a name inside a result, not a set of form fields.
    <div className="chapter-finished" role="group" aria-labelledby={id}>
      <h3 id={id} className="cap">
        {label}
      </h3>
      <p className="chapter-name">
        <RichText parts={chapter.title[language]} />
      </p>
      <Suspense fallback={<p className="you-can-now" aria-hidden="true" />}>
        <YouCanNow chapter={chapter.id} />
      </Suspense>
      {children}
    </div>
  )
}

/**
 * Under the "you can now" line of a finished chapter, in a test's result and
 * on the progress page: the chapter's conversation, where the learner can at
 * once do what the line says. Only while that conversation is published and
 * not done (`conversationToOffer` in the learning engine decides); otherwise
 * it shows nothing. A quiet link, never the accent.
 */
export function ConversationOffer({ chapter }: { chapter: string }) {
  const { language, strings } = useLanguage()
  const { nodes } = use(loadIndex())
  const offered = conversationToOffer(nodes, useProgress(), chapter)
  if (!offered) return null
  return (
    <p className="conversation-offer">
      {strings.conversationOffer}{' '}
      <Link to={`/node/${offered.id}`}>
        <RichText parts={offered.title[language]} />
      </Link>
    </p>
  )
}

/** The "you can now" line of a chapter, once its file is there. */
function YouCanNow({ chapter }: { chapter: string }) {
  const { language } = useLanguage()
  const line = use(youCanNowLines())[chapter]
  if (!line) return null
  return (
    <p className="you-can-now">
      <RichText parts={line[language]} prose />
    </p>
  )
}

let lines: Promise<ProgressPageData['youCanNow']> | undefined

/**
 * Each chapter's "you can now" line, by chapter id; none when the file could
 * not be loaded, so that a result is shown without the line and not replaced
 * by an error. The same promise every time, for React's `use()`.
 */
function youCanNowLines(): Promise<ProgressPageData['youCanNow']> {
  lines ??= loadProgressPage().then(
    (page) => page.youCanNow,
    () => ({}),
  )
  return lines
}
