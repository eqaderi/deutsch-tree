import { type ReactNode, useId, useLayoutEffect, useRef } from 'react'
import type { Spoken } from '../content-model/audio.ts'
import { useLanguage } from '../language/index.tsx'
import { German } from './German.tsx'
import { PlayButton } from './PlayButton.tsx'

/** The German letters that many keyboards lack, in the order their buttons stand. */
const GERMAN_LETTERS = ['ä', 'ö', 'ü', 'ß']

/** What a question is about, read or heard. */
export interface AskedAbout {
  /** The German the question is about, where the learner reads it. */
  sentence?: ReactNode
  /** False when the sentence is in the learner's language instead, as a meaning whose word is asked for. */
  sentenceIsGerman?: boolean
  /** The German the question is about, where the learner hears it: its recording, behind a button. It is not shown. */
  heard?: Spoken
}

/**
 * The instruction of a question and, under it, what the question is about:
 * the sentence to read, or, for a listening question, the button that plays
 * it in the place of the sentence. `id` is the start of the ids of the two;
 * `namedBy(id, asked)` gives the ids that name the answer's control.
 */
export function Asked({
  id,
  instruction,
  sentence,
  sentenceIsGerman = true,
  heard,
}: AskedAbout & { id: string; instruction: string }) {
  return (
    <>
      <p id={`${id}-instruction`} className="question-instruction">
        {instruction}
      </p>
      {heard ? (
        <p className="question-heard">
          <PlayButton audio={heard} worded />
        </p>
      ) : (
        <p id={`${id}-sentence`} className="question-sentence">
          {sentenceIsGerman ? <German>{sentence}</German> : sentence}
        </p>
      )}
    </>
  )
}

/** The ids of what names the control of an answer: the instruction, and the sentence where there is one to read. */
export function namedBy(id: string, { heard }: AskedAbout): string {
  return heard ? `${id}-instruction` : `${id}-instruction ${id}-sentence`
}

interface TypedAnswerProps extends AskedAbout {
  /** What to do, in the learner's language. */
  instruction: string
  /** What the learner has typed so far. */
  text: string
  onType: (text: string) => void
  /**
   * Called for the Enter key in the field, in place of what Enter does in
   * the form around it: for a field whose text is not the answer to check.
   */
  onEnter?: () => void
}

/**
 * A German sentence, a field to type the answer in, and one button for each
 * letter that the learner's keyboard may lack. Any question whose answer is
 * typed uses this.
 *
 * The field and the buttons read left to right on every page: they hold German.
 */
export function TypedAnswer({
  instruction,
  sentence,
  sentenceIsGerman = true,
  heard,
  text,
  onType,
  onEnter,
}: TypedAnswerProps) {
  const { strings } = useLanguage()
  const id = useId()
  const field = useRef<HTMLInputElement>(null)

  // Where the cursor belongs once the field shows the text with a new letter in it.
  const cursorAfterLetter = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (cursorAfterLetter.current === null) return
    field.current?.setSelectionRange(cursorAfterLetter.current, cursorAfterLetter.current)
    cursorAfterLetter.current = null
  })

  /** Writes a letter where the cursor is, in place of what is selected, as a key of the keyboard would. */
  const write = (letter: string) => {
    const input = field.current
    if (!input) return
    const start = input.selectionStart ?? input.value.length
    const end = input.selectionEnd ?? start
    cursorAfterLetter.current = start + letter.length
    input.focus()
    onType(input.value.slice(0, start) + letter + input.value.slice(end))
  }

  return (
    <div className="typed">
      <Asked id={id} instruction={instruction} sentence={sentence} sentenceIsGerman={sentenceIsGerman} heard={heard} />
      <input
        ref={field}
        type="text"
        className="typed-field de"
        lang="de"
        dir="ltr"
        aria-labelledby={namedBy(id, { heard })}
        value={text}
        onChange={(event) => onType(event.target.value)}
        onKeyDown={(event) => {
          if (!onEnter || event.key !== 'Enter') return
          event.preventDefault()
          if (!event.repeat) onEnter()
        }}
        // A phone must not change what the learner writes: capitals and spelling are part of the answer.
        autoCapitalize="none"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="next"
      />
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own frame and legend; this is a plain row of buttons with a name. */}
      <div role="group" aria-label={strings.germanLetters} dir="ltr" className="typed-letters">
        {GERMAN_LETTERS.map((letter) => (
          <button
            key={letter}
            type="button"
            lang="de"
            className="typed-letter de"
            // Keeps the cursor in the field, and a phone's keyboard open, while the button is pressed.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => write(letter)}
          >
            {letter}
          </button>
        ))}
      </div>
    </div>
  )
}
