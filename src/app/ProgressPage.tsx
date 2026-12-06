import { use, useState } from 'react'
import { useLanguage } from '../language/index.tsx'
import {
  DAYS_TO_KNOW_A_WORD,
  type DayWork,
  finishedChapters,
  lastDays,
  reviewable,
  sentencesUnderstoodByEar,
  wordsKnown,
} from '../learning-engine/index.ts'
import { ConversationOffer } from './ChapterFinished.tsx'
import { loadIndex, loadProgressPage } from './content.ts'
import { RichText } from './German.tsx'
import { BackToTree } from './NotFound.tsx'
import { PageTitle } from './PageTitle.tsx'
import { useProgress } from './progress.ts'
import { dateOf, today } from './today.ts'

/** How many of the last days the page lists before the learner asks for the earlier ones. */
const DAYS_LISTED_FIRST = 14

/**
 * The progress page, at `#/progress`: progress as what the learner can do.
 * The words known and the sentences understood by ear as two big numbers,
 * what was done on each of the last days, and the "you can now" line of
 * every finished chapter, with the chapter's conversation offered under it
 * while that is published and not done.
 *
 * It only looks back. It shows no streak, no points and no goal, and a day
 * without work is simply not listed. Every number is the learning engine's
 * (`wordsKnown`, `sentencesUnderstoodByEar`, `lastDays`, `finishedChapters`);
 * the words in scope and the lines come from the page's own content file.
 */
export function ProgressPage() {
  const { language, strings } = useLanguage()
  const { chapters, nodes } = use(loadIndex())
  const { wordsInScope, youCanNow } = use(loadProgressPage())
  const progress = useProgress()

  const finished = new Set(finishedChapters(nodes, progress))
  const lines = chapters.flatMap((chapter) => {
    const line = youCanNow[chapter.id]
    return finished.has(chapter.id) && line ? [{ chapter, line }] : []
  })

  return (
    <main className="wrap">
      <PageTitle title={strings.progressTitle} />
      <BackToTree />
      <header className="page-head">
        <h1>{strings.progressTitle}</h1>
      </header>

      <div className="panel progress-numbers">
        <section className="progress-number" aria-labelledby="words-known">
          <h2 id="words-known" className="cap">
            {strings.wordsKnown}
          </h2>
          <p className="score">
            <span className="big-number">{strings.number(wordsKnown(reviewable(nodes, progress)))}</span>{' '}
            <span className="secondary">{strings.ofWordsInScope(wordsInScope)}</span>
          </p>
          <p className="progress-note">{strings.wordsKnownNote(DAYS_TO_KNOW_A_WORD)}</p>
        </section>
        <section className="progress-number" aria-labelledby="sentences-by-ear">
          <h2 id="sentences-by-ear" className="cap">
            {strings.sentencesByEar}
          </h2>
          <p className="score">
            <span className="big-number">{strings.number(sentencesUnderstoodByEar(progress))}</span>
          </p>
          <p className="progress-note">{strings.sentencesByEarNote}</p>
        </section>
      </div>

      <section className="panel" aria-labelledby="last-days">
        <h2 id="last-days" className="panel-heading">
          {strings.lastDays}
        </h2>
        <LastDays days={lastDays(progress, today())} />
      </section>

      <section className="panel" aria-labelledby="you-can-now">
        <h2 id="you-can-now" className="panel-heading">
          {strings.whatYouCanDoNow}
        </h2>
        {lines.length === 0 ? (
          <p className="secondary">{strings.noChapterFinishedYet}</p>
        ) : (
          <ul className="you-can-now-list">
            {lines.map(({ chapter, line }) => (
              <li key={chapter.id}>
                <p className="chapter-name">
                  <RichText parts={chapter.title[language]} />
                </p>
                <p className="you-can-now">
                  <RichText parts={line[language]} prose />
                </p>
                {/* The chapter's conversation, while the learner can still take it. */}
                <ConversationOffer chapter={chapter.id} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

/**
 * The days on which the learner did something, the newest first: each with
 * its date and what was done on it. The first two weeks of them are listed;
 * a quiet button brings the earlier ones.
 */
function LastDays({ days }: { days: DayWork[] }) {
  const { strings } = useLanguage()
  const [all, setAll] = useState(false)
  if (days.length === 0) return <p className="secondary">{strings.noDaysYet}</p>

  const listed = all ? days : days.slice(0, DAYS_LISTED_FIRST)
  return (
    <>
      <ul className="last-days">
        {listed.map(({ day, questions, nodes }) => (
          <li key={day}>
            <span>{strings.date(dateOf(day))}</span>
            <span className="last-day-work">
              {questions > 0 && <span>{strings.questionsAnswered(questions)}</span>}
              {nodes > 0 && <span>{strings.topicsDone(nodes)}</span>}
            </span>
          </li>
        ))}
      </ul>
      {listed.length < days.length && (
        <button type="button" className="text-button earlier-days" onClick={() => setAll(true)}>
          {strings.earlierDays}
        </button>
      )}
    </>
  )
}
