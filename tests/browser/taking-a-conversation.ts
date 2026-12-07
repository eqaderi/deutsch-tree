/**
 * Helpers for journeys that take a conversation (spec #248): its page with
 * the steps listen and answer.
 *
 * The lines and the answer key come from the fixture node file, read here on
 * its own; the app only ever gets the compiled bundle. Which item is on
 * screen is told by its "report a problem" link, which names the
 * conversation and the item.
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { Locator, Page } from '@playwright/test'
import { parse } from 'yaml'
import { CONVERSATION_KEY, conversationText } from '../../src/app/conversationInProgress.ts'
import type { Language } from '../../src/content-model/index.ts'
import { isConversation } from '../../src/content-model/scoring.ts'
import { answerConversation, type ConversationRun, startConversation } from '../../src/learning-engine/index.ts'
import { STORAGE_KEY } from '../../src/progress-store/index.ts'
import { lineFiles } from './listening.ts'
import { compiledFixture, reportedIssue, reportLink } from './taking-a-test.ts'
import { expect } from './test.ts'

type InThreeLanguages = Record<Language, string>

/** An item of a fixture conversation, as its node file states it (A1: its texts in three languages). */
export type FixtureConversationItem = {
  id: string
  prompt: InThreeLanguages
  /** The line that decides the item, counted from 1. */
  line: number
  explanation: InThreeLanguages
} & (
  | { type: 'richtig-falsch'; answer: boolean }
  // `answer` is the German of the right option.
  | { type: 'multiple-choice'; options: InThreeLanguages[]; answer: string }
)

/** A fixture conversation, as its node file states it. */
export interface FixtureConversation {
  id: string
  title: InThreeLanguages
  setting: InThreeLanguages
  speakers: Array<{ name: string; voice: string }>
  lines: Array<{ speaker: string } & InThreeLanguages>
  newWords: Array<{ word: string; meaning: { en: string; fa: string }; definition: string }>
  items: FixtureConversationItem[]
}

/** The published fixture conversation: it ends the A1 chapter "Fixture basics". */
export const CONVERSATION = 'conversation-fixture-basics'
/** The one that is coming soon: it ends the B2 chapter "Fixture set phrases". */
export const CONVERSATION_COMING_SOON = 'conversation-fixture-set-phrases'

/** The address of the page of the published fixture conversation. */
export const CONVERSATION_PAGE = `./#/node/${CONVERSATION}`

export async function fixtureConversation(id = CONVERSATION): Promise<FixtureConversation> {
  const file = fileURLToPath(new URL(`../fixtures/content/nodes/conversation/${id}.yaml`, import.meta.url))
  return parse(await readFile(file, 'utf8')) as FixtureConversation
}

/**
 * The audio files of the lines of a conversation, in the order of the lines,
 * as `Heard.played` holds them: what the whole recording plays.
 */
export function recordingOf(conversation: FixtureConversation): string[] {
  const lines = conversation.lines.map(({ speaker, de }) => ({ speaker, text: de }))
  return lineFiles({ id: conversation.id, title: conversation.title.de, speakers: conversation.speakers, lines })
}

/** The words of the conversation page in one language. English unless a journey says otherwise. */
export interface ConversationWords {
  language: Language
  /** The two answers to a statement. */
  right: string
  wrong: string
  check: string
  next: string
  seeResult: string
  /** The verdict of the feedback to a right and to a wrong answer. */
  answerIsRight: string
  answerIsWrong: string
}

export const IN_ENGLISH: ConversationWords = {
  language: 'en',
  right: 'Right',
  wrong: 'Wrong',
  check: 'Check',
  next: 'Next',
  seeResult: 'See the result',
  answerIsRight: 'Your answer is right',
  answerIsWrong: 'Your answer is wrong',
}

export const IN_PERSIAN: ConversationWords = {
  language: 'fa',
  right: 'درست',
  wrong: 'غلط',
  check: 'بررسی جواب',
  next: 'بعدی',
  seeResult: 'دیدن نتیجه',
  answerIsRight: 'جواب شما درست است',
  answerIsWrong: 'جواب شما غلط است',
}

/** The steps of the page, as its navigation names them. */
export const steps = (page: Page, name = 'Steps') => page.getByRole('navigation', { name })

/**
 * Opens a step of the page by its name: "Listen", "Answer", "Read", "Speak".
 * `nav` is what the steps are named in another language.
 */
export async function openStep(page: Page, name: string, nav = 'Steps'): Promise<void> {
  await steps(page, nav).getByRole('button', { name }).click()
}

/** The lines of the read step: each with its speaker, its play button and its translation to open. */
export const linesRead = (page: Page, name = 'Read') => page.getByRole('region', { name }).getByRole('listitem')

/** The new words of the conversation, as the read step lists them under the text. */
export const newWordsListed = (page: Page, name = 'New words') =>
  page.getByRole('region', { name }).getByRole('listitem')

/** The two roles of the speak step to choose from: the speakers of the conversation, by name. */
export const roles = (page: Page, name = 'Choose your role') => page.getByRole('main').getByRole('group', { name })

/**
 * The learner's line in the speak step, where the app waits for them: named
 * by what to do with it ("Say your line aloud. …", "Say your line in German. …").
 */
export const yourLine = (page: Page, name: string | RegExp = /^Say your line/) =>
  page.getByRole('main').getByRole('group', { name })

/** The number of the learner's line in the speak step, with its pass beside it: "Your line 2 of 3", "Read aloud". */
export const numberOfYourLine = (page: Page) =>
  page.getByRole('main').locator('.test-progress').getByRole('heading', { level: 2 })

/** Everything the app has saved as progress on this device, as the text it is stored in. */
export const savedProgress = (page: Page) => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)

/** The lines of the conversation where the page shows them as text. */
export const linesShown = (page: Page, name = 'What is said') =>
  page.getByRole('region', { name }).getByRole('listitem')

/**
 * The feedback to the answer just checked: whether it was right, the right
 * answer, the reason and the deciding line. It is a status of the page, which
 * a screen reader announces; it is empty while an item waits for its answer.
 * (The page of a topic has a second status, in its head, for un-marking.)
 */
export function feedback(page: Page): Locator {
  return page.getByRole('main').locator('form').getByRole('status')
}

/** The item of the fixture conversation that is on screen now. */
export async function itemOnScreen(page: Page): Promise<FixtureConversationItem> {
  const { node, question } = await reportedIssue(reportLink(page.getByRole('main')).first())
  const conversation = await fixtureConversation(node)
  const found = conversation.items.find((item) => item.id === question)
  if (!found) throw new Error(`the item on screen (${question}) is not an item of ${node}`)
  return found
}

/** The answer that the journey gives to an item, as the page names it in the language of `words`. */
export function answerGiven(item: FixtureConversationItem, how: 'right' | 'wrong', words = IN_ENGLISH): string {
  if (item.type === 'richtig-falsch') return (how === 'right') === item.answer ? words.right : words.wrong
  const option = item.options.find((candidate) => (candidate.de === item.answer) === (how === 'right'))
  if (!option) throw new Error(`item ${item.id} has no ${how} option`)
  return option[words.language]
}

/** Chooses an answer to the item on screen, right or wrong. It does not check it. */
export async function chooseAnswer(
  page: Page,
  item: FixtureConversationItem,
  how: 'right' | 'wrong',
  words = IN_ENGLISH,
): Promise<void> {
  await page
    .getByRole('main')
    .getByRole('radio', { name: answerGiven(item, how, words), exact: true })
    .check()
}

/** Answers the item on screen, right or wrong, has it checked and waits for the feedback. It gives back the item. */
export async function answerItem(
  page: Page,
  how: 'right' | 'wrong',
  words = IN_ENGLISH,
): Promise<FixtureConversationItem> {
  const item = await itemOnScreen(page)
  await chooseAnswer(page, item, how, words)
  await page.getByRole('button', { name: words.check, exact: true }).click()
  await expect(feedback(page)).toContainText(how === 'right' ? words.answerIsRight : words.answerIsWrong)
  return item
}

/** Goes on from the feedback: to the next item, or to the result after the last answer. */
export async function goOnFromItem(page: Page, words = IN_ENGLISH): Promise<'item' | 'result'> {
  const next = page.getByRole('button', { name: words.next, exact: true })
  const result = page.getByRole('button', { name: words.seeResult, exact: true })
  await expect(next.or(result)).toBeVisible()
  if (await result.isVisible()) {
    await result.click()
    return 'result'
  }
  await next.click()
  await expect(feedback(page)).toBeEmpty()
  return 'item'
}

/**
 * Answers the items of the conversation on screen, from the item it asks now
 * to the result. `how` says how each item is answered the first time, by
 * its place among the items (from 1); an item that comes back is answered
 * right. It gives back the ids of the items in the order they were asked.
 */
export async function answerItems(
  page: Page,
  how: (place: number) => 'right' | 'wrong',
  words = IN_ENGLISH,
): Promise<string[]> {
  const { items } = await fixtureConversation()
  const asked: string[] = []
  for (let came: 'item' | 'result' = 'item'; came === 'item'; ) {
    const item = await itemOnScreen(page)
    const place = items.findIndex((candidate) => candidate.id === item.id) + 1
    await answerItem(page, asked.includes(item.id) ? 'right' : how(place), words)
    asked.push(item.id)
    came = await goOnFromItem(page, words)
  }
  return asked
}

/** The result of a conversation whose items have all been answered right. */
export const conversationResult = (page: Page) => page.getByRole('region', { name: 'Conversation finished' })

/**
 * Opens the page of the fixture conversation on items that an earlier visit
 * left in the middle and kept on this device: `answers` says how each item
 * was answered on that visit, in the order they were asked.
 */
export async function startWithKeptConversation(page: Page, answers: Array<'right' | 'wrong'>): Promise<void> {
  const { nodes } = await compiledFixture()
  const content = nodes.find((node) => node.id === CONVERSATION)?.content
  if (!content || !isConversation(content)) throw new Error(`${CONVERSATION} is not a conversation`)
  const run = answers.reduce(
    (now: ConversationRun, how) => {
      const item = now.items[now.queue[0] ?? -1]
      if (!item) throw new Error('the conversation has ended')
      const wrong = typeof item.answer === 'number' ? (item.answer + 1) % 3 : !item.answer
      return answerConversation(now, how === 'right' ? item.answer : wrong)
    },
    startConversation(content.items, Math.random),
  )
  await page.goto('./')
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    CONVERSATION_KEY,
    conversationText(CONVERSATION, run, true),
  ] as const)
  await page.goto(CONVERSATION_PAGE)
}

/** The row of a topic in the tree, by the topic's title. */
export function rowOf(scope: Page | Locator, title: string): Locator {
  return scope.getByRole('listitem').filter({ hasText: title })
}
