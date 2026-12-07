/**
 * The read step of a conversation's page (spec #248): the text, line by
 * line, to read after it was heard. Every line has its speaker's name, a
 * play button and, when the learner asks for it, its translation; a line
 * opens and closes on its own, and every one starts closed, so that the
 * German is tried first. The conversation's new words are marked in their
 * lines and listed under the text with their meanings.
 *
 * A learner who reads simple German gets no translation, and each new word
 * with its German definition.
 */
import { useId, useState } from 'react'
import type { ConversationContent, ConversationLine } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { SpokenLine } from './ConversationLine.tsx'
import { German } from './German.tsx'
import { PlayButton } from './PlayButton.tsx'
import { ReportLine } from './ReportProblem.tsx'

interface ReadStepProps {
  nodeId: string
  content: ConversationContent
}

export function ReadStep({ nodeId, content }: ReadStepProps) {
  const { language, strings } = useLanguage()
  const id = useId()
  const newWords = content.newWords.map(({ word }) => word)
  return (
    <>
      <section className="panel" aria-labelledby={id}>
        <h2 id={id} className="panel-heading">
          {strings.conversationSteps.read}
        </h2>
        <ol className="lines-to-read" aria-labelledby={id}>
          {content.lines.map((line, index) => (
            <li key={index}>
              <LineToRead nodeId={nodeId} line={line} place={index + 1} newWords={newWords} />
            </li>
          ))}
        </ol>
      </section>

      {content.newWords.length > 0 && (
        <section className="panel" aria-labelledby={`${id}-words`}>
          <h2 id={`${id}-words`} className="panel-heading">
            {strings.conversationNewWords}
          </h2>
          <ul className="new-words" aria-labelledby={`${id}-words`}>
            {content.newWords.map((entry) => (
              <li key={entry.word}>
                <German className="new-word-listed">{entry.word}</German>{' '}
                {/* Simple German has no translation: the word is explained in German. */}
                {language === 'de' ? (
                  <German>{entry.definition}</German>
                ) : (
                  <bdi className="new-word-meaning">{entry.meaning[language]}</bdi>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

interface LineToReadProps {
  nodeId: string
  line: ConversationLine
  /** The place of the line in the conversation, from 1: a report of a problem names the line by it. */
  place: number
  newWords: readonly string[]
}

/** One line of the read step: its play button and its German, then what the learner can ask for. */
function LineToRead({ nodeId, line, place, newWords }: LineToReadProps) {
  const { language, strings } = useLanguage()
  const id = useId()
  const [translated, setTranslated] = useState(false)
  return (
    <>
      {/* German: left to right on every page, its play button at the start of the line. */}
      <p className="conversation-line" dir="ltr">
        <PlayButton audio={line.audio} />
        <SpokenLine line={line} newWords={newWords} />
      </p>
      <p className="line-asked">
        {language !== 'de' && (
          <button
            type="button"
            className="text-button"
            aria-expanded={translated}
            aria-controls={`${id}-translation`}
            onClick={() => setTranslated(!translated)}
          >
            {translated ? strings.conversationHideTranslation : strings.conversationShowTranslation}
          </button>
        )}
        <ReportLine nodeId={nodeId} line={{ place, speaker: line.speaker, de: line.de }} />
      </p>
      {/* Always there, so that the button names what it opens. */}
      {language !== 'de' && (
        <div id={`${id}-translation`}>{translated && <p className="line-translation">{line[language]}</p>}</div>
      )}
    </>
  )
}
