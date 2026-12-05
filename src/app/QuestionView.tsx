/**
 * How each question type looks: while it is answered (`QuestionView`) and
 * when its answer is quoted in a result (`AnswerText`). A new question type
 * gets one case in each; nothing else in the test screens knows the types.
 */
import { type ReactNode, useId } from 'react'
import type { Spoken } from '../content-model/audio.ts'
import {
  type Example,
  type Language,
  type Localised,
  type Question,
  SELF_MARKS,
  type SelfMark,
  type WordForMeaningQuestion,
} from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import type { Answer } from '../learning-engine/index.ts'
import { FindError, wordsOf } from './FindError.tsx'
import { German } from './German.tsx'
import { Matching, partnersIn } from './Matching.tsx'
import { ListenButton } from './PlayButton.tsx'
import { SayItInGerman, SentenceToSay } from './SayItInGerman.tsx'
import { TypedAnswer } from './TypedAnswer.tsx'
import { sentenceOf, WordOrder } from './WordOrder.tsx'

interface QuestionViewProps {
  question: Question
  /** What the learner has given so far. */
  answer: Answer | undefined
  /** Called with every change. Undefined takes the answer back: the question is unanswered again. */
  onAnswer: (answer: Answer | undefined) => void
  /**
   * Called with an answer that is final as it is given and needs no check:
   * the learner's own mark of a "say it in German" question. Left out, such
   * an answer comes through `onAnswer` like any other.
   */
  onGive?: (answer: Answer) => void
}

/** One question, ready to be answered. */
export function QuestionView({ question, answer, onAnswer, onGive = onAnswer }: QuestionViewProps) {
  const { strings } = useLanguage()
  const instruction = strings.instructions[question.type]

  switch (question.type) {
    case 'multiple-choice':
      return (
        <Choices
          instruction={instruction}
          sentence={question.prompt}
          options={question.options.map((option) => ({ value: option, label: <German>{option}</German> }))}
          chosen={answer}
          onChoose={onAnswer}
        />
      )
    case 'gap-fill':
      return (
        <Choices
          instruction={instruction}
          sentence={<GapSentence gap={question.gap} filled={answer} />}
          options={question.options.map((option) => ({ value: option, label: <German>{option}</German> }))}
          chosen={answer}
          onChoose={onAnswer}
        />
      )
    case 'true-false':
      return (
        <Choices
          instruction={instruction}
          sentence={question.prompt}
          options={[
            { value: true, label: strings.sentenceCorrect },
            { value: false, label: strings.sentenceNotCorrect },
          ]}
          chosen={answer}
          onChoose={onAnswer}
        />
      )
    case 'typed-answer':
      return (
        <TypedAnswer
          instruction={instruction}
          sentence={question.prompt}
          text={typeof answer === 'string' ? answer : ''}
          onType={(text) => onAnswer(typedText(text))}
        />
      )
    case 'typed-gap-fill':
      return (
        <TypedAnswer
          instruction={instruction}
          sentence={<GapSentence gap={question.gap} filled={answer} />}
          text={typeof answer === 'string' ? answer : ''}
          onType={(text) => onAnswer(typedText(text))}
        />
      )
    case 'meaning-of-word':
      return (
        <Choices
          instruction={instruction}
          sentence={question.prompt}
          // An option is named by its word, so the answer stays the same when the language changes.
          options={question.options.map((option) => ({ value: option.word, label: <Meaning of={option.meaning} /> }))}
          chosen={answer}
          onChoose={onAnswer}
        />
      )
    case 'hear-a-word':
      return (
        <Choices
          instruction={instruction}
          heard={question.audio}
          options={question.options.map((option) => ({ value: option.word, label: <Meaning of={option.meaning} /> }))}
          chosen={answer}
          onChoose={onAnswer}
        />
      )
    case 'hear-and-choose':
      return (
        <Choices
          instruction={instruction}
          heard={question.audio}
          // An option is named by its German sentence, which is not shown: the learner reads its meaning.
          options={question.options.map((option) => ({ value: option.de, label: <SentenceMeaning of={option} /> }))}
          chosen={answer}
          onChoose={onAnswer}
        />
      )
    case 'word-for-meaning':
      return (
        <TypedAnswer
          instruction={instruction}
          sentence={<MeaningAsked question={question} />}
          sentenceIsGerman={false}
          text={typeof answer === 'string' ? answer : ''}
          onType={(text) => onAnswer(typedText(text))}
        />
      )
    case 'hear-and-type':
      return (
        <TypedAnswer
          instruction={instruction}
          heard={question.audio}
          text={typeof answer === 'string' ? answer : ''}
          onType={(text) => onAnswer(typedText(text))}
        />
      )
    case 'say-it-in-german':
      return <SayItInGerman question={question} instruction={instruction} answer={answer} onMark={onGive} />
    case 'find-error':
      return <FindError question={question} instruction={instruction} answer={answer} onAnswer={onAnswer} />
    case 'word-order':
      return <WordOrder question={question} instruction={instruction} answer={answer} onAnswer={onAnswer} />
    case 'matching':
      return <Matching question={question} instruction={instruction} answer={answer} onAnswer={onAnswer} />
    case 'richtig-falsch':
    case 'ja-nein':
      return (
        <Choices
          instruction={instruction}
          sentence={question.prompt}
          options={[true, false].map((value) => ({
            value,
            label: <ExamAnswer type={question.type} answer={value} />,
          }))}
          chosen={answer}
          onChoose={onAnswer}
          sideBySide
        />
      )
    case 'which-text':
    case 'who-says':
      return (
        <Choices
          instruction={instruction}
          sentence={question.prompt}
          // A letter of a text, "0", or a speaker's name: German, as on the exam's answer sheet.
          options={question.options.map((option) => ({ value: option, label: <German>{option}</German> }))}
          chosen={answer}
          onChoose={onAnswer}
          // Letters stand side by side; names, which may be long, one under the other.
          sideBySide={question.type === 'which-text'}
        />
      )
  }
}

/**
 * What a word means, for the learner who reads this page: the meaning in
 * English or Persian, or the German definition for a learner who reads in
 * German.
 */
export function Meaning({ of }: { of: Localised }) {
  const { language } = useLanguage()
  return language === 'de' ? <German>{of.de}</German> : <bdi>{of[language]}</bdi>
}

/**
 * What a sentence means, for the learner who reads this page. Simple German
 * has no translation, and asks no question that offers one; where such a
 * question is still on the page after the language was changed, the sentence
 * itself stands for its meaning.
 */
function SentenceMeaning({ of }: { of: Example }) {
  const { language } = useLanguage()
  return language === 'de' ? <German>{of.de}</German> : <bdi>{of[language]}</bdi>
}

/**
 * The meaning whose word is asked for, with the kind of word beside it: a
 * noun, a verb, "what you say". So *der Dank*, *danke* and *danken*, which
 * mean nearly the same, can be told apart without guessing.
 */
function MeaningAsked({ question }: { question: WordForMeaningQuestion }) {
  const { strings } = useLanguage()
  return (
    <>
      <Meaning of={question.prompt} /> <span className="word-kind">{strings.wordKinds[question.class]}</span>
    </>
  )
}

/**
 * What a question asks about, as a result quotes it: German, or what the
 * learner read in their own language: for a word asked for in German its
 * meaning and its kind, for a sentence to say in German its translation.
 */
export function QuestionPrompt({ question, className }: { question: Question; className?: string }) {
  if (question.type === 'say-it-in-german') {
    return (
      <span className={className}>
        <SentenceToSay question={question} />
      </span>
    )
  }
  if (question.type !== 'word-for-meaning') return <German className={className}>{question.prompt}</German>
  return (
    <span className={className}>
      <MeaningAsked question={question} />
    </span>
  )
}

/** The same as plain text, in one language. */
export function promptText(question: Pick<Question, 'prompt'>, language: Language): string {
  return typeof question.prompt === 'string' ? question.prompt : question.prompt[language]
}

/** "Richtig" or "Falsch", "Ja" or "Nein", as the exam's answer sheet has it: German in every language. */
function ExamAnswer({ type, answer }: { type: 'richtig-falsch' | 'ja-nein'; answer: boolean }) {
  const { examAnswers } = useLanguage().strings
  if (type === 'ja-nein') return <German>{answer ? examAnswers.ja : examAnswers.nein}</German>
  return <German>{answer ? examAnswers.richtig : examAnswers.falsch}</German>
}

/** Whether an answer is a mark that a learner gives their own sentence. */
export function isSelfMark(answer: Answer | undefined): answer is SelfMark {
  return (SELF_MARKS as readonly unknown[]).includes(answer)
}

/** What a field holds, as an answer. A field with nothing but spaces in it is no answer yet. */
function typedText(text: string): Answer | undefined {
  return text.trim() === '' ? undefined : text
}

/** A sentence with one gap: a line while the gap is empty, then the chosen or typed form on the line. */
function GapSentence({ gap, filled }: { gap: { before: string; after: string }; filled: Answer | undefined }) {
  const { strings } = useLanguage()
  return (
    <>
      {gap.before}
      <span className={typeof filled === 'string' ? 'gap gap-filled' : 'gap'}>
        {typeof filled === 'string' ? filled : <span className="visually-hidden">{strings.gap}</span>}
      </span>
      {gap.after}
    </>
  )
}

/** An answer to a question, as a result quotes it. */
export function AnswerText({ question, answer }: { question: Question; answer: Answer | undefined }) {
  const { strings } = useLanguage()
  if (answer === undefined) return strings.noAnswer

  switch (question.type) {
    case 'multiple-choice':
    case 'gap-fill':
    case 'typed-answer':
    case 'typed-gap-fill':
    case 'word-for-meaning':
    case 'hear-and-type':
      return <German>{String(answer)}</German>
    case 'say-it-in-german':
      // The learner's answer is their own mark; the right answer is the German sentence.
      return isSelfMark(answer) ? strings.selfMarks[answer] : <German>{String(answer)}</German>
    case 'true-false':
      return answer === true ? strings.sentenceCorrect : strings.sentenceNotCorrect
    case 'meaning-of-word':
    case 'hear-a-word': {
      // The answer names a word of the node; the learner chose, and reads, its meaning.
      const chosen = question.options.find((option) => option.word === answer)
      return chosen ? <Meaning of={chosen.meaning} /> : strings.noAnswer
    }
    case 'hear-and-choose': {
      // The answer names an example of the node by its German; the learner chose, and reads, its meaning.
      const chosen = question.options.find((option) => option.de === answer)
      return chosen ? <SentenceMeaning of={chosen} /> : strings.noAnswer
    }
    case 'find-error':
      return <German>{(typeof answer === 'number' && wordsOf(question)[answer]) || strings.noAnswer}</German>
    case 'word-order':
      return <German>{sentenceOf(question, answer)}</German>
    case 'matching': {
      // Left to right as a whole, so that each arrow points from an item to its partner.
      const partners = partnersIn(question, answer)
      return (
        <German>
          {question.left.map((item, index) => `${item} → ${partners[index] ?? strings.noAnswer}`).join(', ')}
        </German>
      )
    }
    case 'richtig-falsch':
    case 'ja-nein':
      return <ExamAnswer type={question.type} answer={answer === true} />
    case 'which-text':
    case 'who-says':
      return <German>{String(answer)}</German>
  }
}

interface ChoicesProps {
  /** What to do, in the learner's language. */
  instruction: string
  /** The German the question is about, where the learner reads it. */
  sentence?: ReactNode
  /** The German the question is about, where the learner hears it: its recording, behind a button. It is not shown. */
  heard?: Spoken
  options: Array<{ value: Answer; label: ReactNode }>
  chosen: Answer | undefined
  onChoose: (value: Answer) => void
  /** Two short answers stand next to each other, as on an answer sheet. */
  sideBySide?: boolean
}

/** A German sentence, read or heard, and a short list of answers, one of which is chosen. */
function Choices({ instruction, sentence, heard, options, chosen, onChoose, sideBySide = false }: ChoicesProps) {
  const id = useId()
  return (
    <div role="radiogroup" aria-labelledby={heard ? `${id}-instruction` : `${id}-instruction ${id}-sentence`}>
      <p id={`${id}-instruction`} className="question-instruction">
        {instruction}
      </p>
      {heard ? (
        <p className="question-heard">
          <ListenButton audio={heard} />
        </p>
      ) : (
        <p id={`${id}-sentence`} className="question-sentence">
          <German>{sentence}</German>
        </p>
      )}
      <div className={sideBySide ? 'options options-side-by-side' : 'options'}>
        {options.map((option, index) => (
          <label key={index} className="option">
            <input type="radio" name={id} checked={option.value === chosen} onChange={() => onChoose(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}
