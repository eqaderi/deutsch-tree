import {
  type Language,
  type Localised,
  MADE_QUESTIONS,
  type MadeQuestion,
  type Question,
} from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { promptText } from './QuestionView.tsx'

/**
 * What a report says about a question: its id inside the node and its
 * prompt: German, or for a word asked for in German its meaning in each
 * language. An item of a practice task is named with its task: "t1/i3".
 * A made question also gives its type, which says what it was made from, and
 * one made from a line of a conversation the place of that line, from 0.
 */
export interface ReportedQuestion {
  id: string
  prompt: string | Localised
  type?: Question['type']
  line?: number
}

const NEW_ISSUE = 'https://github.com/eqaderi/deutsch-tree/issues/new'

/**
 * What a made question was made from, and what kind of question it is, as a
 * report names them: a made question is no question of the node's file, so
 * a maintainer finds it by the example or the word, and a question of the
 * check of a conversation by its line, which is counted from 1 as an item of
 * the conversation counts it. Undefined for a written question.
 */
function madeFrom(question: ReportedQuestion): { source: 'Example' | 'Word'; kind: string; line?: number } | undefined {
  const made =
    question.type !== undefined && question.type in MADE_QUESTIONS ? (question.type as MadeQuestion['type']) : undefined
  if (!made) return undefined
  const { heard, madeFrom: from } = MADE_QUESTIONS[made]
  return {
    source: from === 'word' ? 'Word' : 'Example',
    // The one made question that is not heard is the sentence to say in German.
    kind: heard ? 'listening question' : '“say it in German” question',
    ...(question.line === undefined ? {} : { line: question.line + 1 }),
  }
}

/**
 * The lines of a report that say what a made question was made from, and
 * the title of the report. A line of a conversation is named as the report
 * of the line itself names it (`reportLineUrl`): "Line: 4".
 */
function reportOfMade(made: NonNullable<ReturnType<typeof madeFrom>>, nodeId: string, prompt: string) {
  if (made.line !== undefined) {
    return {
      lines: [`A ${made.kind}, made from this line of the conversation`, `Line: ${made.line}`, `German: ${prompt}`],
      title: `Problem with the ${made.kind} about line ${made.line} of ${nodeId}`,
    }
  }
  return {
    lines: [`A ${made.kind}, made from this ${made.source.toLowerCase()} of the topic`, `${made.source}: ${prompt}`],
    title: `Problem with the ${made.kind} about “${prompt}” of ${nodeId}`,
  }
}

/**
 * The address of a new issue in the project, pre-filled so that it names the
 * node and the question; for a made question, the node and the example or
 * the word it was made from, or the conversation and its line. The text is
 * English in every language: it is written for the maintainers, and the
 * learner adds to it in any language.
 */
export function reportProblemUrl(nodeId: string, question: ReportedQuestion, language: Language): string {
  const prompt = promptText(question, language)
  const from = madeFrom(question)
  const made = from && reportOfMade(from, nodeId, prompt)
  const body = [
    `Topic: ${nodeId}`,
    `Question: ${question.id}`,
    ...(made ? made.lines : [`Prompt: ${prompt}`]),
    `Language of the page: ${language}`,
    '',
    'What is wrong with this question?',
    '',
    '',
  ].join('\n')
  const title = made ? made.title : `Problem with question ${question.id} of ${nodeId}`
  const fields = new URLSearchParams({ title, body })
  return `${NEW_ISSUE}?${fields}`
}

/**
 * The "report a problem" link of one question. It is a plain link that opens
 * in a new tab when the learner follows it; the app itself sends nothing.
 */
export function ReportProblem({ nodeId, question }: { nodeId: string; question: ReportedQuestion }) {
  const { language, strings } = useLanguage()
  return (
    <a className="report" href={reportProblemUrl(nodeId, question, language)} target="_blank" rel="noopener noreferrer">
      {strings.reportProblem}
    </a>
  )
}

/** What a report says about a line of a conversation: its place in the talk, who says it, and its German. */
export interface ReportedLine {
  /** The place of the line in the conversation, from 1, as the node file counts its lines. */
  place: number
  speaker: string
  de: string
}

/**
 * The address of a new issue about one line of a conversation, pre-filled so
 * that it names the conversation and the line. English in every language,
 * like the report of a question.
 */
export function reportLineUrl(nodeId: string, line: ReportedLine, language: Language): string {
  const body = [
    `Topic: ${nodeId}`,
    `Line: ${line.place}`,
    `${line.speaker}: ${line.de}`,
    `Language of the page: ${language}`,
    '',
    'What is wrong with this line?',
    '',
    '',
  ].join('\n')
  const fields = new URLSearchParams({ title: `Problem with line ${line.place} of ${nodeId}`, body })
  return `${NEW_ISSUE}?${fields}`
}

/** The "report a problem" link of one line of a conversation: the same plain link as a question has. */
export function ReportLine({ nodeId, line }: { nodeId: string; line: ReportedLine }) {
  const { language, strings } = useLanguage()
  return (
    <a className="report" href={reportLineUrl(nodeId, line, language)} target="_blank" rel="noopener noreferrer">
      {strings.reportProblem}
    </a>
  )
}
