/**
 * Helpers for journeys that take a node's test (a round) or a level's
 * checkpoint. Both check each answer at once: the learner answers, presses
 * "Check", reads the feedback and goes on with "Next", and after the last
 * answer with "See the result". A round asks a missed question again until
 * it is answered right; a checkpoint asks each question once.
 *
 * The answer key comes from the fixture node files, read here on their own;
 * the app only ever gets the compiled bundle. Which question is on screen is
 * told by its "report a problem" link, which names the node and the question.
 * The made questions (the listening questions, and a sentence to say in
 * German) are made by the content pipeline, so their key is what the
 * pipeline makes of the fixture content.
 */
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { Locator, Page } from '@playwright/test'
import { parse } from 'yaml'
import type { Spoken } from '../../src/content-model/audio.ts'
import {
  type ContentBundle,
  type Language,
  type MadeQuestion,
  nodeFileSchema,
  type RichText,
} from '../../src/content-model/index.ts'
import { matchPart } from '../../src/content-model/rich-text.ts'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { vocabularyQuestions } from '../../src/content-pipeline/vocabulary.ts'
import { expect } from './test.ts'

interface FixtureQuestionBase {
  /** The fixture node the question belongs to. */
  node: string
  id: string
  explanation: { en: string; fa: string; de: string }
}

/** A question of a fixture node, as its node file states it. */
export type FixtureQuestion = FixtureQuestionBase &
  (
    | { type: 'multiple-choice' | 'gap-fill'; prompt: string; options: string[]; answer: string }
    | { type: 'true-false'; prompt: string; answer: boolean }
    // Answered by typing: `answers` is every accepted answer.
    | { type: 'typed-answer' | 'typed-gap-fill'; prompt: string; answers: string[] }
    | { type: 'find-error'; prompt: string; answer: string }
    // Every right order of the pieces; the first is the one a result shows.
    | { type: 'word-order'; answers: string[][]; end?: string }
    | { type: 'matching'; answer: Array<[item: string, partner: string]> }
    // Made from the words of a vocabulary node: from German (choose the meaning) and into German (type the word).
    | {
        type: 'meaning-of-word'
        word: string
        prompt: string
        options: Array<{ word: string; meaning: Record<Language, string> }>
        answer: string
      }
    | { type: 'word-for-meaning'; word: string; prompt: Record<Language, string>; answers: string[] }
    // Listening, made by the pipeline: a word of a vocabulary node is heard, and its meaning chosen.
    | {
        type: 'hear-a-word'
        word: string
        /** The word as it is said. It is not on the page until the answer is checked. */
        prompt: string
        audio: Spoken
        options: Array<{ word: string; meaning: Record<Language, string> }>
        answer: string
      }
    // Listening, made by the pipeline: an example is heard, and its meaning chosen among those of four examples.
    | {
        type: 'hear-and-choose'
        /** The German sentence. It is not on the page until the answer is checked. */
        prompt: string
        audio: Spoken
        options: Array<{ de: string; en: string; fa: string }>
        /** The German of the right option. */
        answer: string
      }
    // Listening, made by the pipeline: a short example is heard and typed. The prompt is the sentence, and the answer.
    | { type: 'hear-and-type'; prompt: string; audio: Spoken }
    // Made by the pipeline: the translation of an example is read, the German (the prompt) said, and the answer marked.
    | { type: 'say-it-in-german'; prompt: string; audio: Spoken; meaning: { en: string; fa: string } }
  )

/** A listening question: the learner hears its German and does not read it. */
export type HeardFixtureQuestion = FixtureQuestionOf<'hear-a-word' | 'hear-and-choose' | 'hear-and-type'>

export function isHeard(question: FixtureQuestion): question is HeardFixtureQuestion {
  return question.type === 'hear-a-word' || question.type === 'hear-and-choose' || question.type === 'hear-and-type'
}

/** A question that the learner marks themselves: its marks are its buttons, and there is nothing to check. */
export function isMarkedByLearner(question: FixtureQuestion): question is FixtureQuestionOf<'say-it-in-german'> {
  return question.type === 'say-it-in-german'
}

export type FixtureQuestionOf<Type extends FixtureQuestion['type']> = Extract<FixtureQuestion, { type: Type }>

/** The fixture node whose pool is typed questions only. A round draws 15 of its 16. */
export const TYPED_NODE = 'grammar-010'
export const TYPED_ATTEMPT_SIZE = 15

/** What a test types as a wrong answer: no fixture question accepts it. */
export const WRONG_TEXT = 'falsch'

/** The words of the test screens in one language. English unless a journey says otherwise. */
export interface TestWords {
  /** The language of the page: a vocabulary question offers meanings in it. */
  language: Language
  questionOf: (place: number, total: number) => string
  /** Beside the number of a question that a round asks again. */
  askedAgain: string
  /** Checks the answer to the question on screen. */
  check: string
  /** Goes on from the feedback to the next question. */
  next: string
  /** Goes on from the feedback to the last answer. */
  seeResult: string
  /** Starts another round from the result of a round. */
  newRound: string
  /** Starts another checkpoint from the result of a checkpoint. */
  tryAgain: string
  /** The verdict of the feedback to a right and to a wrong answer. */
  answerIsRight: string
  answerIsWrong: string
  correct: string
  notCorrect: string
  /** Names the line on which a word ordering sentence is built. */
  yourSentence: string
  /** Names the pieces of a word ordering question. */
  wordsToPlace: string
  /** "Say it in German": the button that opens the German sentence, and the three marks. */
  showTheGerman: string
  hadIt: string
  almost: string
  notYet: string
}

export const ENGLISH: TestWords = {
  language: 'en',
  questionOf: (place, total) => `Question ${place} of ${total}`,
  askedAgain: 'Once more',
  check: 'Check',
  next: 'Next',
  seeResult: 'See the result',
  newRound: 'New round',
  tryAgain: 'Try again',
  answerIsRight: 'Your answer is right',
  answerIsWrong: 'Your answer is wrong',
  correct: 'Correct',
  notCorrect: 'Not correct',
  yourSentence: 'Your sentence',
  wordsToPlace: 'Words',
  showTheGerman: 'Show the German sentence',
  hadIt: 'I had it',
  almost: 'Almost',
  notYet: 'Not yet',
}

export const PERSIAN: TestWords = {
  language: 'fa',
  questionOf: (place, total) => `سؤال ${persianDigits(place)} از ${persianDigits(total)}`,
  askedAgain: 'دوباره',
  check: 'بررسی جواب',
  next: 'بعدی',
  seeResult: 'دیدن نتیجه',
  newRound: 'دور جدید',
  tryAgain: 'تلاش دوباره',
  answerIsRight: 'جواب شما درست است',
  answerIsWrong: 'جواب شما غلط است',
  correct: 'درست',
  notCorrect: 'غلط',
  yourSentence: 'جملهٔ شما',
  wordsToPlace: 'کلمه‌ها',
  showTheGerman: 'نمایش جملهٔ آلمانی',
  hadIt: 'درست گفتم',
  almost: 'تقریباً',
  notYet: 'هنوز نه',
}

/** The words of the test screens in simple German. */
export const GERMAN: TestWords = {
  language: 'de',
  questionOf: (place, total) => `Frage ${place} von ${total}`,
  askedAgain: 'Noch einmal',
  check: 'Prüfen',
  next: 'Weiter',
  seeResult: 'Zum Ergebnis',
  newRound: 'Neue Runde',
  tryAgain: 'Noch einmal versuchen',
  answerIsRight: 'Deine Antwort stimmt',
  answerIsWrong: 'Deine Antwort stimmt nicht',
  correct: 'Richtig',
  notCorrect: 'Falsch',
  yourSentence: 'Dein Satz',
  wordsToPlace: 'Wörter',
  showTheGerman: 'Deutschen Satz zeigen',
  hadIt: 'Das hatte ich',
  almost: 'Fast',
  notYet: 'Noch nicht',
}

function persianDigits(value: number): string {
  return String(value).replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)] ?? digit)
}

/** How many questions a round of the fixture node draws: the default of the node file format. */
export const ATTEMPT_SIZE = 10

/** The node whose test most journeys take: "Fixture verbs". */
export const FIXTURE_NODE = 'grammar-001'

/**
 * Every question of the fixture nodes, by node and question id
 * ("grammar-001/q1"). The pool of a vocabulary node is made from its words,
 * the same way the content pipeline makes it.
 */
export async function fixtureQuestions(): Promise<Map<string, FixtureQuestion>> {
  const folder = fileURLToPath(new URL('../fixtures/content/nodes/', import.meta.url))
  const questions = new Map<string, FixtureQuestion>()
  for (const file of await readdir(folder, { recursive: true })) {
    if (!file.endsWith('.yaml')) continue
    const node = parse(await readFile(`${folder}${file}`, 'utf8')) as { id: string; questions?: FixtureQuestion[] }
    for (const question of node.questions ?? []) {
      questions.set(`${node.id}/${question.id}`, { ...question, node: node.id })
    }
  }
  const vocabulary = fileURLToPath(new URL('../fixtures/content/nodes/vocabulary/', import.meta.url))
  for (const file of await readdir(vocabulary)) {
    const node = nodeFileSchema.parse(parse(await readFile(`${vocabulary}${file}`, 'utf8')))
    for (const question of vocabularyQuestions(node)) {
      if (question.type !== 'meaning-of-word' && question.type !== 'word-for-meaning') continue
      const explanation = {
        en: plain(question.explanation.en),
        fa: plain(question.explanation.fa),
        de: plain(question.explanation.de),
      }
      questions.set(`${node.id}/${question.id}`, { ...question, explanation, node: node.id })
    }
  }
  for (const { node, question } of await madeQuestions()) {
    const explanation = {
      en: plain(question.explanation.en),
      fa: plain(question.explanation.fa),
      de: plain(question.explanation.de),
    }
    questions.set(`${node}/${question.id}`, { ...question, explanation, node })
  }
  return questions
}

let compiled: Promise<ContentBundle> | undefined

/** The fixture content as the content pipeline compiles it, and as the site under test serves it. Compiled once. */
export function compiledFixture(): Promise<ContentBundle> {
  compiled ??= compileContent(fileURLToPath(new URL('../fixtures/content', import.meta.url))).then(({ bundle }) => {
    if (!bundle) throw new Error('the fixture content does not compile')
    return bundle
  })
  return compiled
}

/** The listening questions of the fixture nodes, as the content pipeline makes them. */
async function madeQuestions(): Promise<Array<{ node: string; question: MadeQuestion }>> {
  const { practice } = await compiledFixture()
  return practice.flatMap(({ node, questions }) => questions.map((question) => ({ node, question })))
}

/** Rich text as a fixture file writes it: German in asterisks, and a term in a term mark. */
function plain(parts: RichText): string {
  return parts
    .map((part) =>
      matchPart(part, {
        text: (text) => text,
        german: (de) => `*${de}*`,
        term: (term) => `[[${term.term}${term.text ? `|${plain(term.text)}` : ''}]]`,
      }),
    )
    .join('')
}

/** The pool of one fixture node, by question id. "Fixture verbs" unless a journey says otherwise. */
export async function fixturePool(nodeId = FIXTURE_NODE): Promise<Map<string, FixtureQuestion>> {
  const ofNode = [...(await fixtureQuestions()).values()].filter((question) => question.node === nodeId)
  return new Map(ofNode.map((question) => [question.id, question]))
}

/** The "report a problem" link of the question on screen, in any language. */
export function reportLink(scope: Page | Locator): Locator {
  return scope.locator('a[href*="/issues/new"]')
}

/** What the pre-filled issue behind a "report a problem" link says. */
export async function reportedIssue(link: Locator) {
  const address = new URL((await link.getAttribute('href')) ?? '')
  const title = address.searchParams.get('title') ?? ''
  const body = address.searchParams.get('body') ?? ''
  return {
    site: address.origin,
    path: address.pathname,
    title,
    body,
    node: /^Topic: (.+)$/m.exec(body)?.[1],
    question: /^Question: (.+)$/m.exec(body)?.[1],
    /** The line of a conversation that the report is about, counted from 1. */
    line: /^Line: (.+)$/m.exec(body)?.[1],
  }
}

/** The fixture question that is on screen now. */
export async function questionOnScreen(page: Page): Promise<FixtureQuestion> {
  const { node, question } = await reportedIssue(reportLink(page))
  const found = (await fixtureQuestions()).get(`${node}/${question}`)
  if (!found) throw new Error(`the question on screen (${question} of ${node}) is not in the fixture content`)
  return found
}

/** The German that a question puts in front of the learner: its sentence, its pieces or its items. */
export function germanShown(question: FixtureQuestion): string[] {
  if (question.type === 'word-order') return question.answers[0] ?? []
  if (question.type === 'matching') return question.answer.map(([item]) => item)
  // Into German, the learner reads a meaning: the German is what they type.
  if (question.type === 'word-for-meaning') return []
  // A listening question plays its German and does not show it.
  if (isHeard(question)) return []
  // The learner reads the sentence in their own language; the German comes when they open it.
  if (isMarkedByLearner(question)) return []
  return [question.prompt]
}

// ---------- answering ----------

/** The radio button that answers `question` right or wrong, for the types that are answered with one. */
export function choice(page: Page, question: FixtureQuestion, how: 'right' | 'wrong', words = ENGLISH): Locator {
  const radio = (name: string) => page.getByRole('radio', { name, exact: true })
  switch (question.type) {
    case 'true-false': {
      const saysCorrect = how === 'right' ? question.answer : !question.answer
      return radio(saysCorrect ? words.correct : words.notCorrect)
    }
    case 'multiple-choice':
    case 'gap-fill':
      return radio(how === 'right' ? question.answer : otherThan(question.answer, question.options))
    case 'meaning-of-word':
    case 'hear-a-word': {
      // Each option is the meaning of a word, in the language of the page.
      const meaning = (word: string) => question.options.find((option) => option.word === word)?.meaning[words.language]
      const others = question.options.map((option) => option.word)
      return radio(meaning(how === 'right' ? question.answer : otherThan(question.answer, others)) ?? '')
    }
    case 'hear-and-choose': {
      // Each option is the meaning of an example. Simple German has none, and is not asked this question.
      const language = words.language === 'de' ? 'en' : words.language
      const meaning = (de: string) => question.options.find((option) => option.de === de)?.[language]
      const others = question.options.map((option) => option.de)
      return radio(meaning(how === 'right' ? question.answer : otherThan(question.answer, others)) ?? '')
    }
    case 'find-error':
      // Every word of the sentence is a choice; the right one is the wrong word.
      return radio(how === 'right' ? question.answer : otherThan(question.answer, question.prompt.match(/\p{L}+/gu)))
    default:
      throw new Error(`a ${question.type} question is not answered with one radio button`)
  }
}

function otherThan(answer: string, offered: string[] | null | undefined): string {
  const other = offered?.find((candidate) => candidate !== answer)
  if (other === undefined) throw new Error(`nothing but "${answer}" to choose`)
  return other
}

/** The line on which a word ordering sentence is built, and the pieces it is built from. */
export function wordOrder(page: Page, words = ENGLISH) {
  const sentence = page.getByRole('group', { name: words.yourSentence, exact: true })
  const pieces = page.getByRole('group', { name: words.wordsToPlace, exact: true })
  return {
    sentence,
    /** The pieces placed so far, in their order. */
    placed: sentence.getByRole('button'),
    pieces,
    piece: (text: string) => pieces.getByRole('button', { name: text, exact: true }),
  }
}

/** The order in which a word ordering question is answered right or wrong. */
export function orderGiven(question: FixtureQuestionOf<'word-order'>, how: 'right' | 'wrong'): string[] {
  const [shown = []] = question.answers
  if (how === 'right') return shown
  const right = question.answers.map((order) => order.join('|'))
  const [first = '', ...rest] = shown
  // The first piece moved back by one place, then by two, and so on, until the order is a wrong one.
  for (let place = 1; place <= rest.length; place += 1) {
    const order = rest.toSpliced(place, 0, first)
    if (!right.includes(order.join('|'))) return order
  }
  throw new Error(`no wrong order found for ${question.id}`)
}

/** A word ordering sentence as the app writes it: a capital letter at the start, the closing mark at the end. */
export function sentenceOf(order: string[], end = '.'): string {
  const text = order.join(' ')
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}${end}`
}

/** The partner that each item of a matching question is given, right or wrong. */
export function partnersGiven(
  question: FixtureQuestionOf<'matching'>,
  how: 'right' | 'wrong',
): Array<[item: string, partner: string]> {
  const partners = question.answer.map(([, partner]) => partner)
  // Wrong: every item gets the partner of the next one.
  const given = how === 'right' ? partners : [...partners.slice(1), ...partners.slice(0, 1)]
  return question.answer.map(([item], index) => [item, given[index] ?? ''])
}

/** The list in which the partner of one item of a matching question is chosen. */
export function partnerOf(page: Page, item: string): Locator {
  return page.getByRole('combobox', { name: item, exact: true })
}

/** Whether the question on screen is answered by typing. */
export function isTyped(question: FixtureQuestion): question is FixtureQuestionOf<'typed-answer' | 'typed-gap-fill'> {
  return question.type === 'typed-answer' || question.type === 'typed-gap-fill'
}

/** The field a typed question is answered in. */
export function answerField(page: Page): Locator {
  return page.getByRole('textbox')
}

/** What `giveAnswer` types into the field of a typed question. */
function textGiven(question: FixtureQuestion, how: 'right' | 'wrong'): string {
  return how === 'right' ? rightAnswerText(question) : WRONG_TEXT
}

/** Answers the question on screen, right or wrong, the way a learner does: by choosing, typing, ordering or matching. */
export async function giveAnswer(
  page: Page,
  question: FixtureQuestion,
  how: 'right' | 'wrong',
  words = ENGLISH,
): Promise<void> {
  switch (question.type) {
    case 'typed-answer':
    case 'typed-gap-fill':
    case 'word-for-meaning':
    case 'hear-and-type':
      await answerField(page).fill(textGiven(question, how))
      return
    case 'say-it-in-german':
      // The learner opens the German sentence and marks their own answer: the mark is the answer, given at once.
      await showTheGerman(page, words).click()
      await selfMark(page, how === 'right' ? words.hadIt : words.notYet).click()
      return
    case 'word-order':
      for (const piece of orderGiven(question, how)) await wordOrder(page, words).piece(piece).click()
      return
    case 'matching':
      for (const [item, partner] of partnersGiven(question, how)) await partnerOf(page, item).selectOption(partner)
      return
    default:
      await choice(page, question, how, words).check()
  }
}

/** Expects the question on screen to show the answer that `giveAnswer` gave. */
export async function expectAnswerGiven(
  page: Page,
  question: FixtureQuestion,
  how: 'right' | 'wrong',
  words = ENGLISH,
): Promise<void> {
  switch (question.type) {
    case 'typed-answer':
    case 'typed-gap-fill':
    case 'word-for-meaning':
    case 'hear-and-type':
      await expect(answerField(page)).toHaveValue(textGiven(question, how))
      return
    case 'say-it-in-german':
      // The mark is the verdict of the feedback.
      await expect(feedback(page)).toContainText(how === 'right' ? words.hadIt : words.notYet)
      return
    case 'word-order': {
      const [first = '', ...rest] = orderGiven(question, how)
      await expect(wordOrder(page, words).placed).toHaveText([sentenceOf([first], ''), ...rest])
      return
    }
    case 'matching':
      for (const [item, partner] of partnersGiven(question, how)) {
        await expect(partnerOf(page, item)).toHaveValue(partner)
      }
      return
    default:
      await expect(choice(page, question, how, words)).toBeChecked()
  }
}

/** The right answer of a question, as the result shows it. */
export function rightAnswerText(question: FixtureQuestion, words = ENGLISH): string {
  switch (question.type) {
    case 'true-false':
      return question.answer ? words.correct : words.notCorrect
    case 'typed-answer':
    case 'typed-gap-fill':
    case 'word-for-meaning':
      // The first accepted answer is the one a result shows.
      return String(question.answers[0])
    case 'meaning-of-word':
    case 'hear-a-word':
      return question.options.find((option) => option.word === question.answer)?.meaning[words.language] ?? ''
    case 'hear-and-choose':
      return (
        question.options.find((option) => option.de === question.answer)?.[
          words.language === 'de' ? 'en' : words.language
        ] ?? ''
      )
    case 'hear-and-type':
    case 'say-it-in-german':
      // The German sentence itself.
      return question.prompt
    case 'word-order':
      return sentenceOf(orderGiven(question, 'right'), question.end)
    case 'matching':
      return question.answer.map(([item, partner]) => `${item} → ${partner}`).join(', ')
    default:
      return question.answer
  }
}

// ---------- a round, answer by answer ----------

/**
 * The feedback to the answer just checked: whether it was right, the right
 * answer and the reason. It is the status of the page, which a screen reader
 * announces; it is empty while a question waits for its answer.
 */
export function feedback(page: Page): Locator {
  return page.getByRole('main').getByRole('status')
}

/**
 * Everything the learner answers the question on screen with: what is chosen,
 * typed, placed or picked. Once the answer is checked, none of it can be
 * changed.
 */
export function answerControls(page: Page): Locator {
  return page.getByRole('main').locator('fieldset').first().locator('input, button, select')
}

/** Whether the round asks the question on screen again, because it was answered wrong before. */
export async function isAskedAgain(page: Page, words = ENGLISH): Promise<boolean> {
  const number = page.getByRole('main').getByRole('heading', { level: 2 }).first()
  return ((await number.textContent()) ?? '').includes(words.askedAgain)
}

/** The button that checks the answer to the question on screen. */
export function checkButton(page: Page, words = ENGLISH): Locator {
  return page.getByRole('button', { name: words.check, exact: true })
}

/** "Say it in German": the button that opens the German sentence. */
export function showTheGerman(page: Page, words = ENGLISH): Locator {
  return page.getByRole('button', { name: words.showTheGerman, exact: true })
}

/** "Say it in German": one of the three marks, by its name. They are there once the German sentence is open. */
export function selfMark(page: Page, name: string): Locator {
  return page.getByRole('main').locator('fieldset').getByRole('button', { name, exact: true })
}

/**
 * What tells that a question waits for its answer: the button that checks
 * it, or for a question that the learner marks themselves the button that
 * opens the German sentence.
 */
export function waitsForAnswer(page: Page, words = ENGLISH): Locator {
  return checkButton(page, words).or(showTheGerman(page, words))
}

/** Has the answer to the question on screen checked, and waits for its feedback. */
export async function checkAnswer(page: Page, words = ENGLISH): Promise<void> {
  await checkButton(page, words).click()
  await expect(feedback(page)).not.toBeEmpty()
}

/**
 * Goes on from the feedback: to the next question, which it waits for, or
 * after the last answer to the result. Says which of the two came.
 */
export async function goOn(page: Page, words = ENGLISH): Promise<'question' | 'result'> {
  const next = page.getByRole('button', { name: words.next, exact: true })
  const seeResult = page.getByRole('button', { name: words.seeResult, exact: true })
  await expect(next.or(seeResult)).toBeVisible()
  if (await seeResult.isVisible()) {
    await seeResult.click()
    await expect(seeResult).toHaveCount(0)
    return 'result'
  }
  await next.click()
  await expect(waitsForAnswer(page, words)).toBeVisible()
  return 'question'
}

/** Answers the question on screen right or wrong, has it checked and goes on. Says what came then. */
export async function answerAndGoOn(
  page: Page,
  question: FixtureQuestion,
  how: 'right' | 'wrong',
  words = ENGLISH,
): Promise<'question' | 'result'> {
  await giveAnswer(page, question, how, words)
  // The learner's own mark is the answer and its check in one.
  if (isMarkedByLearner(question)) await expect(feedback(page)).not.toBeEmpty()
  else await checkAnswer(page, words)
  return goOn(page, words)
}

interface TakeTestOptions {
  /** The place of the question on screen in its round: 1 unless the journey answered some itself. */
  from?: number
  words?: TestWords
  /** The node every question must come from; null for a checkpoint, which asks several nodes. */
  node?: string | null
  /** How a question that the round asks again is answered. Right, unless a journey says otherwise. */
  again?: (question: FixtureQuestion) => 'right' | 'wrong'
}

/**
 * Takes the rest of a round, or of a checkpoint, up to its result. `how`
 * says how each question is answered the first time it is asked, by its
 * place in the round (from 1). A question answered wrong comes back later in
 * a round; it is then answered right, so the round ends. Returns the
 * questions of the round from `from` on, in the order of their places.
 */
export async function takeTest(
  page: Page,
  how: (place: number, question: FixtureQuestion) => 'right' | 'wrong',
  { from = 1, words = ENGLISH, node = FIXTURE_NODE, again = () => 'right' }: TakeTestOptions = {},
): Promise<FixtureQuestion[]> {
  const met: FixtureQuestion[] = []
  // A round of ten with every question missed once is twenty answers; this only stops a round that never ends.
  for (let answers = 0; answers < 500; answers += 1) {
    await expect(waitsForAnswer(page, words)).toBeVisible()
    const question = await questionOnScreen(page)
    if (node !== null) expect(question.node).toBe(node)
    const seen = await isAskedAgain(page, words)
    if (!seen) met.push(question)
    const came = await answerAndGoOn(
      page,
      question,
      seen ? again(question) : how(from + met.length - 1, question),
      words,
    )
    if (came === 'result') return met
  }
  throw new Error('the round did not end')
}

/**
 * Takes a level's checkpoint of `total` questions from its first question to
 * its result. A checkpoint asks nothing twice, so it is over after `total`
 * answers whatever they were.
 */
export async function takeCheckpoint(
  page: Page,
  total: number,
  how: (place: number, question: FixtureQuestion) => 'right' | 'wrong',
  words = ENGLISH,
): Promise<FixtureQuestion[]> {
  let answers = 0
  const met = await takeTest(
    page,
    (place, question) => {
      answers += 1
      return how(place, question)
    },
    {
      words,
      node: null,
      again: () => {
        throw new Error('a checkpoint asked a question again')
      },
    },
  )
  expect(answers).toBe(total)
  return met
}

/**
 * Brings a question of one type on screen and leaves it unanswered. A round
 * draws its questions by chance, so this answers the questions before it
 * (right), and starts another round when one ends without the type.
 * Returns the question and its place in the round.
 */
export async function findQuestion<Type extends FixtureQuestion['type']>(
  page: Page,
  type: Type,
  words = ENGLISH,
): Promise<{ question: FixtureQuestionOf<Type>; place: number }> {
  // A type with one question in the pool is in about half of the rounds.
  for (let round = 1; round <= 40; round += 1) {
    for (let place = 1; place <= ATTEMPT_SIZE; place += 1) {
      await expect(page.getByText(words.questionOf(place, ATTEMPT_SIZE))).toBeVisible()
      const question = await questionOnScreen(page)
      if (question.type === type) return { question: question as FixtureQuestionOf<Type>, place }
      await answerAndGoOn(page, question, 'right', words)
    }
    await page.getByRole('button', { name: words.newRound }).click()
  }
  throw new Error(`no ${type} question came up in 40 rounds`)
}

/**
 * Takes the whole round of the typed fixture node, typing for each question
 * what `text` gives for it. A question whose typed answer was wrong comes
 * back, and is then answered right. A round leaves one question of the pool
 * out, so when one of the questions in `needs` did not come up, this takes
 * another round, until one held them all. Returns the place (from 1) of each
 * question of that round, by question id.
 */
export async function takeTypedTest(
  page: Page,
  text: (question: FixtureQuestion) => string,
  needs: readonly string[] = [],
  words = ENGLISH,
): Promise<Map<string, number>> {
  for (let round = 1; round <= 20; round += 1) {
    if (round > 1) await page.getByRole('button', { name: words.newRound }).click()
    const places = new Map<string, number>()
    for (let came: 'question' | 'result' = 'question'; came === 'question'; ) {
      await expect(checkButton(page, words)).toBeVisible()
      const question = await questionOnScreen(page)
      const again = places.has(question.id)
      if (!again) places.set(question.id, places.size + 1)
      await answerField(page).fill(again ? rightAnswerText(question) : text(question))
      await checkAnswer(page, words)
      came = await goOn(page, words)
    }
    if (needs.every((id) => places.has(id))) return places
  }
  throw new Error(`no round in 20 held all of ${needs.join(', ')}`)
}

/** An explanation as a learner reads it: the asterisks that mark German are not shown. */
export function asShown(explanation: string): string {
  return explanation.replaceAll('*', '')
}
