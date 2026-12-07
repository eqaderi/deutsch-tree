/**
 * The page of a conversation (spec #248), under the title that every node
 * page has: one line that says where the people are, then the steps of the
 * conversation in their fixed order, one of them open.
 *
 *   1. Listen: the lines play one after the other as one recording, with the
 *      text hidden. The learner can show the text early; nothing is counted.
 *   2. Answer: the items, one per screen, each checked at once. A missed
 *      item comes back, last. Every item answered right makes the
 *      conversation done, and the result shows the first-try score.
 *   3. Read: the text line by line, each line with its play button and its
 *      translation to open; the new words marked and listed
 *      (`ConversationRead.tsx`).
 *   4. Speak: the learner takes one role and the app plays the other. It is
 *      offered and never demanded, and saves nothing (`ConversationSpeak.tsx`).
 *
 * The steps are the list `STEPS`, named by `strings.conversationSteps`; any
 * of them can be opened at any time. Under them stand two switches: "With
 * sound", which holds for this visit, and "Slower", which the device
 * remembers (`conversationSpeed.ts`) and which slows the recording and every
 * play button of this page, and of no other.
 *
 * It holds no rule. The learning engine says which item is asked, whether an
 * answer is right, when the conversation has ended and what that does to the
 * progress (`conversation.ts`, `applyConversation`). The items in progress
 * are kept on the device (`conversationInProgress.ts`), so the page opens on
 * the item that the learner left.
 */
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import {
  type ConversationContent,
  type ConversationItem,
  type ConversationLine,
  LEVELS_WITH_GERMAN_ITEMS,
  type Localised,
  type NodeSummary,
  type RichText as RichTextParts,
} from '../content-model/index.ts'
import { textOf } from '../content-model/rich-text.ts'
import { useLanguage } from '../language/index.tsx'
import {
  answerConversation,
  applyConversation,
  type ConversationAnswer,
  type ConversationResult,
  type ConversationRun,
  conversationEnded,
  conversationItem,
  conversationItemAnswered,
  conversationResult,
  isDone,
  startConversation,
} from '../learning-engine/index.ts'
import { ChapterOfConversation } from './ChapterFinished.tsx'
import { SpokenLine } from './ConversationLine.tsx'
import { ReadStep } from './ConversationRead.tsx'
import { SpeakStep } from './ConversationSpeak.tsx'
import { conversationInProgress, forgetConversation, keepConversation } from './conversationInProgress.ts'
import { SLOWER_SPEED, useSlower } from './conversationSpeed.ts'
import { German, RichText } from './German.tsx'
import { ListeningSwitch } from './ListeningSwitch.tsx'
import { PlayButton, PlaybackSpeed, useSound } from './PlayButton.tsx'
import { updateProgress, useProgress } from './progress.ts'
import { Choices } from './QuestionView.tsx'
import { RecordingByLines } from './RecordingByLines.tsx'
import { ReportProblem } from './ReportProblem.tsx'
import { today } from './today.ts'
import { treeAddressOf } from './treeAddress.ts'

/** The steps of a conversation, in their fixed order. */
export const STEPS = ['listen', 'answer', 'read', 'speak'] as const
export type ConversationStep = (typeof STEPS)[number]

/** The steps that need sound. With listening switched off they are not offered. */
const STEPS_BY_EAR: readonly ConversationStep[] = ['listen']

/** A conversation as its page holds it. */
interface Taken {
  /** How many times the items were started on this visit: 1 for the first go at them, 2 for the next, and so on. */
  timesStarted: number
  /** The items as they stand. The learning engine made them, and gives their next state after an answer. */
  run: ConversationRun
  /** The step that the learner opened last. */
  step: ConversationStep
  /** Whether the learner listens: switched off, the page shows the text where the recording was. */
  listening: boolean
  /** The items were begun on an earlier visit and no answer has been given on this one yet. */
  continued: boolean
  /** Set when the items ended: whether the conversation was done before that. */
  wasDone?: boolean
  /** The learner has read the feedback to the last answer and asked for the result. */
  showResult: boolean
  /** The learner came to the items by a button that is gone now: the keyboard goes to the first item. */
  focusItems: boolean
}

interface ConversationSectionsProps {
  node: NodeSummary
  content: ConversationContent
}

/** What a conversation's page shows under its title. Mount it with the node's id as `key`. */
export function ConversationSections({ node, content }: ConversationSectionsProps) {
  const { language, strings } = useLanguage()
  const progress = useProgress()
  const [taken, setTaken] = useState((): Taken => {
    const kept = conversationInProgress(node.id, content.items)
    const fresh = { timesStarted: 1, showResult: false, focusItems: false }
    // Items that were left go on where they were left: the page opens on them, not on the recording.
    if (kept) return { ...fresh, run: kept.run, step: 'answer', listening: kept.listening, continued: true }
    const run = startConversation(content.items, Math.random)
    return { ...fresh, run, step: 'listen', listening: true, continued: false }
  })
  /** The learner asked for the text during the listen step. Nothing is counted against them. */
  const [textShown, setTextShown] = useState(false)
  const { slower, setSlower } = useSlower()

  const offered = STEPS.filter((step) => taken.listening || !STEPS_BY_EAR.includes(step))
  // With listening switched off the page starts at the text and the items.
  const open = offered.includes(taken.step) ? taken.step : 'answer'
  const ended = conversationEnded(taken.run)

  /** A new go at the items, from `step`. */
  const startAgain = (step: ConversationStep) => {
    forgetConversation(node.id)
    setTaken({
      timesStarted: taken.timesStarted + 1,
      run: startConversation(content.items, Math.random),
      step,
      listening: taken.listening,
      continued: false,
      showResult: false,
      focusItems: step === 'answer',
    })
  }

  /** Opens a step. Items that have ended show their result when the learner comes back to them. */
  const openStep = (step: ConversationStep, focusItems = false) =>
    setTaken({ ...taken, step, focusItems, showResult: taken.showResult || ended })

  const answer = (given: ConversationAnswer | undefined) => {
    const run = answerConversation(taken.run, given)
    if (conversationEnded(run)) {
      // The conversation ends with the last right answer, not with the look at the result: it is done now.
      setTaken({ ...taken, run, continued: false, wasDone: isDone(progress, node.id) })
      updateProgress((before) => applyConversation(before, node.id, run, today()))
      forgetConversation(node.id)
    } else {
      setTaken({ ...taken, run, continued: false })
      keepConversation(node.id, run, taken.listening)
    }
  }

  const listenOrRead = (listening: boolean) => {
    // The step that is open stays the learner's step when the sound comes back, and the keyboard stays on the switch.
    setTaken({ ...taken, listening, step: open, focusItems: false })
    // The choice is kept with the items that are in progress, as a round keeps it.
    if (!ended) keepConversation(node.id, taken.run, listening)
  }

  return (
    // Every play button of the page, and its recording, at the speed the learner chose.
    <PlaybackSpeed value={slower ? SLOWER_SPEED : 1}>
      <p className="conversation-setting">
        <RichText parts={content.setting[language]} prose />
      </p>

      <nav className="conversation-steps" aria-label={strings.conversationStepsNav}>
        <ol>
          {offered.map((step, index) => (
            <li key={step}>
              <button
                type="button"
                className="step-choice"
                aria-current={step === open ? 'step' : undefined}
                onClick={() => openStep(step)}
              >
                <span className="step-number">{strings.number(index + 1)}</span>
                {strings.conversationSteps[step]}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="conversation-switches">
        <ListeningSwitch on={taken.listening} onChange={listenOrRead} label={strings.conversationListening} />
        {/*
          Set, the recording of the conversation and every play button of its page play at three quarters
          of the speed, in the same voices. The other pages play as they always do.
        */}
        <ListeningSwitch on={slower} onChange={setSlower} label={strings.conversationSlower} />
      </div>

      {open === 'listen' && (
        <ListenStep
          lines={content.lines}
          textShown={textShown}
          onShowText={setTextShown}
          onGoOn={() => openStep('answer', true)}
        />
      )}

      {open === 'answer' &&
        (taken.showResult ? (
          <ConversationResultPanel
            node={node}
            result={conversationResult(taken.run)}
            wasDone={taken.wasDone ?? false}
            onAgain={() => startAgain('answer')}
          />
        ) : (
          <>
            {/* Without the recording, the text is what the items are about. */}
            {!taken.listening && <TextPanel lines={content.lines} />}
            {taken.continued && (
              <p className="round-continued">
                {strings.continuedConversation}{' '}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => startAgain(taken.listening ? 'listen' : 'answer')}
                >
                  {strings.conversationStartAgain}
                </button>
              </p>
            )}
            <ConversationItems
              key={taken.timesStarted}
              nodeId={node.id}
              run={taken.run}
              lines={content.lines}
              germanAnswers={LEVELS_WITH_GERMAN_ITEMS.includes(node.level)}
              focusOnStart={taken.focusItems}
              onAnswer={answer}
              onFinish={() => setTaken({ ...taken, showResult: true })}
            />
          </>
        ))}

      {open === 'read' && <ReadStep nodeId={node.id} content={content} />}

      {open === 'speak' && <SpeakStep content={content} listening={taken.listening} />}
    </PlaybackSpeed>
  )
}

/** The lines of a conversation as plain text: each with its speaker's name. German, so left to right on every page. */
interface ConversationTextProps {
  lines: readonly ConversationLine[]
  labelledBy: string
  /** The place of the line at which the recording stands, counted from 0: that line is marked. */
  heard?: number | undefined
}

function ConversationText({ lines, labelledBy, heard }: ConversationTextProps) {
  return (
    // Left to right as a whole, so each speaker stays at the start of the line.
    <ol className="conversation-text" dir="ltr" aria-labelledby={labelledBy}>
      {lines.map((line, index) => (
        <li key={index} aria-current={index === heard ? 'true' : undefined}>
          <SpokenLine line={line} />
        </li>
      ))}
    </ol>
  )
}

/** The text of the conversation as a panel of its own: what the items are about when the learner does not listen. */
function TextPanel({ lines }: { lines: readonly ConversationLine[] }) {
  const { strings } = useLanguage()
  const id = useId()
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id} className="panel-heading">
        {strings.transcript}
      </h2>
      <ConversationText lines={lines} labelledBy={id} />
    </section>
  )
}

interface ListenStepProps {
  lines: readonly ConversationLine[]
  textShown: boolean
  onShowText: (shown: boolean) => void
  /** The learner has listened and goes on to the items. */
  onGoOn: () => void
}

/**
 * The first step: the whole conversation as one recording, each line in its
 * speaker's voice, as often as the learner likes, and from any line they
 * like (`RecordingByLines.tsx`). The text is hidden until the learner asks
 * for it; shown, the line at which the recording stands is marked in it.
 */
function ListenStep({ lines, textShown, onShowText, onGoOn }: ListenStepProps) {
  const { strings } = useLanguage()
  const id = useId()
  const recording = useSound()
  return (
    <>
      <section className="panel" aria-labelledby={id}>
        <h2 id={id} className="panel-heading">
          {strings.conversationSteps.listen}
        </h2>
        <RecordingByLines lines={lines} sound={recording} />
        <p className="secondary recording-note">{strings.conversationTextHidden}</p>
        <button
          type="button"
          className="text-button"
          aria-expanded={textShown}
          aria-controls={`${id}-text`}
          onClick={() => onShowText(!textShown)}
        >
          {textShown ? strings.hideText : strings.showText}
        </button>
        {/* Always there, so that the button names what it opens. */}
        <div id={`${id}-text`}>
          {textShown && (
            <section aria-labelledby={`${id}-text-heading`}>
              <h3 id={`${id}-text-heading`} className="cap">
                {strings.transcript}
              </h3>
              <ConversationText lines={lines} labelledBy={`${id}-text-heading`} heard={recording.place} />
            </section>
          )}
        </div>
      </section>
      <div className="action-bar">
        <button type="button" className="btn btn-main" onClick={onGoOn}>
          {strings.toTheQuestions}
        </button>
      </div>
    </>
  )
}

interface ConversationItemsProps {
  nodeId: string
  /** The items as they stand. `onAnswer` asks for their next state. */
  run: ConversationRun
  /** The lines of the conversation: the feedback shows the one that decides the item. */
  lines: readonly ConversationLine[]
  /** The answers to a statement are the exam's German words (B1); else they are in the learner's language. */
  germanAnswers: boolean
  /** Moves the keyboard and a screen reader to the first item. */
  focusOnStart: boolean
  /** Called with the answer to the item that is asked now. The owner gives back the run after it. */
  onAnswer: (answer: ConversationAnswer | undefined) => void
  /** Called once, when the learner has read the feedback to the last answer and asks for the result. */
  onFinish: () => void
}

/**
 * The items of a conversation while they are answered, one per screen, as a
 * round shows its questions (`RoundRun.tsx`): a segmented progress bar, the
 * item in a panel, and one main button. The button checks the answer; the
 * feedback then stands under the item until the learner goes on.
 *
 * It only keeps the answer being given and whether the feedback to the last
 * answer is still on screen. Mount it with a new `key` for a new go.
 */
function ConversationItems({
  nodeId,
  run,
  lines,
  germanAnswers,
  focusOnStart,
  onAnswer,
  onFinish,
}: ConversationItemsProps) {
  const { language, strings } = useLanguage()
  /** The answer being given to the item on screen. */
  const [draft, setDraft] = useState<ConversationAnswer | undefined>(undefined)
  /** How many answers the learner has gone on from. One more than that has its feedback on screen. */
  const [seen, setSeen] = useState(run.answered.length)

  const checked = run.answered.length > seen ? run.answered.at(-1) : undefined
  // The item on screen: the one whose answer was just checked, while its feedback is read, or the one asked now.
  const onScreen = checked ? conversationItemAnswered(run) : conversationItem(run)
  const ended = conversationEnded(run)

  // A new item takes the place of the old one: take the keyboard and a screen reader to it.
  const heading = useRef<HTMLHeadingElement>(null)
  const focusedAt = useRef(focusOnStart ? -1 : seen)
  useEffect(() => {
    if (focusedAt.current === seen) return
    focusedAt.current = seen
    heading.current?.focus()
  }, [seen])

  // The feedback appears under the item: bring it into view, and put the keyboard on the button
  // that goes on. The answers of the item are switched off by then, so the focus cannot stay there.
  const feedback = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const isChecked = checked !== undefined
  useEffect(() => {
    if (!isChecked) return
    button.current?.focus({ preventScroll: true })
    feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [isChecked])

  if (!onScreen) return null
  const { place, item } = onScreen
  const reported = { id: item.id, prompt: plainPrompt(item.prompt) }

  return (
    <>
      <div className="test-progress">
        <div className="segments" aria-hidden="true">
          {run.items.map((_, index) => (
            <span
              key={index}
              className={index === place ? 'segment-current' : run.queue.includes(index) ? '' : 'segment-done'}
            />
          ))}
        </div>
        <h2 ref={heading} tabIndex={-1}>
          {strings.questionOf(place + 1, run.items.length)}
          {onScreen.again && (
            <>
              {' '}
              <span className="asked-again">{strings.askedAgain}</span>
            </>
          )}
        </h2>
      </div>

      {/* A form, so that Enter checks the answer as the button does. */}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!checked) {
            if (draft !== undefined) onAnswer(draft)
          } else if (ended) {
            onFinish()
          } else {
            setDraft(undefined)
            setSeen(run.answered.length)
          }
        }}
        // A key held down must not go on from the feedback before it was read.
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.repeat) event.preventDefault()
        }}
      >
        <section className="panel question">
          {/* Once checked, the answer stands as it was given and cannot be changed. */}
          <fieldset className="question-lock" disabled={isChecked}>
            <ItemView
              key={seen}
              item={item}
              germanAnswers={germanAnswers}
              answer={checked ? checked.answer : draft}
              onAnswer={setDraft}
            />
          </fieldset>
          {!checked && <ReportProblem nodeId={nodeId} question={reported} />}
        </section>

        <div ref={feedback} className={checked ? 'panel feedback' : undefined}>
          {/* Always on the page, so that a screen reader announces the feedback when it arrives. */}
          <div role="status">
            {checked && (
              <>
                <p className="feedback-verdict">
                  <span className={checked.correct ? 'verdict verdict-right' : 'verdict verdict-wrong'}>
                    {checked.correct ? strings.answerIsRight : strings.answerIsWrong}
                  </span>
                </p>
                <dl>
                  {!checked.correct && (
                    <div className="answer-given">
                      <dt>{strings.yourAnswer}</dt>
                      <dd>
                        <ItemAnswer item={item} answer={checked.answer} germanAnswers={germanAnswers} />
                      </dd>
                    </div>
                  )}
                  <div className="answer-right">
                    <dt>{strings.rightAnswer}</dt>
                    <dd>
                      <ItemAnswer item={item} answer={item.answer} germanAnswers={germanAnswers} />
                    </dd>
                  </div>
                </dl>
                <p className="feedback-reason">
                  <RichText parts={item.explanation[language]} prose />
                </p>
                <DecidingLine line={lines[item.line]} />
              </>
            )}
          </div>
          {/* The link is not part of what is announced. */}
          {checked && <ReportProblem nodeId={nodeId} question={reported} />}
        </div>

        <div className="action-bar">
          <button ref={button} type="submit" className="btn btn-main" disabled={!checked && draft === undefined}>
            {!checked ? strings.check : ended ? strings.seeResult : strings.next}
          </button>
        </div>
      </form>
    </>
  )
}

/** The line of the conversation that decides an item, with its play button: where the learner misheard. */
function DecidingLine({ line }: { line: ConversationLine | undefined }) {
  const { strings } = useLanguage()
  if (!line) return null
  return (
    <div className="deciding-line">
      <p className="feedback-note">{strings.conversationDecidingLine}</p>
      <p className="feedback-heard conversation-line">
        <PlayButton audio={line.audio} />
        <SpokenLine line={line} />
      </p>
    </div>
  )
}

interface ItemViewProps {
  item: ConversationItem
  germanAnswers: boolean
  /** What the learner has chosen so far. */
  answer: ConversationAnswer | undefined
  onAnswer: (answer: ConversationAnswer) => void
}

/**
 * One item, ready to be answered: a statement with its two answers side by
 * side, or a question with its three options. Its text is the learner's
 * language in A1 and A2 and German in B1, as the content gives it.
 */
function ItemView({ item, germanAnswers, answer, onAnswer }: ItemViewProps) {
  const { language, strings } = useLanguage()
  const options: Array<{ value: ConversationAnswer; label: ReactNode }> =
    item.type === 'multiple-choice'
      ? item.options.map((option, place) => ({ value: place, label: <RichText parts={option[language]} /> }))
      : [true, false].map((value) => ({
          value,
          label: <ItemAnswer item={item} answer={value} germanAnswers={germanAnswers} />,
        }))
  return (
    <Choices
      instruction={strings.conversationInstructions[item.type]}
      sentence={<RichText parts={item.prompt[language]} />}
      sentenceIsGerman={false}
      options={options}
      chosen={answer}
      onChoose={onAnswer}
      sideBySide={item.type === 'richtig-falsch'}
    />
  )
}

interface ItemAnswerProps {
  item: ConversationItem
  answer: ConversationAnswer | undefined
  germanAnswers: boolean
}

/**
 * An answer to an item, as the item offers it and as its feedback quotes it:
 * the option of a choice, or "right" or "wrong" for a statement. In B1 these
 * two are "Richtig" and "Falsch", as on the exam's answer sheet.
 */
function ItemAnswer({ item, answer, germanAnswers }: ItemAnswerProps) {
  const { language, strings } = useLanguage()
  if (answer === undefined) return strings.noAnswer
  if (item.type === 'multiple-choice') {
    const option = typeof answer === 'number' ? item.options[answer] : undefined
    return option ? <RichText parts={option[language]} /> : strings.noAnswer
  }
  if (germanAnswers)
    return <German>{answer === true ? strings.examAnswers.richtig : strings.examAnswers.falsch}</German>
  return answer === true ? strings.right : strings.wrong
}

/** The text of an item as a report of a problem names it: plain, in each language. */
function plainPrompt(prompt: Localised<RichTextParts>): Localised {
  return { en: textOf(prompt.en), fa: textOf(prompt.fa), de: textOf(prompt.de) }
}

interface ConversationResultPanelProps {
  node: NodeSummary
  /** The result of the items, which have ended: every one was answered right. */
  result: ConversationResult
  /** The conversation was done before these items. */
  wasDone: boolean
  onAgain: () => void
}

/**
 * The result of a conversation: its first-try score as a big number, that
 * the conversation is done, the "you can now" line of its chapter, and two
 * buttons. The items only end with every one answered right, so the
 * conversation is done whatever the score.
 */
function ConversationResultPanel({ node, result, wasDone, onAgain }: ConversationResultPanelProps) {
  const { strings } = useLanguage()
  // The learner may have un-marked the conversation since: then it is not done, whatever its items did.
  const done = isDone(useProgress(), node.id)

  // The result takes the place of the last item: take the keyboard and a screen reader to it.
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])

  return (
    <section className="panel result" aria-labelledby="result-heading">
      <h2 id="result-heading" ref={title} tabIndex={-1} className="cap">
        {strings.conversationFinished}
      </h2>
      <p className="score">
        <span className="big-number">{strings.number(result.rightAtFirstTry)}</span>{' '}
        <span className="secondary">{strings.ofTotalRightAtFirstTry(result.total)}</span>
      </p>
      {done && (
        <div className="message">
          <p>{wasDone ? strings.topicStaysDone : strings.topicNowDone}</p>
        </div>
      )}
      <ChapterOfConversation nodeId={node.id} />
      <div className="result-actions">
        <Link to={treeAddressOf(node)} className="btn btn-main">
          {strings.allTopics}
        </Link>
        <button type="button" className="btn btn-quiet" onClick={onAgain}>
          {strings.conversationAgain}
        </button>
      </div>
    </section>
  )
}
