import type { Page } from '@playwright/test'
import { readsLeftToRight, startsOnTheRight } from './direction.ts'
import { listen } from './listening.ts'
import {
  answerItems,
  CONVERSATION,
  CONVERSATION_PAGE,
  fixtureConversation,
  linesRead,
  newWordsListed,
  numberOfYourLine,
  openStep,
  recordingOf,
  roles,
  savedProgress,
  steps,
  yourLine,
} from './taking-a-conversation.ts'
import { reportedIssue, reportLink } from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * The last two steps of a conversation's page (spec #248), and its slower
 * switch. *Read*: every line with its speaker, a play button and, when the
 * learner asks, its translation; the new words marked and listed. *Speak*:
 * the learner takes one role and the app plays the other. The fixture's
 * published conversation is A1: Anna and Tom, seven lines, the new words
 * *Stock* and *morgen*.
 */
const main = (page: Page) => page.getByRole('main')

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

// --- The slower switch ---

test('the slower switch plays the recording and the play buttons of this page at three quarters of the speed, in the same voice; it is still set after a reload, and other pages play as before', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const heard = await listen(page)
  const speeds = async () => (await heard()).speeds
  const SLOWER = { rate: 0.75, pitchKept: true }
  await page.goto(CONVERSATION_PAGE)

  // Not set on a first visit: a line plays at the speed of its recording.
  const slower = page.getByRole('switch', { name: 'Slower' })
  await expect(slower).not.toBeChecked()
  await openStep(page, 'Read')
  await linesRead(page).nth(3).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await speeds()).map(({ rate }) => rate)).toEqual([1])

  // Set, the play button of a line plays at three quarters of the speed, with the pitch kept.
  await slower.check()
  await linesRead(page).nth(3).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await speeds()).length).toBe(2)
  expect((await speeds()).at(-1)).toEqual(SLOWER)

  // So does every line of the recording.
  await openStep(page, 'Listen')
  await page.getByRole('button', { name: 'Play the recording' }).click()
  await expect.poll(async () => (await speeds()).length, { timeout: 15_000 }).toBe(2 + conversation.lines.length)
  expect((await speeds()).slice(2)).toEqual(conversation.lines.map(() => SLOWER))

  // The choice is remembered on the device.
  await page.reload()
  await expect(slower).toBeChecked()
  await openStep(page, 'Read')
  await linesRead(page).first().getByRole('button', { name: 'Listen' }).click()
  await expect.poll(speeds).toEqual([SLOWER])

  // It is the switch of this page: the play button of an example on another page plays as it always did.
  await page.goto('./#/node/grammar-001')
  await expect(page.getByRole('switch', { name: 'Slower' })).toHaveCount(0)
  await page.getByRole('region', { name: 'Examples' }).getByRole('button', { name: 'Listen' }).first().click()
  await expect.poll(async () => (await speeds()).map(({ rate }) => rate)).toEqual([0.75, 1])

  // Switched off, the page plays at the speed of the recording again.
  await page.goto(CONVERSATION_PAGE)
  await slower.uncheck()
  await openStep(page, 'Read')
  await linesRead(page).first().getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await speeds()).map(({ rate }) => rate)).toEqual([0.75, 1, 1])
  await page.reload()
  await expect(slower).not.toBeChecked()
})

// --- Read ---

test('the read step has every line with its speaker and a play button; one line’s translation opens and the others stay closed', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const heard = await listen(page)
  await page.goto(CONVERSATION_PAGE)

  // The four steps in their fixed order. Any of them can be opened at any time.
  await expect(steps(page).getByRole('listitem')).toHaveText([/Listen/, /Answer/, /Read/, /Speak/])
  await openStep(page, 'Read')
  await expect(steps(page).getByRole('button', { name: /Read/ })).toHaveAttribute('aria-current', 'step')

  const lines = linesRead(page)
  await expect(lines).toHaveCount(conversation.lines.length)
  for (const [index, line] of conversation.lines.entries()) {
    await expect(lines.nth(index)).toContainText(line.speaker)
    await expect(lines.nth(index)).toContainText(line.de)
    await expect(lines.nth(index).getByRole('button', { name: 'Listen' })).toBeVisible()
    // The German first: every translation is closed.
    await expect(lines.nth(index).getByRole('button', { name: 'Show the translation' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    await expect(main(page)).not.toContainText(line.en)
  }

  // The learner asks for the translation of the third line: it opens, and only it.
  await lines.nth(2).getByRole('button', { name: 'Show the translation' }).click()
  await expect(lines.nth(2)).toContainText('I live on the first floor. Where do you come from, Tom?')
  await expect(lines.nth(2).getByRole('button', { name: 'Hide the translation' })).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  for (const [index, line] of conversation.lines.entries()) {
    if (index !== 2) await expect(main(page)).not.toContainText(line.en)
  }
  // A second one opens beside it, and each closes on its own.
  await lines.nth(0).getByRole('button', { name: 'Show the translation' }).click()
  await expect(lines.nth(0)).toContainText('Hello, I am Anna. Do you live here too?')
  await lines.nth(2).getByRole('button', { name: 'Hide the translation' }).click()
  await expect(main(page)).not.toContainText('I live on the first floor.')
  await expect(lines.nth(0)).toContainText('Hello, I am Anna. Do you live here too?')

  // The play button of a line plays that line, in its speaker's voice.
  await lines.nth(1).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await heard()).played).toEqual([recordingOf(conversation)[1]])
  expect((await heard()).builtInSpeech).toEqual([])
  expect(await sidewaysScroll(page)).toBe(0)
})

test('a new word is marked in its lines and listed under the text with its meaning', async ({ page }) => {
  await page.goto(CONVERSATION_PAGE)
  await openStep(page, 'Read')

  const lines = linesRead(page)
  // "Stock" stands in the second and the third line, "morgen" in the last two. The first line has no new word.
  await expect(lines.nth(0).locator('mark')).toHaveCount(0)
  await expect(lines.nth(1).locator('mark')).toHaveText(['Stock'])
  await expect(lines.nth(2).locator('mark')).toHaveText(['Stock'])
  await expect(lines.nth(5).locator('mark')).toHaveText(['morgen'])
  await expect(lines.nth(6).locator('mark')).toHaveText(['morgen'])
  // The mark is a look and not only a colour.
  await expect(lines.nth(1).locator('mark')).toHaveCSS('font-weight', '500')

  const words = newWordsListed(page)
  await expect(words).toHaveCount(2)
  await expect(words.nth(0)).toContainText('Stock')
  await expect(words.nth(0)).toContainText('floor (of a house)')
  await expect(words.nth(1)).toContainText('morgen')
  await expect(words.nth(1)).toContainText('tomorrow')
  // The German definition is for a learner who reads simple German.
  await expect(main(page)).not.toContainText('eine Etage in einem Haus')
  expect(await sidewaysScroll(page)).toBe(0)
})

test('every line of the read step has the “report a problem” link, which names the conversation and the line', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  await page.goto(CONVERSATION_PAGE)
  await openStep(page, 'Read')

  for (const [index, line] of conversation.lines.entries()) {
    const link = reportLink(linesRead(page).nth(index))
    await expect(link).toHaveCount(1)
    await expect(link).toHaveText('Report a problem')
    const report = await reportedIssue(link)
    expect(report).toMatchObject({
      site: 'https://github.com',
      path: '/eqaderi/deutsch-tree/issues/new',
      node: CONVERSATION,
      line: String(index + 1),
      title: `Problem with line ${index + 1} of ${CONVERSATION}`,
    })
    // It names the line by who says it and what they say.
    expect(report.body).toContain(`${line.speaker}: ${line.de}`)
  }
})

test('in Persian the translations and the meanings read right to left, with the German left to right', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const third = conversation.lines[2]
  await page.goto(CONVERSATION_PAGE)
  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(steps(page, 'مرحله‌ها').getByRole('listitem')).toHaveText([/گوش دادن/, /جواب دادن/, /خواندن/, /حرف زدن/])
  await openStep(page, 'خواندن', 'مرحله‌ها')

  // The line is German: from the left, its play button and its speaker at the left edge.
  const line = linesRead(page, 'خواندن').nth(2)
  const german = line.locator('[lang="de"]').first()
  await expect(german).toContainText(third?.de ?? '')
  expect(await readsLeftToRight(german)).toBe(true)
  expect(await startsOnTheRight(line.locator('.transcript-speaker'))).toBe(false)
  expect(await startsOnTheRight(line.getByRole('button', { name: 'گوش دادن' }))).toBe(false)

  // Its translation is Persian: from the right.
  await line.getByRole('button', { name: 'نمایش ترجمه' }).click()
  const translation = line.getByText(third?.fa ?? '')
  await expect(translation).toBeVisible()
  expect(await readsLeftToRight(translation)).toBe(false)
  await expect(translation).toHaveCSS('direction', 'rtl')
  await expect(line.getByRole('button', { name: 'پنهان کردن ترجمه' })).toBeVisible()
  // The others stay closed.
  await expect(main(page)).not.toContainText(conversation.lines[0]?.fa ?? '')

  // A new word: the German word from the left, at the start of its row, which is the right; its meaning from the right.
  const word = newWordsListed(page, 'کلمه‌های جدید').first()
  await expect(word.locator('[lang="de"]')).toHaveText('Stock')
  expect(await readsLeftToRight(word.locator('[lang="de"]'))).toBe(true)
  expect(await startsOnTheRight(word.locator('[lang="de"]'))).toBe(true)
  const meaning = word.getByText('طبقه')
  expect(await readsLeftToRight(meaning)).toBe(false)
  await expect(meaning).toHaveCSS('direction', 'rtl')
  expect(await sidewaysScroll(page)).toBe(0)

  // The speak step, from memory: the learner's line is its Persian translation, and the German opens from the left.
  await page.getByRole('switch', { name: 'با صدا' }).uncheck()
  await openStep(page, 'حرف زدن', 'مرحله‌ها')
  await roles(page, 'نقش خودتان را انتخاب کنید').getByRole('button', { name: 'Tom' }).click()
  for (const own of [1, 3, 5]) {
    await expect(yourLine(page, /^جملهٔ خودتان را بلند بگویید/)).toContainText(conversation.lines[own]?.de ?? '')
    expect(await sidewaysScroll(page)).toBe(0)
    await page.getByRole('button', { name: 'بعدی', exact: true }).click()
  }
  await page.getByRole('button', { name: 'حالا از حفظ' }).click()
  const mine = yourLine(page, /^جملهٔ خودتان را به آلمانی بگویید/)
  const meant = mine.getByText(conversation.lines[1]?.fa ?? '')
  await expect(meant).toBeVisible()
  expect(await readsLeftToRight(meant)).toBe(false)
  await expect(main(page)).not.toContainText(conversation.lines[1]?.de ?? '')
  await mine.getByRole('button', { name: 'نمایش جملهٔ آلمانی' }).click()
  const opened = mine.locator('[lang="de"]')
  await expect(opened).toHaveText(conversation.lines[1]?.de ?? '')
  expect(await readsLeftToRight(opened)).toBe(true)
  const marks = mine.getByRole('group', { name: 'جملهٔ شما چقدر به این نزدیک بود؟' })
  await expect(marks.getByRole('button')).toHaveText(['درست گفتم', 'تقریباً', 'هنوز نه'])
  expect(await sidewaysScroll(page)).toBe(0)
})

test('in simple German the read step has no translation and explains the new words in German, and the speak step has one pass', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  await page.goto(CONVERSATION_PAGE)
  await page.getByRole('button', { name: 'Deutsch' }).click()
  await openStep(page, 'Lesen', 'Schritte')

  // The lines, and nothing to open under them: only the report of a problem.
  const lines = linesRead(page, 'Lesen')
  await expect(lines).toHaveCount(conversation.lines.length)
  await expect(lines.first()).toContainText(conversation.lines[0]?.de ?? '')
  await expect(main(page).getByRole('button', { name: /Übersetzung/ })).toHaveCount(0)
  await expect(reportLink(lines.first())).toHaveText('Problem melden')
  for (const line of conversation.lines) {
    await expect(main(page)).not.toContainText(line.en)
    await expect(main(page)).not.toContainText(line.fa)
  }

  // A new word is explained by its German definition, not by a meaning in another language.
  const words = newWordsListed(page, 'Neue Wörter')
  await expect(words).toHaveCount(2)
  await expect(words.nth(0)).toContainText('Stock')
  await expect(words.nth(0)).toContainText('eine Etage in einem Haus')
  await expect(words.nth(1)).toContainText('am Tag nach heute')
  await expect(main(page)).not.toContainText('floor (of a house)')
  await expect(main(page)).not.toContainText('طبقه')

  // Speaking: the lines are read aloud, and that is all. Without a translation there is nothing to say a line from.
  await openStep(page, 'Sprechen', 'Schritte')
  await roles(page, 'Wähle deine Rolle').getByRole('button', { name: 'Anna' }).click()
  for (const own of [0, 2, 4, 6]) {
    await expect(numberOfYourLine(page)).toContainText('Laut lesen')
    await expect(yourLine(page, /^Sag deinen Satz laut/)).toContainText(conversation.lines[own]?.de ?? '')
    await page.getByRole('button', { name: 'Weiter', exact: true }).click()
  }
  await expect(main(page)).toContainText('Du hast alle deine Sätze laut gelesen.')
  await expect(page.getByRole('button', { name: 'Jetzt aus dem Kopf' })).toHaveCount(0)
  // The role can be spoken once more, or the other one taken.
  await expect(page.getByRole('button', { name: 'Noch einmal von vorn' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rolle wechseln' })).toBeVisible()
})

// --- Speak ---

test('with the sound switched off the speak step shows the partner’s lines as text, and nothing plays by itself', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const said = conversation.lines
  const files = recordingOf(conversation)
  const heard = await listen(page)
  await page.goto(CONVERSATION_PAGE)

  await page.getByRole('switch', { name: 'With sound' }).uncheck()
  // Speaking needs no sound: the step is still offered. Listening is not.
  await expect(steps(page).getByRole('listitem')).toHaveText([/Answer/, /Read/, /Speak/])
  await openStep(page, 'Speak')
  await roles(page).getByRole('button', { name: 'Tom' }).click()

  // Anna's line is read, with her name, and the app waits at Tom's line at once.
  await expect(main(page).getByText(`Anna ${said[0]?.de}`)).toBeVisible()
  await expect(yourLine(page)).toContainText(said[1]?.de ?? '')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(main(page).getByText(`Anna ${said[2]?.de}`)).toBeVisible()
  await expect(main(page)).not.toContainText(said[0]?.de ?? '')
  await expect(yourLine(page)).toContainText(said[3]?.de ?? '')
  expect((await heard()).played).toEqual([])

  // A line can still be played by its own button, when the learner presses it.
  await main(page).getByRole('button', { name: 'Listen' }).first().click()
  await expect.poll(async () => (await heard()).played).toEqual([files[2]])

  // With the sound back, the partner is heard and not read: the next line of Anna plays.
  await page.getByRole('switch', { name: 'With sound' }).check()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect.poll(async () => (await heard()).played).toEqual([files[2], files[4]])
  await expect(main(page)).not.toContainText(said[4]?.de ?? '')
  await expect(yourLine(page)).toContainText(said[5]?.de ?? '')
})

test('a partner’s line that cannot be played is shown as text, and the app waits at the learner’s line all the same', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  // A device that gets no sound: every recording fails to load.
  await page.route('**/content/audio/**', (route) => route.fulfill({ status: 404 }))
  await page.goto(CONVERSATION_PAGE)
  await openStep(page, 'Speak')
  await roles(page).getByRole('button', { name: 'Tom' }).click()

  await expect(main(page).getByText(`Anna ${conversation.lines[0]?.de}`)).toBeVisible()
  await expect(yourLine(page)).toContainText(conversation.lines[1]?.de ?? '')
})

test('speaking a role: the app plays the partner’s line and waits at the learner’s, first to read aloud and then from memory with a mark; nothing is saved', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const said = conversation.lines
  const files = recordingOf(conversation)
  const heard = await listen(page)
  const played = async () => (await heard()).played

  // A learner who has done the conversation: the progress holds it.
  await page.goto(CONVERSATION_PAGE)
  await page.getByRole('button', { name: 'Go to the questions' }).click()
  await answerItems(page, () => 'right')
  await expect(main(page).locator('.page-head')).toContainText('Done')
  const before = await savedProgress(page)
  expect(before).toContain(CONVERSATION)

  await openStep(page, 'Speak')
  // The two speakers are the two roles. Nothing plays before the learner has chosen.
  await expect(roles(page).getByRole('button')).toHaveText(['Anna', 'Tom'])
  await roles(page).getByRole('button', { name: 'Tom' }).click()

  // First pass. Anna speaks first: her line plays, and it is heard, not read.
  await expect.poll(played).toEqual([files[0]])
  await expect(main(page)).not.toContainText(said[0]?.de ?? '')
  // Then the app waits at Tom's line, in German, to read aloud. He has three of the seven lines.
  await expect(numberOfYourLine(page)).toContainText('Your line 1 of 3')
  await expect(numberOfYourLine(page)).toContainText('Read aloud')
  await expect(yourLine(page)).toContainText(said[1]?.de ?? '')
  await expect(main(page)).not.toContainText(said[1]?.en ?? '')
  // The learner says it, then presses to hear it. Nothing went on by itself meanwhile.
  await yourLine(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(played).toEqual([files[0], files[1]])
  await page.getByRole('button', { name: 'Next', exact: true }).click()

  await expect.poll(played).toEqual([files[0], files[1], files[2]])
  await expect(numberOfYourLine(page)).toContainText('Your line 2 of 3')
  await expect(numberOfYourLine(page)).toBeFocused()
  await expect(yourLine(page)).toContainText(said[3]?.de ?? '')
  await expect(main(page)).not.toContainText(said[1]?.de ?? '')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect.poll(played).toEqual([files[0], files[1], files[2], files[4]])
  await expect(yourLine(page)).toContainText(said[5]?.de ?? '')
  await page.getByRole('button', { name: 'Next', exact: true }).click()

  // Anna has the last word. Then the pass is over, and the second one is offered.
  await expect.poll(played).toEqual([files[0], files[1], files[2], files[4], files[6]])
  await expect(main(page)).toContainText('You have read all your lines aloud.')
  await page.getByRole('button', { name: 'Now from memory' }).click()

  // Second pass. Anna's line plays again; Tom's line is its translation only.
  await expect.poll(async () => (await played()).length).toBe(6)
  await expect(numberOfYourLine(page)).toContainText('Your line 1 of 3')
  await expect(numberOfYourLine(page)).toContainText('From memory')
  await expect(yourLine(page)).toContainText('Yes, on the second floor. My name is Tom.')
  await expect(main(page)).not.toContainText(said[1]?.de ?? '')
  // The learner goes on with a mark, as in "say it in German": there is no way past the line without one.
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await yourLine(page).getByRole('button', { name: 'Show the German sentence' }).click()
  await expect(yourLine(page)).toContainText(said[1]?.de ?? '')
  await yourLine(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await played()).at(-1)).toBe(files[1])
  const marks = yourLine(page).getByRole('group', { name: 'How close were you?' })
  await expect(marks.getByRole('button')).toHaveText(['I had it', 'Almost', 'Not yet'])
  await marks.getByRole('button', { name: 'Almost' }).click()
  // The mark stands where the three buttons were.
  await expect(yourLine(page).getByRole('button', { name: 'Almost' })).toHaveCount(0)
  await expect(yourLine(page)).toContainText('Almost')
  // The three buttons are gone: the keyboard is on the button that goes on.
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeFocused()
  await page.getByRole('button', { name: 'Next', exact: true }).click()

  for (const [line, mark] of [
    [3, 'I had it'],
    [5, 'Not yet'],
  ] as const) {
    await expect(yourLine(page)).toContainText(said[line]?.en ?? '')
    await yourLine(page).getByRole('button', { name: 'Show the German sentence' }).click()
    await yourLine(page).getByRole('button', { name: mark }).click()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }

  // The end of the second pass says how the learner marked the three lines.
  await expect(main(page)).toContainText('You have said all your lines from memory.')
  const marked = main(page).getByRole('list', { name: 'How close were you?' }).getByRole('listitem')
  await expect(marked).toHaveText([/I had it.*1/, /Almost.*1/, /Not yet.*1/])
  expect(await sidewaysScroll(page)).toBe(0)

  // The other role, from the start: Anna has the first word, so nothing plays and her line stands there at once.
  const heardSoFar = (await played()).length
  await page.getByRole('button', { name: 'Change roles' }).click()
  await expect(page.getByRole('heading', { name: 'Speak' })).toBeFocused()
  await roles(page).getByRole('button', { name: 'Anna' }).click()
  await expect(numberOfYourLine(page)).toContainText('Your line 1 of 4')
  await expect(numberOfYourLine(page)).toContainText('Read aloud')
  await expect(yourLine(page)).toContainText(said[0]?.de ?? '')
  expect((await played()).length).toBe(heardSoFar)

  // The step is offered, never demanded, and it leaves no trace: the progress is as it was before.
  expect(await savedProgress(page)).toBe(before)
  await page.reload()
  await expect(main(page).locator('.page-head')).toContainText('Done')
  expect(await savedProgress(page)).toBe(before)
})
