import type { Page } from '@playwright/test'
import { REVIEW_SETTINGS } from '../../src/learning-engine/index.ts'
import { listen } from './listening.ts'
import { morningOf, progressWithChecks, startWithProgress } from './saved-progress.ts'
import {
  CONVERSATION_PAGE,
  fixtureConversation,
  numberOfYourLine,
  openStep,
  recordingOf,
  roles,
  savedProgress,
  yourLine,
} from './taking-a-conversation.ts'
import {
  answerAndGoOn,
  ENGLISH,
  feedback,
  questionOnScreen,
  selfMark,
  showTheGerman,
  waitsForAnswer,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * "Record yourself": where the learner says German aloud, they can record
 * what they say and hear it beside the voice of the app. It is in the two
 * passes of a conversation's speak step and in "say it in German".
 *
 * The browser of these journeys has a microphone that is not real:
 * Chromium's own stand-in, which says yes to the question for the
 * microphone and records a tone. The fixture's conversation is Anna and Tom,
 * seven lines; Anna has the first word.
 */
test.use({
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  permissions: ['microphone'],
})

const main = (page: Page) => page.getByRole('main')

const sidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

/** The learner's own recording is no file of the content: the page plays it from its memory. */
const isOwnRecording = (played: string | undefined) => played !== undefined && !played.startsWith('audio/')

/**
 * Watches the microphone. Call it before the page loads. What it gives says
 * how many times the page asked for the microphone, and how many of the
 * microphones it was given are still open.
 */
async function watchMicrophone(page: Page): Promise<() => Promise<{ asked: number; open: number }>> {
  await page.addInitScript(() => {
    const given: MediaStream[] = []
    ;(window as unknown as { microphones: MediaStream[] }).microphones = given
    const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await ask(constraints)
      given.push(stream)
      return stream
    }
  })
  return () =>
    page.evaluate(() => {
      const given = (window as unknown as { microphones: MediaStream[] }).microphones
      const open = given.filter((stream) => stream.getTracks().some((track) => track.readyState === 'live'))
      return { asked: given.length, open: open.length }
    })
}

/** Records for a moment at the button that is on the page under `name`, and ends the recording. */
async function record(page: Page, name: 'Record yourself' | 'Record again'): Promise<void> {
  await main(page).getByRole('button', { name }).click()
  await expect(main(page).getByRole('status').filter({ hasText: 'Recording. It stays on this device.' })).toBeVisible()
  // Long enough for the recorder to hold some sound.
  await page.waitForTimeout(300)
  await main(page).getByRole('button', { name: 'Stop recording' }).click()
}

test('reading a line aloud, the learner records it, hears their own voice and then the voice of the app; the recording is gone at the next line and nothing is saved', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const files = recordingOf(conversation)
  const heard = await listen(page)
  const microphone = await watchMicrophone(page)
  await page.goto(CONVERSATION_PAGE)
  const before = await savedProgress(page)

  // The step says that a line can be recorded, and where the recording stays. Nothing asks for the microphone yet.
  await openStep(page, 'Speak')
  await expect(main(page)).toContainText('You can record each of your lines')
  await expect(main(page)).toContainText('A recording stays on this device')
  await roles(page).getByRole('button', { name: 'Anna' }).click()
  await expect(yourLine(page)).toContainText(conversation.lines[0]?.de ?? '')
  expect((await microphone()).asked).toBe(0)

  // Nothing is recorded: there is nothing to hear but the voice of the app.
  await expect(yourLine(page).getByRole('button', { name: 'Hear yourself' })).toHaveCount(0)
  await main(page).getByRole('button', { name: 'Record yourself' }).click()
  // While the recording runs the page says so, and the one button ends it.
  await expect(
    yourLine(page).getByRole('status').filter({ hasText: 'Recording. It stays on this device.' }),
  ).toBeVisible()
  await expect(yourLine(page).getByRole('button', { name: 'Record yourself' })).toHaveCount(0)
  expect(await microphone()).toEqual({ asked: 1, open: 1 })
  await page.waitForTimeout(300)
  await yourLine(page).getByRole('button', { name: 'Stop recording' }).click()

  // The recording stands under the line. The microphone is let go at once.
  const mine = yourLine(page).getByRole('button', { name: 'Hear yourself' })
  await expect(mine).toBeVisible()
  await expect(yourLine(page).getByRole('button', { name: 'Record again' })).toBeVisible()
  await expect(yourLine(page)).not.toContainText('Recording.')
  expect(await microphone()).toEqual({ asked: 1, open: 0 })
  expect(await sidewaysScroll(page)).toBe(0)

  // The learner hears themselves as they spoke, also with the page set to slower; the voice of the app is slower.
  await page.getByRole('switch', { name: 'Slower' }).check()
  await mine.click()
  await expect.poll(async () => (await heard()).played.length).toBe(1)
  expect(isOwnRecording((await heard()).played[0])).toBe(true)
  expect((await heard()).speeds[0]?.rate).toBe(1)
  await yourLine(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await heard()).played).toHaveLength(2)
  expect((await heard()).played[1]).toBe(files[0])
  expect((await heard()).speeds[1]?.rate).toBe(0.75)

  // A new recording takes the place of the old one.
  await record(page, 'Record again')
  await expect(mine).toBeVisible()
  expect(await microphone()).toEqual({ asked: 2, open: 0 })
  await mine.click()
  await expect.poll(async () => (await heard()).played.length).toBe(3)
  expect(isOwnRecording((await heard()).played[2])).toBe(true)

  // The next line has no recording: the one of the first line went with it.
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(numberOfYourLine(page)).toContainText('Your line 2 of 4')
  await expect(yourLine(page)).toContainText(conversation.lines[2]?.de ?? '')
  await expect(yourLine(page).getByRole('button', { name: 'Hear yourself' })).toHaveCount(0)
  await expect(yourLine(page).getByRole('button', { name: 'Record yourself' })).toBeVisible()

  // Nothing of it is progress.
  expect(await savedProgress(page)).toBe(before)
})

test('saying a line from memory, the learner records it first: the recording stays beside the German sentence when it opens, to compare before the mark', async ({
  page,
}) => {
  const conversation = await fixtureConversation()
  const heard = await listen(page)
  await page.goto(CONVERSATION_PAGE)
  await openStep(page, 'Speak')
  await roles(page).getByRole('button', { name: 'Anna' }).click()
  // The first pass, without a recording: it is offered, never demanded.
  for (let line = 1; line <= 4; line += 1) {
    await expect(numberOfYourLine(page)).toContainText(`Your line ${line} of 4`)
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeEnabled()
    await page.getByRole('button', { name: 'Next', exact: true }).click()
  }
  await page.getByRole('button', { name: 'Now from memory' }).click()

  // Only the translation stands there. The learner says the line in German and records it.
  await expect(numberOfYourLine(page)).toContainText('From memory')
  await expect(yourLine(page)).toContainText(conversation.lines[0]?.en ?? '')
  await expect(main(page)).not.toContainText(conversation.lines[0]?.de ?? '')
  await record(page, 'Record yourself')
  const mine = yourLine(page).getByRole('button', { name: 'Hear yourself' })
  await expect(mine).toBeVisible()

  // The German sentence opens, and the recording is still there: first their own voice, then the voice of the app.
  await yourLine(page).getByRole('button', { name: 'Show the German sentence' }).click()
  await expect(yourLine(page)).toContainText(conversation.lines[0]?.de ?? '')
  await mine.click()
  await expect.poll(async () => (await heard()).played.filter(isOwnRecording)).toHaveLength(1)
  await yourLine(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await heard()).played.at(-1)).toBe(recordingOf(conversation)[0])

  // The mark is still the learner's own, and still what lets them go on.
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await yourLine(page)
    .getByRole('group', { name: 'How close were you?' })
    .getByRole('button', { name: 'Almost' })
    .click()
  await expect(mine).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeEnabled()
})

test('in "say it in German" the learner records the sentence, opens the German one and hears both; the mark alone is the answer', async ({
  page,
}) => {
  const NODE = 'grammar-001'
  const { questionsPerCheck } = REVIEW_SETTINGS
  const heard = await listen(page)
  // A learner whose check of the topic is due, with one passed check before it and the listening questions off:
  // the check then asks one sentence to say in German.
  await page.clock.setFixedTime(morningOf(0))
  await startWithProgress(page, await progressWithChecks(morningOf(0), { [NODE]: 1 }))
  await page.goto('./#/practice')
  await page.reload()
  await page.getByRole('switch', { name: 'Listening questions' }).click()

  let reached = false
  for (let answers = 0; answers < 2 * questionsPerCheck && !reached; answers += 1) {
    await expect(waitsForAnswer(page, ENGLISH)).toBeVisible()
    const question = await questionOnScreen(page)
    if (question.type === 'say-it-in-german') reached = true
    else await answerAndGoOn(page, question, 'right', ENGLISH)
  }
  expect(reached, 'the check asks a sentence to say in German').toBe(true)

  // The learner says the sentence and records it, before the German one is on the page.
  await record(page, 'Record yourself')
  const mine = main(page).getByRole('button', { name: 'Hear yourself' })
  await expect(mine).toBeVisible()
  await showTheGerman(page).click()
  await mine.click()
  await expect.poll(async () => (await heard()).played.filter(isOwnRecording)).toHaveLength(1)
  expect(await sidewaysScroll(page)).toBe(0)

  // The mark is the answer. With it the question is answered, and the recording has gone with it.
  await selfMark(page, ENGLISH.hadIt).click()
  await expect(feedback(page)).toContainText(ENGLISH.hadIt)
  await expect(mine).toHaveCount(0)
  await expect(main(page).getByRole('button', { name: /Record/ })).toHaveCount(0)
})

test('a learner who says no to the microphone is told so in words, and speaks the role as before', async ({ page }) => {
  // The browser's answer to a learner who says no, or whose settings do.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'))
  })
  const conversation = await fixtureConversation()
  await page.goto(CONVERSATION_PAGE)
  await openStep(page, 'Speak')
  await roles(page).getByRole('button', { name: 'Anna' }).click()

  await yourLine(page).getByRole('button', { name: 'Record yourself' }).click()
  await expect(
    yourLine(page).getByRole('status').filter({ hasText: 'did not let the app use the microphone' }),
  ).toBeVisible()
  // The button is still there, for a learner who allows it after all, and the step goes on without it.
  await expect(yourLine(page).getByRole('button', { name: 'Record yourself' })).toBeEnabled()
  await expect(yourLine(page).getByRole('button', { name: 'Hear yourself' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(yourLine(page)).toContainText(conversation.lines[2]?.de ?? '')
  // The next line does not repeat what the last one said.
  await expect(yourLine(page)).not.toContainText('microphone')
})

test('a browser that cannot record offers no recording, and the speak step is as it was', async ({ page }) => {
  await page.addInitScript(() => {
    // The journey takes the recorder out of the browser: an old browser has none.
    delete (window as { MediaRecorder?: unknown }).MediaRecorder
  })
  const conversation = await fixtureConversation()
  await page.goto(CONVERSATION_PAGE)
  await openStep(page, 'Speak')
  await expect(main(page)).toContainText('Take one of the two roles.')
  await expect(main(page)).not.toContainText('You can record')
  await roles(page).getByRole('button', { name: 'Anna' }).click()
  await expect(yourLine(page)).toContainText(conversation.lines[0]?.de ?? '')
  await expect(yourLine(page).getByRole('button', { name: 'Listen' })).toBeVisible()
  await expect(main(page).getByRole('button', { name: /Record/ })).toHaveCount(0)
})
