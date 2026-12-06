/**
 * The speak step of a conversation's page (spec #248): the learner takes
 * one of the two roles. The app plays the partner's line, then shows the
 * learner's line and waits.
 *
 *   - First pass, reading aloud: the learner's line stands there in German.
 *     They say it, press to hear it, and go on.
 *   - Second pass, from memory: the line stands there as its translation
 *     only. They say it in German, open the German sentence with its play
 *     button, and mark how close they were: "I had it", "almost" or
 *     "not yet", as in "say it in German" (`SayItInGerman.tsx`).
 *
 * The step is offered and never demanded. It saves nothing: the marks are
 * the learner's own look at their lines and change no progress, and they
 * are gone when the step is left. The learner can change roles at any time
 * and start again.
 *
 * With the sound switched off, or when a recording cannot be played, the
 * partner's lines are shown as text. A learner who reads simple German has
 * no translation, and so only the first pass.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { type ConversationContent, type ConversationLine, SELF_MARKS, type SelfMark } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { SpokenLine } from './ConversationLine.tsx'
import { German } from './German.tsx'
import { PlayButton, SoundButton, useSound } from './PlayButton.tsx'
import { VERDICT_OF_MARK } from './RoundRun.tsx'

/** The two passes of the step, in their order. */
type Pass = 'aloud' | 'memory'

/** What happens between two waits: the partner says their lines, then the app waits at the learner's line. */
interface Turn {
  /** What the partner says before the learner's line. Empty where the learner goes on speaking, or speaks first. */
  partner: ConversationLine[]
  /** The learner's line. Absent in the last turn, which only holds what the partner says after the learner's last line. */
  mine?: ConversationLine
}

/**
 * The conversation as the turns of one role: one turn for each line of the
 * role, and a last one with what the partner still says, which may be nothing.
 */
function turnsOf(lines: readonly ConversationLine[], role: string): Turn[] {
  const turns: Turn[] = []
  let partner: ConversationLine[] = []
  for (const line of lines) {
    if (line.speaker === role) {
      turns.push({ partner, mine: line })
      partner = []
    } else {
      partner.push(line)
    }
  }
  return [...turns, { partner }]
}

/** A role as the learner speaks it. */
interface Speaking {
  /** The name of the speaker whose lines the learner says. */
  role: string
  pass: Pass
  /** The place of the turn that is on screen, in the turns of the role. */
  turn: number
  /** The second pass: the German sentence of the line on screen is open. */
  open: boolean
  /** The second pass: the marks given so far, one for each of the learner's lines, in their order. */
  marks: SelfMark[]
  /** Goes up with every turn that comes on screen, so that the keyboard is taken to it. */
  shown: number
}

interface SpeakStepProps {
  content: ConversationContent
  /** Whether the learner listens: switched off, the partner's lines are shown as text and nothing plays by itself. */
  listening: boolean
}

export function SpeakStep({ content, listening }: SpeakStepProps) {
  const { language, strings } = useLanguage()
  const id = useId()
  const [speaking, setSpeaking] = useState<Speaking | undefined>(undefined)
  /** The partner's lines of the turn on screen, played by the app when the turn comes. */
  const partner = useSound()

  // A learner who switches the sound off hears nothing more of the partner.
  const stopPartner = partner.stop
  useEffect(() => {
    if (!listening) stopPartner()
  }, [listening, stopPartner])

  // A new turn takes the place of the old one: take the keyboard and a screen reader to it.
  const heading = useRef<HTMLHeadingElement>(null)
  const shown = speaking?.shown
  useEffect(() => {
    if (shown !== undefined) heading.current?.focus()
  }, [shown])

  // A mark takes the place of its three buttons: put the keyboard on the button that goes on.
  const goOn = useRef<HTMLButtonElement>(null)
  const marked = speaking !== undefined && speaking.marks[speaking.turn] !== undefined
  useEffect(() => {
    if (marked) goOn.current?.focus({ preventScroll: true })
  }, [marked])

  // The learner came back to the two roles by a button that is gone now: the keyboard goes to their heading.
  const roles = useRef<HTMLHeadingElement>(null)
  const [cameBack, setCameBack] = useState(false)
  useEffect(() => {
    if (cameBack) roles.current?.focus()
  }, [cameBack])

  /** Brings a turn on screen. Called from the learner's own press, so that a phone lets the partner's line play. */
  const show = (next: Omit<Speaking, 'shown' | 'open'>) => {
    const turn = turnsOf(content.lines, next.role)[next.turn]
    if (listening && turn && turn.partner.length > 0) partner.play(turn.partner.map((line) => line.audio))
    else partner.stop()
    setSpeaking({ ...next, open: false, shown: (speaking?.shown ?? 0) + 1 })
    setCameBack(false)
  }
  const start = (role: string, pass: Pass) => show({ role, pass, turn: 0, marks: [] })

  if (!speaking) {
    return (
      <section className="panel speak-roles" aria-labelledby={id}>
        <h2 id={id} ref={roles} tabIndex={-1} className="panel-heading">
          {strings.conversationSteps.speak}
        </h2>
        <p className="speak-intro">{strings.conversationSpeakIntro}</p>
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own frame and legend; this is a plain row of buttons with a name. */}
        <div role="group" aria-labelledby={`${id}-roles`} className="say-it-marks">
          <p id={`${id}-roles`} className="question-instruction">
            {strings.conversationChooseRole}
          </p>
          {content.speakers.map(({ name }) => (
            <button key={name} type="button" className="btn btn-quiet" onClick={() => start(name, 'aloud')}>
              <German>{name}</German>
            </button>
          ))}
        </div>
      </section>
    )
  }

  const turns = turnsOf(content.lines, speaking.role)
  const turn = turns[speaking.turn]
  /** How many lines the role has: every turn but the last holds one. */
  const own = turns.length - 1
  // The app waits at the learner's line only once the partner has spoken.
  const partnerSpeaks = partner.state === 'playing'
  const mine = partnerSpeaks ? undefined : turn?.mine
  const ended = !partnerSpeaks && turn?.mine === undefined
  const mark = speaking.marks[speaking.turn]
  // Read aloud, the learner goes on when they like; from memory, the mark is what lets them go on.
  const canGoOn = mine !== undefined && (speaking.pass === 'aloud' || mark !== undefined)
  // Simple German has no translation, so nothing to say a line from.
  const passes: readonly Pass[] = language === 'de' ? ['aloud'] : ['aloud', 'memory']

  return (
    <>
      <p className="round-continued">
        {strings.conversationYourRole} <German className="transcript-speaker">{speaking.role}</German>{' '}
        <button
          type="button"
          className="text-button speak-change"
          onClick={() => {
            partner.stop()
            setSpeaking(undefined)
            setCameBack(true)
          }}
        >
          {strings.conversationChangeRoles}
        </button>
      </p>

      <div className="test-progress">
        <div className="segments" aria-hidden="true">
          {Array.from({ length: own }, (_, index) => (
            <span
              key={index}
              className={index < speaking.turn ? 'segment-done' : index === speaking.turn ? 'segment-current' : ''}
            />
          ))}
        </div>
        <h2 ref={heading} tabIndex={-1}>
          {strings.conversationYourLineOf(Math.min(speaking.turn + 1, own), own)}{' '}
          <span className="asked-again">{strings.conversationPasses[speaking.pass]}</span>
        </h2>
      </div>

      {turn && (turn.partner.length > 0 || turn.mine) && (
        <div className="panel speak-turn">
          {turn.partner.length > 0 && (
            <PartnerLines
              lines={turn.partner}
              sound={partner}
              // Without sound, and when the recording cannot be played, the partner's lines are read.
              asText={!listening || partner.state === 'failed'}
            />
          )}
          {/* On the page before the learner's line is, so that a screen reader says when it is their turn. */}
          {turn.mine && (
            <p role="status" id={`${id}-do`} className="question-instruction speak-do">
              {partnerSpeaks
                ? strings.conversationPartnerSpeaks
                : speaking.pass === 'aloud'
                  ? strings.conversationSayAloud
                  : strings.conversationSayFromMemory}
            </p>
          )}
          {mine && (
            // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own frame and legend; this is the learner's line with a name.
            <div key={speaking.shown} role="group" aria-labelledby={`${id}-do`} className="speak-mine">
              {speaking.pass === 'aloud' ? (
                <p className="say-it-sentence">
                  <PlayButton audio={mine.audio} />
                  <German>{mine.de}</German>
                </p>
              ) : (
                <LineFromMemory
                  line={mine}
                  open={speaking.open}
                  mark={mark}
                  onOpen={() => setSpeaking({ ...speaking, open: true })}
                  onMark={(given) => setSpeaking({ ...speaking, marks: [...speaking.marks, given] })}
                />
              )}
            </div>
          )}
        </div>
      )}

      {ended ? (
        <PassEnded
          pass={speaking.pass}
          marks={speaking.marks}
          onNextPass={
            passes.includes('memory') && speaking.pass === 'aloud' ? () => start(speaking.role, 'memory') : undefined
          }
          onAgain={() => start(speaking.role, 'aloud')}
        />
      ) : (
        <div className="action-bar">
          <button
            ref={goOn}
            type="button"
            className="btn btn-main"
            disabled={!canGoOn}
            onClick={() => show({ ...speaking, turn: speaking.turn + 1 })}
          >
            {strings.next}
          </button>
        </div>
      )}
    </>
  )
}

interface PartnerLinesProps {
  /** What the partner says in this turn: one line, unless the partner speaks twice in a row. */
  lines: readonly ConversationLine[]
  /** The sound of these lines, which the step started when the turn came. */
  sound: ReturnType<typeof useSound>
  /** The lines are shown as text, not only heard. */
  asText: boolean
}

/** What the partner says before the learner's line: heard, with a button to hear it again, or read. */
function PartnerLines({ lines, sound, asText }: PartnerLinesProps) {
  const pieces = lines.map((line) => line.audio)
  const [first, ...rest] = lines
  if (!first) return null
  return (
    <div className="speak-partner">
      {/* German: left to right on every page, the play button at the start of the line. */}
      <p className="conversation-line" dir="ltr">
        <SoundButton sound={sound} pieces={pieces} />
        {asText ? (
          <SpokenLine line={first} />
        ) : (
          <German>
            <span className="transcript-speaker">{first.speaker}</span>
          </German>
        )}
      </p>
      {asText &&
        rest.map((line, index) => (
          <p key={index} className="conversation-line speak-partner-more" dir="ltr">
            <SpokenLine line={line} />
          </p>
        ))}
    </div>
  )
}

interface LineFromMemoryProps {
  line: ConversationLine
  open: boolean
  /** The learner's mark for this line, once it is given. */
  mark: SelfMark | undefined
  onOpen: () => void
  onMark: (mark: SelfMark) => void
}

/**
 * The learner's line in the second pass, with the words and the look of
 * "say it in German": its translation, the button that opens the German
 * sentence, then the sentence with its play button and the three marks. The
 * mark that is given stands where the three buttons were.
 */
function LineFromMemory({ line, open, mark, onOpen, onMark }: LineFromMemoryProps) {
  const { language, strings } = useLanguage()
  const id = useId()
  // Simple German has no translation and no second pass; where one is still on the page after the
  // language was changed, the English stands in, as in "say it in German".
  const shown = language === 'de' ? 'en' : language

  // The button that opened the sentence is gone: take the keyboard and a screen reader to the sentence.
  const sentence = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (open) sentence.current?.focus()
  }, [open])

  return (
    <>
      <p className="question-sentence">
        <bdi lang={shown} className="say-it-meaning">
          {line[shown]}
        </bdi>
      </p>
      {!open && (
        <button type="button" className="btn btn-quiet" onClick={onOpen}>
          {strings.showTheGerman}
        </button>
      )}
      {open && (
        <>
          <p ref={sentence} tabIndex={-1} className="say-it-sentence">
            <PlayButton audio={line.audio} />
            <German>{line.de}</German>
          </p>
          {mark === undefined ? (
            // biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own frame and legend; this is a plain row of buttons with a name.
            <div role="group" aria-labelledby={`${id}-marks`} className="say-it-marks">
              <p id={`${id}-marks`} className="question-instruction">
                {strings.howCloseWereYou}
              </p>
              {SELF_MARKS.map((one) => (
                <button key={one} type="button" className="btn btn-quiet" onClick={() => onMark(one)}>
                  {strings.selfMarks[one]}
                </button>
              ))}
            </div>
          ) : (
            <p className="feedback-verdict">
              <span className={`verdict ${VERDICT_OF_MARK[mark]}`}>{strings.selfMarks[mark]}</span>
            </p>
          )}
        </>
      )}
    </>
  )
}

interface PassEndedProps {
  pass: Pass
  /** The marks of the second pass. */
  marks: readonly SelfMark[]
  /** Starts the second pass. Absent after the second pass, and in simple German. */
  onNextPass: (() => void) | undefined
  /** Starts the role again, from the first pass. */
  onAgain: () => void
}

/**
 * The end of a pass: one sentence that says what the learner has done, after
 * the second pass how they marked their lines, and what they can do next.
 * Nothing here is counted or saved.
 */
function PassEnded({ pass, marks, onNextPass, onAgain }: PassEndedProps) {
  const { strings } = useLanguage()
  const id = useId()

  // The end takes the place of the last line: take the keyboard and a screen reader to it.
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])

  return (
    <section className="panel speak-ended" aria-labelledby={id}>
      <h2 id={id} ref={title} tabIndex={-1} className="panel-heading">
        {strings.conversationPassDone[pass]}
      </h2>
      {pass === 'memory' && (
        <>
          <p id={`${id}-marks`} className="cap">
            {strings.howCloseWereYou}
          </p>
          <ul className="speak-marks" aria-labelledby={`${id}-marks`}>
            {SELF_MARKS.map((mark) => (
              <li key={mark}>
                <span className={`verdict ${VERDICT_OF_MARK[mark]}`}>{strings.selfMarks[mark]}</span>{' '}
                {strings.number(marks.filter((given) => given === mark).length)}
              </li>
            ))}
          </ul>
          <p className="secondary speak-marks-note">{strings.conversationMarksNote}</p>
        </>
      )}
      <div className="result-actions">
        {onNextPass && (
          <button type="button" className="btn btn-main" onClick={onNextPass}>
            {strings.conversationFromMemoryNow}
          </button>
        )}
        <button type="button" className="btn btn-quiet" onClick={onAgain}>
          {strings.conversationSpeakAgain}
        </button>
      </div>
    </section>
  )
}
