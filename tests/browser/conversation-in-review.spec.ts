import { rm } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { dayOf } from '../../src/app/today.ts'
import type { CompiledNode } from '../../src/content-model/index.ts'
import { isConversation } from '../../src/content-model/scoring.ts'
import { compileContent } from '../../src/content-pipeline/index.ts'
import {
  answerConversation,
  applyConversation,
  emptyProgress,
  type Progress,
  REVIEW_SETTINGS,
  startConversation,
} from '../../src/learning-engine/index.ts'
import { conversationNode, fixtureContentWith } from '../content-pipeline/fixture.ts'
import { listen } from './listening.ts'
import { morningOf, nextTopic, sessionResult, startPractice, startWithProgress } from './saved-progress.ts'
import {
  answerItems,
  CONVERSATION,
  CONVERSATION_PAGE,
  conversationResult,
  fixtureConversation,
  openStep,
  recordingOf,
  rowOf,
} from './taking-a-conversation.ts'
import {
  answerAndGoOn,
  answerField,
  checkAnswer,
  compiledFixture,
  ENGLISH,
  type FixtureQuestion,
  feedback,
  GERMAN,
  goOn,
  questionOnScreen,
  reportedIssue,
  reportLink,
  selfMark,
  showTheGerman,
  waitsForAnswer,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * A done conversation in review (spec #248): it comes back in today's
 * practice as a check of three questions made from three of its lines: a
 * line to hear and choose the meaning of, a line to hear and type, and a
 * line to say in German. Each line is heard in the voice of its speaker.
 * The fixture's recordings are silent files.
 *
 * The journeys set the clock themselves, since review counts days, and read
 * the gaps from the settings.
 */
const { gaps, firstStepWhenNotMissed, questionsPerCheck } = REVIEW_SETTINGS
/** The days from the day a conversation is done to its first check, and from a missed check to the next one. */
const FIRST_CHECK = gaps[firstStepWhenNotMissed] ?? 0
const SOON = gaps[0] ?? 0

const TITLE = 'Fixture conversation with a new neighbour'

const main = (page: Page) => page.getByRole('main')
/** The question as it is answered. */
const asked = (page: Page) => main(page).locator('fieldset').first()
const voiceSetting = (page: Page) => page.getByRole('contentinfo').getByRole('group', { name: 'Voice' })

/** Comes back to the tree on the morning of `day`, as on a later visit: the page is loaded again. */
async function openTreeOn(page: Page, day: number): Promise<void> {
  await page.clock.setFixedTime(morningOf(day))
  await page.goto('./')
  await page.reload()
  await expect(nextTopic(page)).toBeVisible()
}

/** Opens today's practice on the morning of `day`, as on a new visit. */
async function openPracticeOn(page: Page, day: number): Promise<void> {
  await page.clock.setFixedTime(morningOf(day))
  await page.goto('./#/practice')
  await page.reload()
  await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible()
}

/** Progress of a learner who answered the items of the fixture conversation right on `doneOn`. */
async function progressWithConversation(doneOn: Date): Promise<Progress> {
  const { nodes } = await compiledFixture()
  return progressWithDone(nodes, CONVERSATION, doneOn)
}

/** Progress of a learner who answered the items of this conversation, one of the compiled `nodes`, right on `doneOn`. */
function progressWithDone(nodes: readonly CompiledNode[], id: string, doneOn: Date): Progress {
  const content = nodes.find((node) => node.id === id)?.content
  if (!content || !isConversation(content)) throw new Error(`${id} is not a conversation`)
  let run = startConversation(content.items, Math.random)
  for (const item of run.items) run = answerConversation(run, item.answer)
  return applyConversation(emptyProgress(), id, run, dayOf(doneOn))
}

/** The audio file of the line that a question was made from, as the recording of the conversation plays it, and the line's number. */
async function lineOf(question: FixtureQuestion & { prompt: string }) {
  const conversation = await fixtureConversation()
  const place = conversation.lines.findIndex((line) => line.de === question.prompt)
  if (place < 0) throw new Error(`"${question.prompt}" is no line of the fixture conversation`)
  const file = recordingOf(conversation)[place]
  if (!file) throw new Error(`line ${place + 1} has no recording`)
  return { number: place + 1, file, ...conversation.lines[place] }
}

/** The fixture question on screen, which must be of this type. */
async function questionOfType<Type extends 'hear-and-choose' | 'hear-and-type' | 'say-it-in-german'>(
  page: Page,
  type: Type,
  words = ENGLISH,
) {
  await expect(waitsForAnswer(page, words)).toBeVisible()
  const question = await questionOnScreen(page)
  expect(question.node).toBe(CONVERSATION)
  if (question.type !== type) throw new Error(`the session asks a ${question.type} question, not ${type}`)
  return question as Extract<FixtureQuestion, { type: Type }>
}

test('a learner finishes a conversation; three days later today’s practice asks three of its lines in three ways, each heard in its speaker’s voice', async ({
  page,
}) => {
  const heard = await listen(page)
  await page.clock.setFixedTime(morningOf(0))
  // The learner has chosen the male voice for everything that one person says.
  await page.goto('./')
  await voiceSetting(page).getByRole('button', { name: 'Male (Thorsten)' }).click()

  // The learner answers the items of the conversation: it is done.
  await page.goto(CONVERSATION_PAGE)
  await openStep(page, 'Answer')
  await answerItems(page, () => 'right')
  await expect(conversationResult(page)).toBeVisible()

  // Nothing is due until the first gap is over.
  await openTreeOn(page, FIRST_CHECK - 1)
  await expect(startPractice(page)).toHaveCount(0)
  await openTreeOn(page, FIRST_CHECK)
  await expect(nextTopic(page)).toContainText(`${questionsPerCheck} questions to repeat`)
  await startPractice(page).click()
  await expect(page.getByText(ENGLISH.questionOf(1, questionsPerCheck))).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Listening questions' })).toBeChecked()

  // First a line to hear and choose the meaning of, among the meanings of four lines. It is heard and not read.
  const toChoose = await questionOfType(page, 'hear-and-choose')
  const chosenLine = await lineOf(toChoose)
  await expect(main(page)).toContainText('Listen. What does the sentence mean?')
  await expect(main(page)).not.toContainText(toChoose.prompt)
  await expect(asked(page).getByRole('radio')).toHaveCount(4)
  await asked(page).getByRole('button', { name: 'Listen' }).click()
  // The file is the one that the recording of the conversation plays for this line: its speaker's voice.
  await expect.poll(async () => (await heard()).played).toEqual([chosenLine.file])
  // The link names the conversation and the line.
  const issue = await reportedIssue(reportLink(page))
  expect(issue.node).toBe(CONVERSATION)
  expect(issue.title).toContain(`line ${chosenLine.number} of ${CONVERSATION}`)
  expect(issue.body).toContain('made from this line of the conversation')
  expect(issue.line).toBe(String(chosenLine.number))
  expect(issue.body).toContain(`German: ${toChoose.prompt}`)
  expect(await answerAndGoOn(page, toChoose, 'right')).toBe('question')

  // Then another line to hear and type: one of eight words at most.
  const toType = await questionOfType(page, 'hear-and-type')
  const typedLine = await lineOf(toType)
  expect(toType.prompt.split(' ').length).toBeLessThanOrEqual(8)
  await expect(main(page)).toContainText('Listen and type the sentence.')
  await asked(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await heard()).played).toEqual([chosenLine.file, typedLine.file])
  await answerField(page).fill(toType.prompt.toLowerCase())
  await checkAnswer(page)
  await expect(feedback(page)).toContainText(ENGLISH.answerIsRight)
  await expect(feedback(page)).toContainText(toType.prompt)
  expect(await goOn(page)).toBe('question')

  // Then a third line, read in English and said in German. Its play button is its speaker's too.
  const toSay = await questionOfType(page, 'say-it-in-german')
  const saidLine = await lineOf(toSay)
  expect(new Set([chosenLine.number, typedLine.number, saidLine.number]).size).toBe(3)
  await expect(asked(page)).toContainText(toSay.meaning.en)
  await showTheGerman(page).click()
  await expect(asked(page).getByText(toSay.prompt, { exact: true })).toBeVisible()
  await asked(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await heard()).played).toEqual([chosenLine.file, typedLine.file, saidLine.file])
  await selfMark(page, ENGLISH.hadIt).click()
  await expect(feedback(page)).toContainText(ENGLISH.hadIt)
  expect(await goOn(page)).toBe('result')
  await expect(sessionResult(page)).toContainText(`${questionsPerCheck} of ${questionsPerCheck} right at the first try`)
  expect((await heard()).builtInSpeech).toEqual([])

  // All three were right: the check is one step on, and comes back after the next, longer gap.
  const nextCheck = gaps[firstStepWhenNotMissed + 1] ?? 0
  await openTreeOn(page, FIRST_CHECK + nextCheck - 1)
  await expect(startPractice(page)).toHaveCount(0)
  await openTreeOn(page, FIRST_CHECK + nextCheck)
  await expect(nextTopic(page)).toContainText(`${questionsPerCheck} questions to repeat`)
})

test('a conversation whose check is missed twice in a row needs another look on the tree; it is still done', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(FIRST_CHECK))
  await startWithProgress(page, await progressWithConversation(morningOf(0)))

  // The first check: the first line is missed. The check is due again the next day.
  await startPractice(page).click()
  const first = await questionOfType(page, 'hear-and-choose')
  expect(await answerAndGoOn(page, first, 'wrong')).toBe('question')
  await openTreeOn(page, FIRST_CHECK)
  await expect(startPractice(page)).toHaveCount(0)
  await expect(rowOf(main(page), TITLE)).not.toContainText('Needs another look')

  // The second check, missed again: the conversation is marked, and it is still done.
  await openTreeOn(page, FIRST_CHECK + SOON)
  await startPractice(page).click()
  const second = await questionOfType(page, 'hear-and-choose')
  expect(await answerAndGoOn(page, second, 'wrong')).toBe('question')
  await openTreeOn(page, FIRST_CHECK + SOON)
  await expect(rowOf(main(page), TITLE)).toContainText('Needs another look')
  await expect(rowOf(main(page), TITLE)).toContainText('Done')
})

test('with the listening questions switched off, the check asks only the line to say in German', async ({ page }) => {
  const fetched: string[] = []
  page.on('request', (request) => fetched.push(new URL(request.url()).pathname))
  await page.clock.setFixedTime(morningOf(FIRST_CHECK))
  await startWithProgress(page, await progressWithConversation(morningOf(0)))
  await openPracticeOn(page, FIRST_CHECK)
  await expect(page.getByText(ENGLISH.questionOf(1, questionsPerCheck))).toBeVisible()
  // The check is asked from the questions made of the lines: the page of the conversation is not loaded for it.
  expect(fetched.filter((path) => path.endsWith(`/content/practice/${CONVERSATION}.json`)).length).toBeGreaterThan(0)
  expect(fetched.filter((path) => path.endsWith(`/content/nodes/${CONVERSATION}.json`))).toEqual([])

  const listening = page.getByRole('switch', { name: 'Listening questions' })
  await listening.click()
  await expect(listening).not.toBeChecked()

  // The two lines to hear need sound: one question is left, and it plays nothing until the German is opened.
  await expect(page.getByText(ENGLISH.questionOf(1, 1))).toBeVisible()
  const toSay = await questionOfType(page, 'say-it-in-german')
  await expect(asked(page)).toContainText(toSay.meaning.en)
  await expect(asked(page).getByRole('button', { name: 'Listen' })).toHaveCount(0)
  expect(await answerAndGoOn(page, toSay, 'right')).toBe('result')
  await expect(sessionResult(page)).toContainText('1 of 1 right at the first try')
  // That one answer decided the check: nothing is left for today.
  await expect(sessionResult(page)).not.toContainText('more question')
})

test.describe('in simple German', () => {
  test.use({ firstLanguage: 'de' })

  test('the check asks only the line to type; with the listening questions switched off it waits, and the page says so', async ({
    page,
  }) => {
    await page.clock.setFixedTime(morningOf(FIRST_CHECK))
    await startWithProgress(page, await progressWithConversation(morningOf(0)))
    await openPracticeOn(page, FIRST_CHECK)

    // Simple German has no translation: no meaning to choose, and no sentence to say from one.
    await expect(page.getByText(GERMAN.questionOf(1, 1))).toBeVisible()
    const toType = await questionOfType(page, 'hear-and-type', GERMAN)
    await expect(asked(page).getByRole('button', { name: 'Anhören' })).toBeVisible()

    // Without sound nothing of the check can be asked. It stays due, and the switch stays in reach.
    const listening = page.getByRole('switch', { name: 'Fragen zum Hören' })
    await listening.click()
    await expect(listening).not.toBeChecked()
    await expect(main(page)).toContainText('Der Rest von heute ist zum Hören.')
    await expect(main(page)).not.toContainText('Heute gibt es nichts zu wiederholen.')
    await expect(waitsForAnswer(page, GERMAN)).toHaveCount(0)

    // Switched on again, the check is asked.
    await listening.click()
    await expect(listening).toBeChecked()
    await expect(page.getByText(GERMAN.questionOf(1, 1))).toBeVisible()
    const again = await questionOfType(page, 'hear-and-type', GERMAN)
    expect(await answerAndGoOn(page, again, 'right', GERMAN)).toBe('result')
    expect(toType.type).toBe(again.type)
    await expect(main(page)).toContainText('1 von 1 beim ersten Mal richtig')
  })

  test('a conversation with no line short enough to type is not counted on the tree and no session is made of it; in English it is due again', async ({
    page,
  }) => {
    // The fixture's conversation has short lines. One whose every line is too long to type, as the content pipeline
    // compiles it, is given to the page in place of the index and of its practice file.
    const id = 'conversation-fixture-later'
    const numbers = ['eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs']
    const content = await fixtureContentWith({
      [`nodes/conversation/${id}.yaml`]: () =>
        conversationNode({
          chapter: 'fixture-later',
          says: numbers.map((number) => `Das ist heute Abend bei uns zu Hause der Satz ${number}.`),
        }),
    })
    const { bundle } = await compileContent(content, { requireAudio: false })
    await rm(content, { recursive: true })
    const practice = bundle?.practice.find((one) => one.node === id)
    if (!bundle || !practice) throw new Error('the conversation with long lines does not compile')
    expect(practice.questions.map((question) => question.type)).not.toContain('hear-and-type')
    await page.route('**/content/index.json', (route) => route.fulfill({ json: bundle.index }))
    await page.route(`**/content/practice/${id}.json`, (route) => route.fulfill({ json: practice }))

    // Its check is due today. Simple German has no translation, and no line can be typed: nothing of it can be asked.
    await page.clock.setFixedTime(morningOf(FIRST_CHECK))
    await startWithProgress(page, progressWithDone(bundle.nodes, id, morningOf(0)))
    await expect(page.getByRole('region', { name: 'Dein nächstes Thema' })).toBeVisible()
    // The tree counts nothing as due, and offers no practice.
    await expect(main(page)).not.toContainText('zum Wiederholen')
    await expect(startPractice(page, 'Übung für heute starten')).toHaveCount(0)

    // The page of today's practice says the same: nothing to repeat, and no switch that would bring a question.
    await page.goto('./#/practice')
    await expect(main(page)).toContainText('Heute gibt es nichts zu wiederholen.')
    await expect(main(page)).not.toContainText('Der Rest von heute ist zum Hören.')
    await expect(page.getByRole('switch', { name: 'Fragen zum Hören' })).toHaveCount(0)

    // The check is not lost. In English, which has the translations, it is counted and asked.
    await page.getByRole('button', { name: 'English' }).click()
    await page.goto('./')
    await expect(nextTopic(page)).toContainText(`${questionsPerCheck} questions to repeat`)
    await startPractice(page).click()
    await expect(page.getByText(ENGLISH.questionOf(1, questionsPerCheck))).toBeVisible()
    await expect(main(page)).toContainText('Listen. What does the sentence mean?')
  })
})
