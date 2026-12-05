import type { Page } from '@playwright/test'
import { audioFile, keyFor } from '../../src/content-model/audio.ts'
import { REVIEW_SETTINGS } from '../../src/learning-engine/index.ts'
import { readsLeftToRight, startsOnTheRight } from './direction.ts'
import { listen } from './listening.ts'
import { progressWithChecks, startWithProgress } from './saved-progress.ts'
import {
  answerAndGoOn,
  answerField,
  checkAnswer,
  checkButton,
  ENGLISH,
  type FixtureQuestion,
  type FixtureQuestionOf,
  feedback,
  goOn,
  isAskedAgain,
  PERSIAN,
  questionOnScreen,
  reportedIssue,
  reportLink,
  selfMark,
  showTheGerman,
  type TestWords,
  WRONG_TEXT,
  waitsForAnswer,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * The made questions of a node check: from its second check on, a check of
 * a done grammar or phrases topic asks two questions of the topic and one
 * made from an example of it. After one passed check that is a sentence to
 * hear and type, after two a sentence to say in German. The fixture's
 * recordings are silent files.
 *
 * The journeys begin on the day a check is due, with the checks before it
 * passed, and read the gaps from the settings.
 */
const NODE = 'grammar-001'
const OTHER_NODE = 'grammar-101'

const { gaps, questionsPerCheck } = REVIEW_SETTINGS
/** The days until a missed check is due again: the first step. */
const SOON = gaps[0] ?? 0

/** Nine in the morning on the day of the journeys, and on the days after it, on the learner's own clock. */
const morningOf = (day: number) => new Date(2026, 11, 1 + day, 9, 0)

const main = (page: Page) => page.getByRole('main')
/** The question as it is answered: what is in it cannot be changed once the answer is checked. */
const asked = (page: Page) => main(page).locator('fieldset').first()

/** Opens today's practice on the morning of `day`, as on a new visit. */
async function openPracticeOn(page: Page, day: number): Promise<void> {
  await page.clock.setFixedTime(morningOf(day))
  await page.goto('./#/practice')
  await page.reload()
  await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible()
}

/**
 * Answers the written questions on screen right, until the session asks a
 * made question of `type`, and leaves that one unanswered.
 */
async function upTo<Type extends 'hear-and-type' | 'say-it-in-german'>(
  page: Page,
  type: Type,
  words: TestWords = ENGLISH,
): Promise<FixtureQuestionOf<Type>> {
  for (let answers = 0; answers < 2 * questionsPerCheck; answers += 1) {
    await expect(waitsForAnswer(page, words)).toBeVisible()
    const question = await questionOnScreen(page)
    if (question.type === type) return question as FixtureQuestionOf<Type>
    if ((await answerAndGoOn(page, question, 'right', words)) === 'result') break
  }
  throw new Error(`the session asked no ${type} question`)
}

/** A heard sentence typed with one wrong word, in small letters and without its closing mark; and the word that is wrong. */
function withOneWrongWord(question: FixtureQuestion & { prompt: string }) {
  const words = question.prompt.replace(/[.?!]$/, '').split(' ')
  const [first = '', wrong = '', ...rest] = words
  return { typed: [first, WRONG_TEXT, ...rest].join(' ').toLowerCase(), wrong }
}

test('in a node check a learner hears a sentence and types it with one wrong word: the feedback shows the sentence with that word marked', async ({
  page,
}) => {
  const heard = await listen(page)
  await page.clock.setFixedTime(morningOf(0))
  await startWithProgress(page, await progressWithChecks(morningOf(0), { [NODE]: 1 }))
  await page.getByRole('link', { name: 'Start today’s practice', exact: true }).click()
  await expect(page.getByText(ENGLISH.questionOf(1, questionsPerCheck))).toBeVisible()

  // Two questions of the topic, then the sentence to hear. It is heard and not read.
  const question = await upTo(page, 'hear-and-type')
  expect(question.node).toBe(NODE)
  await expect(page.getByText(ENGLISH.questionOf(questionsPerCheck, questionsPerCheck))).toBeVisible()
  await expect(main(page)).toContainText('Listen and type the sentence.')
  await expect(main(page)).not.toContainText(question.prompt)
  await expect(checkButton(page)).toBeDisabled()
  await asked(page).getByRole('button', { name: 'Listen' }).click()
  const recording = audioFile(keyFor(question.audio, 'kerstin'))
  await expect.poll(async () => (await heard()).played).toEqual([recording])

  // One word is wrong. The others are found, without their capitals and without the closing mark.
  const { typed, wrong } = withOneWrongWord(question)
  await answerField(page).fill(typed)
  await checkAnswer(page)
  await expect(feedback(page)).toContainText(ENGLISH.answerIsWrong)
  await expect(feedback(page)).toContainText(question.prompt)
  await expect(feedback(page).locator('mark')).toHaveText([wrong])
  await expect(feedback(page).getByRole('definition')).toHaveText([typed])
  // The sentence can be heard again, and the link names the topic and the example.
  await feedback(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await heard()).played).toEqual([recording, recording])
  const issue = await reportedIssue(reportLink(page))
  expect(issue.node).toBe(NODE)
  expect(issue.body).toContain(`Example: ${question.prompt}`)

  // The miss is asked once more. Typed right, in small letters and without the mark at its end, it is right.
  expect(await goOn(page)).toBe('question')
  expect(await isAskedAgain(page)).toBe(true)
  await answerField(page).fill(question.prompt.replace(/[.?!]$/, '').toLowerCase())
  await checkAnswer(page)
  await expect(feedback(page)).toContainText(ENGLISH.answerIsRight)
  await expect(feedback(page).locator('mark')).toHaveCount(0)
  expect(await goOn(page)).toBe('result')
  await expect(main(page)).toContainText(`${questionsPerCheck - 1} of ${questionsPerCheck} right at the first try`)
})

test('with the listening questions switched off, the check asks for a sentence in German in place of the one to hear', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(0))
  await startWithProgress(page, await progressWithChecks(morningOf(0), { [NODE]: 1 }))
  await openPracticeOn(page, 0)
  await expect(page.getByText(ENGLISH.questionOf(1, questionsPerCheck))).toBeVisible()

  // This check has a sentence to hear, so the switch is there. Switched off, the session is drawn again.
  const listening = page.getByRole('switch', { name: 'Listening questions' })
  await expect(listening).toBeChecked()
  await listening.click()
  await expect(listening).not.toBeChecked()
  await expect(page.getByText(ENGLISH.questionOf(1, questionsPerCheck))).toBeVisible()

  // The learner reads the sentence in English and says it. "I had it" is right: three of three.
  const question = await upTo(page, 'say-it-in-german')
  await expect(asked(page)).toContainText(question.meaning.en)
  await expect(asked(page).getByRole('button', { name: 'Listen' })).toHaveCount(0)
  await showTheGerman(page).click()
  await expect(asked(page).getByText(question.prompt, { exact: true })).toBeVisible()
  await selfMark(page, ENGLISH.hadIt).click()
  await expect(feedback(page)).toContainText(ENGLISH.hadIt)
  expect(await goOn(page)).toBe('result')
  await expect(main(page)).toContainText(`${questionsPerCheck} of ${questionsPerCheck} right at the first try`)
})

/** The words of the test screens in simple German, as far as the journey below needs them. */
const GERMAN: TestWords = {
  ...ENGLISH,
  language: 'de',
  questionOf: (place, total) => `Frage ${place} von ${total}`,
  check: 'Prüfen',
  next: 'Weiter',
  seeResult: 'Zum Ergebnis',
}

test('changing to simple German in the middle of a session takes out the sentence to say in German: the check then asks a sentence to hear and type', async ({
  page,
}) => {
  await page.clock.setFixedTime(morningOf(0))
  await startWithProgress(page, await progressWithChecks(morningOf(0), { [NODE]: 2 }))
  await openPracticeOn(page, 0)
  // After two passed checks it is the turn of a sentence to say in German: it is read in English.
  const toSay = await upTo(page, 'say-it-in-german')
  await expect(asked(page)).toContainText(toSay.meaning.en)

  await page.getByRole('button', { name: 'Deutsch' }).click()

  // Simple German has no translation. The session is drawn again from what is still due: the check, from its first question.
  await expect(page.getByText(GERMAN.questionOf(1, questionsPerCheck))).toBeVisible()
  await expect(main(page)).not.toContainText(toSay.meaning.en)
  const toType = await upTo(page, 'hear-and-type', GERMAN)
  expect(toType.node).toBe(NODE)
  await expect(asked(page).getByRole('button', { name: 'Anhören' })).toBeVisible()
  expect(await answerAndGoOn(page, toType, 'right', GERMAN)).toBe('result')
  await expect(main(page)).toContainText(`${questionsPerCheck} von ${questionsPerCheck} beim ersten Mal richtig`)
})

test.describe('in Persian', () => {
  test.use({ firstLanguage: 'fa' })

  test('a learner reads a sentence in Persian, opens the German, plays it and marks "almost": the check is back at its first step', async ({
    page,
  }) => {
    const heard = await listen(page)
    await page.clock.setFixedTime(morningOf(0))
    await startWithProgress(page, await progressWithChecks(morningOf(0), { [NODE]: 2 }))
    await openPracticeOn(page, 0)
    await expect(page.getByText(PERSIAN.questionOf(1, questionsPerCheck))).toBeVisible()

    // The learner reads the sentence in Persian. The German is not there yet, and there is nothing to check.
    const question = await upTo(page, 'say-it-in-german', PERSIAN)
    expect(question.node).toBe(NODE)
    await expect(asked(page)).toContainText(question.meaning.fa)
    await expect(main(page)).not.toContainText(question.prompt)
    await expect(checkButton(page, PERSIAN)).toHaveCount(0)

    // They may type what they say. Then they open the German sentence and play it.
    await answerField(page).fill('ich wohne hier')
    await showTheGerman(page, PERSIAN).click()
    await expect(asked(page).getByText(question.prompt, { exact: true })).toBeVisible()
    await asked(page).getByRole('button', { name: 'گوش دادن' }).click()
    await expect.poll(async () => (await heard()).played).toEqual([audioFile(keyFor(question.audio, 'kerstin'))])

    // "Almost" is their own mark. The app has not read what they typed.
    await selfMark(page, PERSIAN.almost).click()
    await expect(feedback(page)).toContainText(PERSIAN.almost)
    await expect(feedback(page)).toContainText(question.prompt)
    await expect(feedback(page)).not.toContainText(PERSIAN.answerIsWrong)
    const issue = await reportedIssue(reportLink(page))
    expect(issue.node).toBe(NODE)
    expect(issue.body).toContain(`Example: ${question.prompt}`)

    // It counts as a miss: the sentence is asked once more, and the result counts two of three.
    expect(await goOn(page, PERSIAN)).toBe('question')
    expect(await isAskedAgain(page, PERSIAN)).toBe(true)
    expect(await answerAndGoOn(page, question, 'right', PERSIAN)).toBe('result')
    await expect(main(page)).toContainText('۲ از ۳ سؤال در بار اول درست')

    // The check is back at its first step: nothing is due today, and its three questions are due the next day.
    await openPracticeOn(page, 0)
    await expect(main(page)).toContainText('امروز چیزی برای مرور ندارید.')
    await openPracticeOn(page, SOON)
    await expect(page.getByText(PERSIAN.questionOf(1, questionsPerCheck))).toBeVisible()
  })

  test('both questions read right to left, with the German left to right', async ({ page }) => {
    await page.clock.setFixedTime(morningOf(0))
    // The second check of one topic hears and types; the third check of the other says it in German.
    await startWithProgress(page, await progressWithChecks(morningOf(0), { [NODE]: 1, [OTHER_NODE]: 2 }))
    await openPracticeOn(page, 0)
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByText(PERSIAN.questionOf(1, 2 * questionsPerCheck))).toBeVisible()
    const directionOf = (element: ReturnType<typeof asked>) =>
      element.evaluate((node) => getComputedStyle(node).direction)

    const met: string[] = []
    for (let place = 1; place <= 2 * questionsPerCheck; place += 1) {
      await expect(waitsForAnswer(page, PERSIAN)).toBeVisible()
      const question = await questionOnScreen(page)
      met.push(question.type)

      if (question.type === 'hear-and-type') {
        // What to do is Persian, from the right; the field holds German.
        const instruction = asked(page).getByText('گوش کنید و جمله را بنویسید.')
        expect(await readsLeftToRight(instruction)).toBe(false)
        expect(await directionOf(answerField(page))).toBe('ltr')
        const { typed, wrong } = withOneWrongWord(question)
        await answerField(page).fill(typed)
        await checkAnswer(page, PERSIAN)

        // The verdict is Persian; the sentence, with its marked word, and what was typed are German.
        expect(await directionOf(feedback(page))).toBe('rtl')
        const verdict = feedback(page).getByText(PERSIAN.answerIsWrong)
        expect(await startsOnTheRight(verdict)).toBe(true)
        expect(await readsLeftToRight(verdict)).toBe(false)
        const sentence = feedback(page).locator('p > [lang="de"]').first()
        await expect(sentence).toHaveText(question.prompt)
        await expect(sentence).toHaveAttribute('dir', 'ltr')
        expect(await readsLeftToRight(sentence)).toBe(true)
        await expect(sentence.locator('mark')).toHaveText([wrong])
        const given = feedback(page).getByRole('definition').locator('[lang="de"]')
        await expect(given).toHaveText([typed])
        expect(await readsLeftToRight(given)).toBe(true)
        await goOn(page, PERSIAN)
        continue
      }

      if (question.type === 'say-it-in-german') {
        // The sentence to say is Persian, from the right; the field holds German.
        const meaning = asked(page).getByText(question.meaning.fa, { exact: true })
        expect(await readsLeftToRight(meaning)).toBe(false)
        expect(await startsOnTheRight(meaning)).toBe(true)
        expect(await directionOf(answerField(page))).toBe('ltr')

        // The German sentence reads left to right; the marks are Persian.
        await showTheGerman(page, PERSIAN).click()
        const german = asked(page).getByText(question.prompt, { exact: true })
        await expect(german).toHaveAttribute('dir', 'ltr')
        expect(await readsLeftToRight(german)).toBe(true)
        const marks = asked(page).getByRole('group', { name: 'جملهٔ شما چقدر به این نزدیک بود؟' })
        await expect(marks.getByRole('button')).toHaveText([PERSIAN.hadIt, PERSIAN.almost, PERSIAN.notYet])
        expect(await readsLeftToRight(marks.getByRole('button').first())).toBe(false)
        // The first mark stands on the right, where a Persian row begins.
        const [first, last] = [marks.getByRole('button').first(), marks.getByRole('button').last()]
        expect((await first.boundingBox())?.x ?? 0).toBeGreaterThan((await last.boundingBox())?.x ?? 0)

        await selfMark(page, PERSIAN.hadIt).click()
        expect(await directionOf(feedback(page))).toBe('rtl')
        const verdict = feedback(page).getByText(PERSIAN.hadIt)
        expect(await startsOnTheRight(verdict)).toBe(true)
        expect(await readsLeftToRight(verdict)).toBe(false)
        const sentence = feedback(page).locator('p > [lang="de"]').first()
        await expect(sentence).toHaveText(question.prompt)
        await expect(sentence).toHaveAttribute('dir', 'ltr')
        expect(await readsLeftToRight(sentence)).toBe(true)
        await goOn(page, PERSIAN)
        continue
      }

      await answerAndGoOn(page, question, 'right', PERSIAN)
    }

    // The session asked both. The sentence typed wrong came back once; it is left here.
    expect(met.filter((type) => type === 'hear-and-type').length).toBeGreaterThanOrEqual(1)
    expect(met.filter((type) => type === 'say-it-in-german')).toHaveLength(1)
  })
})
