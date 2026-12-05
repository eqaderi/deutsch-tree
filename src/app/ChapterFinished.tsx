import { Suspense, use, useId } from 'react'
import type { ProgressPageData } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { chapterFinishedWith } from '../learning-engine/index.ts'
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
 * chapter's name and one sentence.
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
  const { language, strings } = useLanguage()
  const { chapters, nodes } = use(loadIndex())
  const progress = useProgress()
  const label = useId()

  const finished = chapterFinishedWith(nodes, progress, nodeId, wasDone)
  const chapter = chapters.find(({ id }) => id === finished)
  if (!chapter) return null

  return (
    // biome-ignore lint/a11y/useSemanticElements: a group with a name inside a result, not a set of form fields.
    <div className="chapter-finished" role="group" aria-labelledby={label}>
      <h3 id={label} className="cap">
        {strings.chapterFinished}
      </h3>
      <p className="chapter-name">
        <RichText parts={chapter.title[language]} />
      </p>
      <Suspense fallback={<p className="you-can-now" aria-hidden="true" />}>
        <YouCanNow chapter={chapter.id} />
      </Suspense>
    </div>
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
