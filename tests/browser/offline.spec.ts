import { stat } from 'node:fs/promises'
import { REVIEW_SETTINGS } from '../../src/learning-engine/index.ts'
import { addBook, openModule } from './exam-book.ts'
import { listen } from './listening.ts'
import { progressWithMisses, startWithProgress } from './saved-progress.ts'
import { keptForOffline } from './service-worker.ts'
import {
  answerItems,
  CONVERSATION_PAGE,
  conversationResult,
  fixtureConversation,
  recordingOf,
} from './taking-a-conversation.ts'
import { answerAndGoOn, checkButton, ENGLISH, isHeard, questionOnScreen, takeTest } from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * The app with no connection: after a first visit, the service worker has
 * kept the whole site, so every page, recording and search works offline.
 * An added book is kept in the browser itself, so it works offline too.
 * The other journeys block the worker (playwright.config.ts); these need it.
 */
test.use({ serviceWorkers: 'allow' })

/** The audio of "Ich wohne in Berlin.", the first example of the fixture node grammar-001 (see audio.spec.ts). */
const ICH_WOHNE_IN_BERLIN = 'audio/8300469c1218c061.mp3'

test('after a first visit, with no connection, another topic opens, its German plays and search finds topics', async ({
  page,
  context,
}) => {
  const heard = await listen(page)
  await page.goto('./')
  await expect(page.getByRole('main').getByRole('link', { name: /Fixture verbs/ })).toBeVisible()
  await keptForOffline(page)

  await context.setOffline(true)
  // The page itself comes from what the worker kept.
  await page.reload()
  await expect(page.getByRole('main').getByRole('link', { name: /Fixture verbs/ })).toBeVisible()

  await page
    .getByRole('main')
    .getByRole('link', { name: /Fixture verbs/ })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
  await page.getByRole('region', { name: 'Examples' }).getByRole('button', { name: 'Listen' }).first().click()
  await expect.poll(async () => (await heard()).played).toEqual([ICH_WOHNE_IN_BERLIN])

  await page.getByRole('link', { name: 'Search' }).click()
  await page.getByRole('searchbox', { name: 'Search all topics' }).fill('fixture verbs')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
})

test('with no connection, a mock exam opens', async ({ page, context }) => {
  await page.goto('./')
  await keptForOffline(page)

  await context.setOffline(true)
  await page.goto('./#/mock-exams/mock-exam-1/lesen')
  await expect(page.getByRole('heading', { level: 1, name: /Reading/ })).toBeVisible()
  await page.getByRole('checkbox', { name: /Use the time limit/ }).uncheck()
  await page.getByRole('button', { name: 'Start the module' }).click()
  await expect(page.getByRole('navigation', { name: 'Parts' })).toBeVisible()
})

test('with no connection, a session of today’s practice starts and ends', async ({ page, context }) => {
  // The learner finished a topic some days ago and missed two questions: they are due, and so is the topic's check.
  const { gaps, firstStepWhenNotMissed, questionsPerCheck } = REVIEW_SETTINGS
  const whenTheCheckIsDue = new Date(Date.now() - (gaps[firstStepWhenNotMissed] ?? 0) * 24 * 60 * 60 * 1000)
  const due = 2 + questionsPerCheck
  await startWithProgress(page, await progressWithMisses(whenTheCheckIsDue, { 'grammar-001': 2 }))
  await keptForOffline(page)

  await context.setOffline(true)
  await page.reload()
  const panel = page.getByRole('region', { name: 'Your next topic' })
  await expect(panel).toContainText(`${due} questions to repeat`)
  await panel.getByRole('link', { name: 'Start today’s practice' }).click()

  // The topic whose questions the session asks comes from what the worker kept.
  await takeTest(page, () => 'right', { node: null })
  await expect(page.getByRole('heading', { name: 'Session finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText(`${due} of ${due} right at the first try`)
  await page.getByRole('region', { name: 'Session finished' }).getByRole('link', { name: 'All topics' }).click()
  await expect(panel).not.toContainText('to repeat')
})

test('with no connection, a round with listening questions starts and ends, and its sentences play', async ({
  page,
  context,
}) => {
  const heard = await listen(page)
  await page.goto('./')
  await keptForOffline(page)

  await context.setOffline(true)
  // The topic, its listening questions and their recordings all come from what the worker kept.
  await page.goto('./#/node/grammar-103/test')
  await expect(page.getByText(ENGLISH.questionOf(1, 12))).toBeVisible()
  let sentences = 0
  for (let came = 'question'; came === 'question'; ) {
    await expect(checkButton(page)).toBeVisible()
    const question = await questionOnScreen(page)
    if (isHeard(question)) {
      sentences += 1
      await page.getByRole('main').locator('fieldset').getByRole('button', { name: 'Listen' }).click()
      await expect.poll(async () => (await heard()).played).toHaveLength(sentences)
    }
    came = await answerAndGoOn(page, question, 'right')
  }

  expect(sentences).toBe(2)
  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('12 of 12 right at the first try')
})

test('with no connection, a conversation plays and ends', async ({ page, context }) => {
  const conversation = await fixtureConversation()
  const heard = await listen(page)
  await page.goto('./')
  await keptForOffline(page)

  await context.setOffline(true)
  // The conversation, the recordings of its lines and the line of its chapter all come from what the worker kept.
  await page.goto(CONVERSATION_PAGE)
  await page.getByRole('button', { name: 'Play the recording' }).click()
  await expect.poll(async () => (await heard()).played, { timeout: 15_000 }).toEqual(recordingOf(conversation))

  await page.getByRole('button', { name: 'Go to the questions' }).click()
  await answerItems(page, () => 'right')

  await expect(conversationResult(page)).toContainText('4 of 4 right at the first try')
  await expect(conversationResult(page)).toContainText('This topic is now done.')
  await expect(conversationResult(page)).toContainText('You can now use the fixture verbs with ich and du.')
  await page.reload()
  await expect(page.getByRole('main').locator('.page-head')).toContainText('Done')
})

test('with no connection, a recording is given in parts when asked for a part, as iOS Safari asks', async ({
  page,
  context,
}) => {
  const { size } = await stat(`.browser-test/site/content/${ICH_WOHNE_IN_BERLIN}`)
  await page.goto('./')
  await keptForOffline(page)

  await context.setOffline(true)
  const answer = await page.evaluate(async (file) => {
    const response = await fetch(`content/${file}`, { headers: { Range: 'bytes=0-1' } })
    return {
      status: response.status,
      range: response.headers.get('content-range'),
      bytes: (await response.arrayBuffer()).byteLength,
    }
  }, ICH_WOHNE_IN_BERLIN)

  expect(answer).toEqual({ status: 206, range: `bytes 0-1/${size}`, bytes: 2 })
})

test('with no connection, a module of an added book opens with its pages and plays its recordings', async ({
  page,
  context,
}) => {
  await page.goto('./#/packs')
  await keptForOffline(page)
  await addBook(page)
  await expect(page.getByRole('region', { name: 'Fixture book' })).toBeVisible()

  await context.setOffline(true)
  await page.reload()
  await openModule(page, 'Hören')

  const pages = page.getByRole('region', { name: 'Pages of the book' })
  await expect(
    pages
      .getByRole('figure')
      .first()
      .getByText(/Fixture page \d+/),
  ).toBeAttached()
  const audio = page.getByRole('region', { name: 'Recording' }).locator('audio')
  await expect(audio).toHaveAttribute('src', /^blob:/)
  const duration = await audio.evaluate(
    (element: HTMLAudioElement) =>
      new Promise<number>((resolve, reject) => {
        if (element.readyState >= 1) resolve(element.duration)
        element.addEventListener('loadedmetadata', () => resolve(element.duration))
        element.addEventListener('error', () => reject(new Error(`audio error ${element.error?.code}`)))
        element.load()
      }),
  )
  expect(duration).toBeGreaterThan(0)
})
