import type { Page } from '@playwright/test'
import { listen } from './listening.ts'
import { CONVERSATION_PAGE, fixtureConversation, recordingOf } from './taking-a-conversation.ts'
import { expect, test } from './test.ts'

/**
 * The recording of a conversation has a place (the listen step): the page
 * says which line plays, and the learner goes to any other line with a
 * slider that has one step for each line, or one line back and forward.
 * The fixture's conversation is Anna and Tom, seven lines, each a quarter
 * of a second of silence.
 */
const main = (page: Page) => page.getByRole('main')
const place = (page: Page) => page.getByRole('slider', { name: 'Place in the recording' })
const back = (page: Page) => page.getByRole('button', { name: 'Back one line' })
const forward = (page: Page) => page.getByRole('button', { name: 'Forward one line' })
const playButton = (page: Page) => page.getByRole('button', { name: 'Play the recording' })
const stopButton = (page: Page) => page.getByRole('button', { name: 'Stop the recording' })

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/**
 * Holds one file of the recording back, so that the recording stands at
 * its line until the journey lets it go. Call it before the page loads.
 */
async function hold(page: Page, file: string): Promise<() => void> {
  let letGo = () => {}
  const held = new Promise<void>((resolve) => {
    letGo = resolve
  })
  await page.route(`**/content/${file}`, async (route) => {
    await held
    await route.continue()
  })
  return letGo
}

test('the recording says which line plays; stopped, it stays at that line and goes on from there, and at its end it is at the first line again', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const files = recordingOf(conversation)
  const heard = await listen(page)
  const played = async () => (await heard()).played
  const third = files[2] ?? ''
  const letThirdLineGo = await hold(page, third)
  await page.goto(CONVERSATION_PAGE)

  // Before anything plays the recording stands at its first line, and nothing is before that.
  await expect(main(page)).toContainText('Line 1 of 7')
  await expect(place(page)).toHaveAttribute('aria-valuetext', 'Line 1 of 7')
  await expect(back(page)).toBeDisabled()
  await expect(forward(page)).toBeEnabled()
  expect(await sidewaysScroll(page)).toBe(0)

  // It plays two lines and comes to the third.
  await playButton(page).click()
  await expect(main(page)).toContainText('Line 3 of 7')
  await expect(place(page)).toHaveValue('3')
  expect(await played()).toEqual(files.slice(0, 2))

  // The learner asks for the text: the line at which the recording stands is marked in it, and no other.
  await page.getByRole('button', { name: 'Show the text' }).click()
  const marked = page.getByRole('region', { name: 'What is said' }).locator('li[aria-current]')
  await expect(marked).toHaveCount(1)
  await expect(marked).toContainText(conversation.lines[2]?.de ?? '')

  // Stopped, it stays where it is.
  await stopButton(page).click()
  await expect(playButton(page)).toBeVisible()
  await expect(main(page)).toContainText('Line 3 of 7')
  await expect(marked).toContainText(conversation.lines[2]?.de ?? '')

  // Played again, it goes on from the start of that line to the end, not from the first line.
  letThirdLineGo()
  await playButton(page).click()
  await expect.poll(played, { timeout: 15_000 }).toEqual([...files.slice(0, 2), ...files.slice(2)])

  // At its end it stands at the first line again, and the next play is the whole recording.
  await expect(playButton(page)).toBeVisible()
  await expect(main(page)).toContainText('Line 1 of 7')
  await expect(marked).toHaveCount(0)
  await playButton(page).click()
  await expect.poll(async () => (await played()).length, { timeout: 15_000 }).toBe(2 * files.length)
  expect((await played()).slice(files.length)).toEqual(files)
})

test('the slider takes the recording to a line: it plays from that line on, with the keyboard too', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const files = recordingOf(conversation)
  const heard = await listen(page)
  const played = async () => (await heard()).played
  await page.goto(CONVERSATION_PAGE)

  // One step for each line.
  await expect(place(page)).toHaveAttribute('min', '1')
  await expect(place(page)).toHaveAttribute('max', String(conversation.lines.length))

  // Let go at line 5, the recording plays lines 5, 6 and 7. Nothing before them is heard.
  await place(page).fill('5')
  await expect.poll(played, { timeout: 15_000 }).toEqual(files.slice(4))
  await expect(playButton(page)).toBeVisible()

  // With the keyboard: the End key is the last line.
  await place(page).focus()
  await page.keyboard.press('End')
  await expect.poll(played, { timeout: 15_000 }).toEqual([...files.slice(4), ...files.slice(6)])
})

test('one line forward and one line back; back says the line that plays again once it has played for a moment', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const files = recordingOf(conversation)
  const heard = await listen(page)
  const played = async () => (await heard()).played
  const last = files.at(-1) ?? ''
  const letLastLineGo = await hold(page, last)
  await page.goto(CONVERSATION_PAGE)

  // Forward from the first line: the recording plays from the second, up to the last line, which is held.
  await forward(page).click()
  await expect(main(page)).toContainText('Line 7 of 7')
  expect(await played()).toEqual(files.slice(1, 6))
  // Nothing comes after the last line.
  await expect(forward(page)).toBeDisabled()

  // Back, in the first moments of a line: the line before it. Line 6 plays, and the recording is at line 7 again.
  await back(page).click()
  await expect.poll(played).toEqual([...files.slice(1, 6), files[5]])
  await expect(main(page)).toContainText('Line 7 of 7')

  // Back, when the line has played for a while: that line once more, from its start.
  await page.evaluate(() => {
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { get: () => 2, configurable: true })
  })
  letLastLineGo()
  await back(page).click()
  await expect.poll(played, { timeout: 15_000 }).toEqual([...files.slice(1, 6), files[5], last])
})

test('in Persian the recording still runs from left to right, as its German text does, and says its place in Persian', async ({
  page,
}) => {
  await page.goto(CONVERSATION_PAGE)
  await page.getByRole('button', { name: 'فارسی' }).click()

  await expect(page.getByRole('main')).toContainText('جملهٔ ۱ از ۷')
  const slider = page.getByRole('slider', { name: 'جای پخش در فایل صوتی' })
  await expect(slider).toHaveAttribute('aria-valuetext', 'جملهٔ ۱ از ۷')
  const backBox = await page.getByRole('button', { name: 'یک جمله عقب' }).boundingBox()
  const sliderBox = await slider.boundingBox()
  const forwardBox = await page.getByRole('button', { name: 'یک جمله جلو' }).boundingBox()
  expect(backBox?.x ?? 0).toBeLessThan(sliderBox?.x ?? 0)
  expect(sliderBox?.x ?? 0).toBeLessThan(forwardBox?.x ?? 0)
  expect(await sidewaysScroll(page)).toBe(0)
})
