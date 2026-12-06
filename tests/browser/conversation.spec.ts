import { rm } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { conversationNode, fixtureContentWith } from '../content-pipeline/fixture.ts'
import { readsLeftToRight, startsOnTheRight } from './direction.ts'
import { listen } from './listening.ts'
import {
  answerGiven,
  answerItem,
  answerItems,
  CONVERSATION,
  CONVERSATION_COMING_SOON,
  CONVERSATION_PAGE,
  chooseAnswer,
  conversationResult,
  feedback,
  fixtureConversation,
  goOnFromItem,
  IN_PERSIAN,
  itemOnScreen,
  linesShown,
  openStep,
  recordingOf,
  rowOf,
  startWithKeptConversation,
  steps,
} from './taking-a-conversation.ts'
import { asShown, reportedIssue, reportLink } from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * A conversation on the tree and on its page (spec #248): the last topic of
 * its chapter, with a page of steps. The learner listens to the talk with
 * the text hidden, then answers its items one at a time; every item answered
 * right makes the conversation done. The fixture has a published
 * conversation in the chapter "Fixture basics" (A1: Anna and Tom, seven
 * lines, four items) and one that is coming soon in "Fixture set phrases"
 * (B2).
 */
const TITLE = 'Fixture conversation with a new neighbour'
const SETTING = 'Anna and Tom meet in front of their house. They are new neighbours.'
const FIRST_LINE = 'Hallo, ich bin Anna. Wohnst du auch hier?'
const BASICS_LINE = 'You can now use the fixture verbs with ich and du.'

const main = (page: Page) => page.getByRole('main')
/** The number of the item on screen: "Question 2 of 4", with "Once more" when the item has come back. */
const numberOfItem = (page: Page) => main(page).locator('.test-progress').getByRole('heading', { level: 2 })

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** Opens the page of the fixture conversation and goes from the recording to its items. */
async function openItems(page: Page): Promise<void> {
  await page.goto(CONVERSATION_PAGE)
  await page.getByRole('button', { name: 'Go to the questions' }).click()
  await expect(numberOfItem(page)).toHaveText('Question 1 of 4')
}

// --- The tree ---

test('a conversation is the last row of its chapter, with its kind label', async ({ page }) => {
  await page.goto('./')

  const chapter = main(page).getByRole('group').filter({ hasText: 'Fixture basics' })
  // The chapter stays a grammar chapter, and counts its conversation among its topics.
  await expect(chapter.locator('summary')).toContainText('Grammar')
  await expect(chapter.locator('summary')).toContainText('0 of 3 done')
  const rows = chapter.getByRole('listitem')
  await expect(rows).toHaveCount(3)
  await expect(rows.last()).toContainText(TITLE)
  await expect(rows.last()).toContainText('Conversations')
  await expect(rows.last()).toContainText('Start')
  // A conversation has no test of its own: its items are on its page.
  await expect(rows.last().getByRole('link')).toHaveCount(1)
  // The other rows of the chapter are of its kind and carry no label.
  await expect(rows.first()).not.toContainText('Grammar')
})

test('the tree can be filtered by conversations: the chapters that end with one, each with its conversation alone', async ({
  page,
}) => {
  await page.goto('./')

  const filter = page.getByRole('navigation', { name: 'Kinds of topic' }).getByRole('link', { name: /Conversations/ })
  // The fifth kind has its counts like the others: one conversation in this level, not done.
  await expect(filter).toContainText('0 done · 1 left')
  await filter.click()

  const chapters = main(page).getByRole('group')
  await expect(chapters).toHaveCount(1)
  await expect(chapters.getByRole('heading', { level: 3 })).toHaveText('Fixture basics')
  await expect(chapters.getByRole('listitem')).toHaveCount(1)
  await expect(chapters.getByRole('listitem')).toContainText(TITLE)
})

test('a conversation that is coming soon is shown and cannot be started', async ({ page }) => {
  await page.goto('./#/?level=B2')

  // The first chapter of the level is open.
  const chapter = main(page).getByRole('group').filter({ hasText: 'Fixture set phrases' })
  const row = rowOf(chapter, 'Fixture conversation at the door')
  await expect(row).toContainText('Coming soon')
  await expect(row).toContainText('Conversations')
  await expect(row.getByRole('link')).toHaveCount(0)

  // Its address says that it is not written yet, and offers nothing to play or to answer.
  await page.goto(`./#/node/${CONVERSATION_COMING_SOON}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture conversation at the door' })).toBeVisible()
  await expect(main(page)).toContainText('This topic is not written yet.')
  await expect(page.getByRole('button', { name: 'Play the recording' })).toHaveCount(0)
  await expect(steps(page)).toHaveCount(0)
})

// --- Listen ---

test('a conversation opens on its recording: the text is hidden, the lines play one after the other, and the text can be shown', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const heard = await listen(page)
  await page.goto('./')
  await main(page)
    .getByRole('link', { name: new RegExp(TITLE) })
    .click()

  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
  await expect(main(page).locator('.page-head')).toContainText('Conversations')
  // One line says where the people are and who they are.
  await expect(main(page)).toContainText(SETTING)
  // The steps in their fixed order, the first one open.
  await expect(steps(page).getByRole('listitem')).toHaveText([/Listen/, /Answer/, /Read/, /Speak/])
  await expect(steps(page).getByRole('button', { name: /Listen/ })).toHaveAttribute('aria-current', 'step')
  // The learner hears the talk first: nothing of it is on the page.
  for (const line of conversation.lines) await expect(main(page)).not.toContainText(line.de)
  await expect(main(page).getByRole('radio')).toHaveCount(0)

  await page.getByRole('button', { name: 'Play the recording' }).click()

  await expect(page.getByRole('button', { name: 'Stop the recording' })).toBeVisible()
  await expect.poll(async () => (await heard()).played, { timeout: 15_000 }).toEqual(recordingOf(conversation))
  await expect(page.getByRole('button', { name: 'Play the recording' })).toBeVisible()

  // It can be played again, as often as the learner likes.
  await page.getByRole('button', { name: 'Play the recording' }).click()
  await expect.poll(async () => (await heard()).played.length, { timeout: 15_000 }).toBe(2 * conversation.lines.length)
  expect((await heard()).builtInSpeech).toEqual([])

  // The text early, at no cost: every line with its speaker's name, German from left to right.
  const show = page.getByRole('button', { name: 'Show the text' })
  await expect(show).toHaveAttribute('aria-expanded', 'false')
  await show.click()
  const lines = linesShown(page)
  await expect(lines).toHaveCount(conversation.lines.length)
  for (const [index, line] of conversation.lines.entries()) {
    await expect(lines.nth(index)).toContainText(line.speaker)
    await expect(lines.nth(index)).toContainText(line.de)
  }
  await expect(lines.first().locator('[lang="de"]').first()).toHaveAttribute('dir', 'ltr')
  // The plain text only: the translations and the play button of each line belong to a later step.
  await expect(main(page)).not.toContainText(conversation.lines[0]?.en ?? '')
  expect(await sidewaysScroll(page)).toBe(0)

  await page.getByRole('button', { name: 'Hide the text' }).click()
  await expect(main(page)).not.toContainText(FIRST_LINE)
  // Nothing was counted: the conversation is not started.
  await page.goto('./')
  await expect(rowOf(main(page), TITLE)).toContainText('Start')
})

test('with listening switched off the page starts at the text and the items', async ({ page }) => {
  const conversation = await fixtureConversation()
  await page.goto(CONVERSATION_PAGE)

  const listening = page.getByRole('switch', { name: 'With sound' })
  await expect(listening).toBeChecked()
  await listening.uncheck()

  // No recording to play: the text stands above the first item.
  await expect(page.getByRole('button', { name: 'Play the recording' })).toHaveCount(0)
  await expect(steps(page).getByRole('listitem')).toHaveText([/Answer/, /Read/, /Speak/])
  await expect(linesShown(page)).toHaveCount(conversation.lines.length)
  await expect(linesShown(page).first()).toContainText(FIRST_LINE)
  await expect(numberOfItem(page)).toHaveText('Question 1 of 4')
  await expect(main(page)).toContainText(conversation.items[0]?.prompt.en ?? '')

  // It ends like any conversation.
  await answerItems(page, () => 'right')
  await expect(conversationResult(page)).toContainText('4 of 4 right at the first try')

  // Switched on again, the recording is back as a step. The learner stays where they are.
  await listening.check()
  await expect(steps(page).getByRole('listitem')).toHaveText([/Listen/, /Answer/, /Read/, /Speak/])
  await expect(steps(page).getByRole('button', { name: /Answer/ })).toHaveAttribute('aria-current', 'step')
  await expect(conversationResult(page)).toBeVisible()
  await openStep(page, 'Listen')
  await expect(page.getByRole('button', { name: 'Play the recording' })).toBeVisible()
})

// --- Answer ---

test('an item answered wrong shows the reason and the deciding line, comes back last, and the end makes the conversation done', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const heard = await listen(page)
  await openItems(page)

  // One item per screen, in the learner's language: an A1 conversation.
  const first = await itemOnScreen(page)
  expect(first.id).toBe('i1')
  await expect(main(page)).toContainText('Anna and Tom live in the same house.')
  await expect(main(page)).not.toContainText('Where does Tom come from?')
  await expect(main(page).getByRole('radio')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Check', exact: true })).toBeDisabled()
  await answerItem(page, 'right')
  await expect(feedback(page)).toContainText(asShown(first.explanation.en))
  await goOnFromItem(page)

  // The second item is a choice of three. A wrong answer: the right one, the reason, and the line that decides it.
  await expect(numberOfItem(page)).toHaveText('Question 2 of 4')
  const second = await answerItem(page, 'wrong')
  expect(second.id).toBe('i2')
  await expect(feedback(page)).toContainText('Your answer is wrong')
  await expect(feedback(page).getByText('Your answer', { exact: true })).toBeVisible()
  await expect(feedback(page)).toContainText(answerGiven(second, 'wrong'))
  await expect(feedback(page).getByText('Right answer', { exact: true })).toBeVisible()
  await expect(feedback(page)).toContainText('From Bremen')
  await expect(feedback(page)).toContainText('Tom says Ich komme aus Bremen.')
  const deciding = conversation.lines[second.line - 1]
  await expect(feedback(page).getByText(`${deciding?.speaker} ${deciding?.de}`)).toBeVisible()
  // Once checked, the answer cannot be changed.
  for (const radio of await main(page).getByRole('radio').all()) await expect(radio).toBeDisabled()
  // The deciding line has its play button: it plays this one line, in its speaker's voice.
  await feedback(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await heard()).played).toEqual([recordingOf(conversation)[second.line - 1]])
  await goOnFromItem(page)

  await answerItem(page, 'right')
  await goOnFromItem(page)
  await answerItem(page, 'right')
  // Not the end: the missed item is still to be answered right.
  expect(await goOnFromItem(page)).toBe('item')

  // The missed item comes back, last, and says so.
  await expect(numberOfItem(page)).toContainText('Question 2 of 4')
  await expect(numberOfItem(page)).toContainText('Once more')
  expect((await itemOnScreen(page)).id).toBe('i2')
  // Missed again, it comes back again: it is asked until it is answered right.
  await answerItem(page, 'wrong')
  expect(await goOnFromItem(page)).toBe('item')
  expect((await itemOnScreen(page)).id).toBe('i2')
  await answerItem(page, 'right')
  expect(await goOnFromItem(page)).toBe('result')

  // The result: the first-try score, the conversation done, and the "you can now" line of its chapter.
  const result = conversationResult(page)
  await expect(result.getByRole('heading', { name: 'Conversation finished' })).toBeFocused()
  await expect(result).toContainText('3 of 4 right at the first try')
  await expect(result).toContainText('This topic is now done.')
  await expect(result).toContainText('Fixture basics')
  await expect(result).toContainText(BASICS_LINE)
  await expect(main(page).locator('.page-head')).toContainText('Done')
  expect(await sidewaysScroll(page)).toBe(0)

  // Done after a reload, on its page and on the tree.
  await page.reload()
  await expect(main(page).locator('.page-head')).toContainText('Done')
  await page.getByRole('link', { name: 'All topics' }).first().click()
  const row = rowOf(main(page).getByRole('group').filter({ hasText: 'Fixture basics' }), TITLE)
  await expect(row).toContainText('Done')
  await expect(main(page).getByRole('group').filter({ hasText: 'Fixture basics' }).locator('summary')).toContainText(
    '1 of 3 done',
  )
})

test('the result leads back to the tree, or to the items once more; a done conversation stays done', async ({
  page,
}) => {
  await openItems(page)
  await answerItems(page, (place) => (place === 4 ? 'wrong' : 'right'))
  const result = conversationResult(page)
  await expect(result).toContainText('3 of 4 right at the first try')
  await expect(result.getByRole('link', { name: 'All topics' })).toHaveAttribute('href', /level=A1/)

  await result.getByRole('button', { name: 'Answer the questions again' }).click()
  await expect(numberOfItem(page)).toHaveText('Question 1 of 4')
  await expect(numberOfItem(page)).toBeFocused()
  await answerItems(page, () => 'right')

  await expect(conversationResult(page)).toContainText('4 of 4 right at the first try')
  await expect(conversationResult(page)).toContainText('This topic was already done. It stays done.')
})

test('the feedback is announced to a screen reader, and every item has the “report a problem” link, also in its feedback', async ({
  page,
}) => {
  await openItems(page)

  for (let place = 1; place <= 4; place += 1) {
    // The feedback is the status of the page: there and empty before the answer, so that it is announced when it comes.
    await expect(feedback(page)).toBeAttached()
    await expect(feedback(page)).toBeEmpty()
    const item = await itemOnScreen(page)
    await expect(reportLink(main(page))).toHaveCount(1)
    const report = await reportedIssue(reportLink(main(page)))
    expect(report).toMatchObject({
      site: 'https://github.com',
      path: '/eqaderi/deutsch-tree/issues/new',
      node: CONVERSATION,
      question: item.id,
      title: `Problem with question ${item.id} of ${CONVERSATION}`,
    })
    // It names the item by what the learner read.
    expect(report.body).toContain(`Prompt: ${item.prompt.en}`)

    await answerItem(page, place === 1 ? 'wrong' : 'right')
    await expect(feedback(page)).toContainText(asShown(item.explanation.en))
    // In the feedback the link is still there, once, and still names the item; it is not part of what is announced.
    await expect(reportLink(main(page))).toHaveCount(1)
    expect(await reportedIssue(reportLink(main(page)))).toMatchObject({ node: CONVERSATION, question: item.id })
    await expect(reportLink(feedback(page))).toHaveCount(0)
    await expect(reportLink(main(page))).toHaveText('Report a problem')
    // The keyboard is on the button that goes on.
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeFocused()
    await goOnFromItem(page)
  }
})

test('an item is answered from the keyboard: Enter checks the answer and goes on', async ({ page }) => {
  await openItems(page)
  const item = await itemOnScreen(page)

  await chooseAnswer(page, item, 'right')
  await page.keyboard.press('Enter')
  await expect(feedback(page)).toContainText('Your answer is right')
  await page.keyboard.press('Enter')

  await expect(numberOfItem(page)).toHaveText('Question 2 of 4')
  await expect(numberOfItem(page)).toBeFocused()
})

test('the items of a B1 conversation are German in every language, with Richtig and Falsch as on the exam', async ({
  page,
}) => {
  // The fixture's published conversation is A1. A B1 one, as the content pipeline compiles it, is given to the page
  // in place of the index and of its own file: Anna and Tom count sentences, and every statement about them is right.
  const id = 'conversation-fixture-unwritten'
  const content = await fixtureContentWith({
    [`nodes/conversation/${id}.yaml`]: () =>
      conversationNode({ chapter: 'fixture-unwritten', level: 'B1', lines: 14, items: 6 }),
  })
  const { bundle } = await compileContent(content, { requireAudio: false })
  await rm(content, { recursive: true })
  const node = bundle?.nodes.find((candidate) => candidate.id === id)
  if (!bundle || !node) throw new Error('the B1 conversation does not compile')
  await page.route('**/content/index.json', (route) => route.fulfill({ json: bundle.index }))
  await page.route(`**/content/nodes/${id}.json`, (route) => route.fulfill({ json: node }))

  await page.goto(`./#/node/${id}`)
  await page.getByRole('button', { name: 'Go to the questions' }).click()

  // The statement is German, marked as German, and so are its two answers.
  await expect(numberOfItem(page)).toHaveText('Question 1 of 6')
  const statement = main(page).locator('.question-sentence [lang="de"]')
  await expect(statement).toHaveText('Anna sagt Satz eins.')
  await expect(statement).toHaveAttribute('dir', 'ltr')
  await expect(main(page).getByRole('radio', { name: 'Richtig', exact: true })).toBeVisible()
  await main(page).getByRole('radio', { name: 'Falsch', exact: true }).check()
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(feedback(page)).toContainText('Your answer is wrong')
  await expect(feedback(page).locator('.answer-given')).toContainText('Falsch')
  await expect(feedback(page).locator('.answer-right')).toContainText('Richtig')
  await expect(feedback(page).getByText('Anna Das ist Satz eins.')).toBeVisible()

  // In Persian the item stays German, as in the exam; only the page around it changes.
  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(statement).toHaveText('Anna sagt Satz eins.')
  expect(await readsLeftToRight(statement)).toBe(true)
  await expect(feedback(page).locator('.answer-right')).toContainText('Richtig')
  await page.getByRole('button', { name: 'بعدی', exact: true }).click()

  // The choice offers its three options in German.
  await expect(main(page).locator('.question-sentence [lang="de"]')).toHaveText('Wer sagt Satz zwei?')
  for (const option of ['Tom', 'Anna', 'Niemand']) {
    await expect(main(page).getByRole('radio', { name: option, exact: true })).toBeVisible()
  }
})

// --- Kept on the device ---

test('a conversation that is left during its items goes on at the same item, with the options as they stood', async ({
  page,
}) => {
  await openItems(page)
  await answerItem(page, 'wrong')
  await goOnFromItem(page)
  // The second item is the choice: its three options stand in an order drawn for this visit.
  expect((await itemOnScreen(page)).id).toBe('i2')
  const options = await main(page).getByRole('radio').locator('xpath=..').allTextContents()
  expect(options).toHaveLength(3)

  // Leave by a link, come back by the tree.
  await page.getByRole('link', { name: 'Progress', exact: true }).click()
  await page.goto('./')
  // Nothing is done yet, so the row still says "Start".
  await main(page)
    .getByRole('link', { name: new RegExp(TITLE) })
    .click()

  // Straight at the item that was left, not at the recording.
  await expect(numberOfItem(page)).toHaveText('Question 2 of 4')
  expect((await itemOnScreen(page)).id).toBe('i2')
  expect(await main(page).getByRole('radio').locator('xpath=..').allTextContents()).toEqual(options)
  await expect(main(page)).toContainText('You are going on with the questions you began earlier.')

  // After a reload too. The missed first item still comes back last, and the first-try score counts it.
  await page.reload()
  expect((await itemOnScreen(page)).id).toBe('i2')
  const asked = await answerItems(page, () => 'right')
  expect(asked).toEqual(['i2', 'i3', 'i4', 'i1'])
  await expect(conversationResult(page)).toContainText('3 of 4 right at the first try')

  // Ended, it is not kept any more: the page opens on the recording again.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Play the recording' })).toBeVisible()
  await expect(main(page)).not.toContainText('You are going on with the questions you began earlier.')
})

test('a conversation kept by an earlier visit can be started again from the recording', async ({ page }) => {
  await startWithKeptConversation(page, ['right', 'wrong'])
  await expect(numberOfItem(page)).toHaveText('Question 3 of 4')

  await page.getByRole('button', { name: 'Start again' }).click()

  await expect(page.getByRole('button', { name: 'Play the recording' })).toBeVisible()
  await page.getByRole('button', { name: 'Go to the questions' }).click()
  await expect(numberOfItem(page)).toHaveText('Question 1 of 4')
  await page.reload()
  // Nothing of the earlier answers is left.
  await expect(page.getByRole('button', { name: 'Play the recording' })).toBeVisible()
})

test('changing the language during the items keeps the place and brings the item in the new language', async ({
  page,
}) => {
  await openItems(page)
  await answerItem(page, 'right')
  await goOnFromItem(page)
  await expect(main(page)).toContainText('Where does Tom come from?')

  await page.getByRole('button', { name: 'Deutsch' }).click()

  await expect(numberOfItem(page)).toContainText('2')
  expect((await itemOnScreen(page)).id).toBe('i2')
  await expect(main(page)).toContainText('Woher kommt Tom?')
  await expect(main(page).getByRole('radio', { name: 'Aus Bremen', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'English' }).click()
  await expect(numberOfItem(page)).toHaveText('Question 2 of 4')
  await expect(main(page)).toContainText('Where does Tom come from?')
})

// --- Un-marking ---

test('a done conversation can be marked as not done on its page, like any topic', async ({ page }) => {
  await openItems(page)
  await answerItems(page, () => 'right')
  await expect(main(page).locator('.page-head')).toContainText('Done')

  await page.getByRole('button', { name: 'Mark as not done' }).click()
  await page.getByRole('button', { name: 'Yes, mark as not done' }).click()

  await expect(main(page).locator('.page-head')).not.toContainText('Done')
  await page.goto('./')
  await expect(rowOf(main(page), TITLE)).toContainText('Continue')
})

// --- Persian ---

test('in Persian the line about the place, the items and the feedback read right to left, with the German left to right', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  await page.goto(CONVERSATION_PAGE)
  await page.getByRole('button', { name: 'فارسی' }).click()

  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('گفت‌وگوی آزمایشی با همسایهٔ تازه')
  await expect(main(page).locator('.page-head')).toContainText('گفت‌وگوها')
  // The line about the place.
  const setting = main(page).getByText(conversation.setting.fa)
  await expect(setting).toBeVisible()
  expect(await readsLeftToRight(setting)).toBe(false)
  await expect(setting).toHaveCSS('direction', 'rtl')

  // The text of the talk is German: left to right, each speaker at the start of the line.
  await page.getByRole('button', { name: 'نمایش متن' }).click()
  const line = linesShown(page, 'آنچه گفته می‌شود').first()
  await expect(line).toContainText(FIRST_LINE)
  expect(await readsLeftToRight(line.locator('[lang="de"]').first())).toBe(true)
  expect(await startsOnTheRight(line.locator('.transcript-speaker'))).toBe(false)

  // The items are in Persian: an A1 conversation.
  await page.getByRole('button', { name: 'رفتن به سؤال‌ها' }).click()
  const first = await itemOnScreen(page)
  const prompt = main(page).getByText(first.prompt.fa)
  await expect(prompt).toBeVisible()
  expect(await readsLeftToRight(prompt)).toBe(false)
  await expect(prompt).toHaveCSS('direction', 'rtl')
  await expect(main(page).getByRole('radio', { name: 'درست', exact: true })).toBeVisible()
  await expect(main(page).getByRole('radio', { name: 'غلط', exact: true })).toBeVisible()

  // The feedback: Persian from the right, the German sentence it quotes and the deciding line from the left.
  await answerItem(page, 'wrong', IN_PERSIAN)
  const reason = feedback(page).locator('.feedback-reason')
  await expect(reason).toContainText('آنا می‌پرسد')
  expect(await readsLeftToRight(reason)).toBe(false)
  const quoted = reason.locator('[lang="de"]').first()
  await expect(quoted).toHaveText('Wohnst du auch hier?')
  await expect(quoted).toHaveAttribute('dir', 'ltr')
  expect(await readsLeftToRight(quoted)).toBe(true)
  const deciding = feedback(page).locator('.conversation-line [lang="de"]').first()
  await expect(deciding).toContainText(conversation.lines[first.line - 1]?.de ?? '')
  expect(await readsLeftToRight(deciding)).toBe(true)
  expect(await sidewaysScroll(page)).toBe(0)

  // The second item's options are Persian too, and the result is in Persian.
  await goOnFromItem(page, IN_PERSIAN)
  await expect(main(page).getByRole('radio', { name: 'از برمن', exact: true })).toBeVisible()
  await answerItems(page, () => 'right', IN_PERSIAN)
  const result = page.getByRole('region', { name: 'گفت‌وگو تمام شد' })
  await expect(result).toContainText('۳')
  await expect(result).toContainText('حالا می‌توانید فعل‌های آزمایشی را با')
  expect(await sidewaysScroll(page)).toBe(0)
})
