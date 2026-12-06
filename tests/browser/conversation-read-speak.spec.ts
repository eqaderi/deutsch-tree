import type { Page } from '@playwright/test'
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

// --- Speak ---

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
