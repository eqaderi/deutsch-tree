import { useEffect, useId, useRef, useState } from 'react'
import { type SayItInGermanQuestion, SELF_MARKS, type SelfMark } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import type { Answer } from '../learning-engine/index.ts'
import { German } from './German.tsx'
import { PlayButton } from './PlayButton.tsx'
import { TypedAnswer } from './TypedAnswer.tsx'

interface SayItInGermanProps {
  question: SayItInGermanQuestion
  /** What to do, in the learner's language. */
  instruction: string
  /** The learner's mark, once it is given. */
  answer: Answer | undefined
  /** Called with the mark the learner gives themselves. It is the answer, and needs no check. */
  onMark: (mark: SelfMark) => void
}

/**
 * "Say it in German": a sentence in the learner's language, a field in which
 * the German may be typed, and the button that opens the German sentence.
 * Once it is open, the sentence stands there with its play button, and the
 * learner marks how close they were: "I had it", "almost" or "not yet".
 *
 * What is typed is for the learner's own comparison: the app does not read
 * it, since German allows several right sentences. Once the mark is given,
 * the German sentence moves to the feedback, where its play button works.
 */
export function SayItInGerman({ question, instruction, answer, onMark }: SayItInGermanProps) {
  const { strings } = useLanguage()
  const id = useId()
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState(false)
  const marked = answer !== undefined

  // The button that opened the sentence is gone: take the keyboard and a screen reader to the sentence.
  const sentence = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (open) sentence.current?.focus()
  }, [open])

  return (
    <div className="say-it">
      <TypedAnswer
        instruction={instruction}
        sentence={<SentenceToSay question={question} />}
        sentenceIsGerman={false}
        text={typed}
        onType={setTyped}
        onEnter={() => setOpen(true)}
      />
      {!marked && !open && (
        <button type="button" className="btn btn-quiet say-it-open" onClick={() => setOpen(true)}>
          {strings.showTheGerman}
        </button>
      )}
      {!marked && open && (
        <div className="say-it-german">
          <p ref={sentence} tabIndex={-1} className="say-it-sentence">
            <PlayButton audio={question.audio} />
            <German>{question.prompt}</German>
          </p>
          {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own frame and legend; this is a plain row of buttons with a name. */}
          <div role="group" aria-labelledby={`${id}-marks`} className="say-it-marks">
            <p id={`${id}-marks`} className="question-instruction">
              {strings.howCloseWereYou}
            </p>
            {SELF_MARKS.map((mark) => (
              <button key={mark} type="button" className="btn btn-quiet" onClick={() => onMark(mark)}>
                {strings.selfMarks[mark]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * The sentence that the learner is to say in German, in their own language.
 * Simple German has no translation and asks no such question; where one is
 * still on the page after the language was changed, the English stands in.
 */
export function SentenceToSay({ question }: { question: SayItInGermanQuestion }) {
  const { language } = useLanguage()
  const shown = language === 'de' ? 'en' : language
  return (
    <bdi lang={shown} className="say-it-meaning">
      {question.meaning[shown]}
    </bdi>
  )
}
