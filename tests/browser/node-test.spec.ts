import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { readsLeftToRight, startsOnTheRight } from './direction.ts'
import {
  ATTEMPT_SIZE,
  answerAndGoOn,
  answerControls,
  answerField,
  asShown,
  checkAnswer,
  checkButton,
  expectAnswerGiven,
  feedback,
  germanShown,
  giveAnswer,
  goOn,
  PERSIAN,
  questionOnScreen,
  reportedIssue,
  reportLink,
  rightAnswerText,
  TYPED_NODE,
  takeTest,
  WRONG_TEXT,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

const topicInTree = (page: Page) => page.getByRole('main').getByRole('link', { name: /Fixture verbs/ })

/** The questions that the result of a round lists as missed at the first try. */
const missedInResult = (page: Page) => page.getByRole('list', { name: 'Missed at the first try' }).getByRole('listitem')

test('a learner takes a round with every answer right: each question is asked once, and the topic is still done after a reload', async ({
  page,
}) => {
  await page.goto('./')
  await expect(topicInTree(page)).not.toContainText('Done')
  await topicInTree(page).click()
  await page.getByRole('link', { name: 'Take the test' }).click()

  const met = await takeTest(page, () => 'right', {
    again: () => {
      throw new Error('a question answered right was asked again')
    },
  })

  // The round was the configured number of different questions.
  expect(new Set(met.map((question) => question.id)).size).toBe(ATTEMPT_SIZE)
  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('10 of 10 right at the first try')
  await expect(page.getByText('This topic is now done.')).toBeVisible()
  await expect(missedInResult(page)).toHaveCount(0)

  await page.getByRole('link', { name: 'All topics' }).click()
  await expect(topicInTree(page)).toContainText('Done')

  await page.reload()

  await expect(topicInTree(page)).toContainText('Done')
  await topicInTree(page).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
  await expect(page.getByRole('main').getByText('Done', { exact: true })).toBeVisible()
})

test('a learner answers wrong, sees the reason at once, meets the question again later, finishes the round and finds the topic done after a reload', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-001/test')
  await expect(page.getByText('Question 1 of 10')).toBeVisible()
  const missed = await questionOnScreen(page)

  // Nothing is said before the answer is checked.
  await giveAnswer(page, missed, 'wrong')
  await expect(feedback(page)).toBeEmpty()
  await checkAnswer(page)

  // At once: that it was wrong, the right answer and the reason.
  await expect(feedback(page)).toContainText('Your answer is wrong')
  await expect(feedback(page).getByRole('term')).toHaveText(['Your answer', 'Right answer'])
  await expect(feedback(page).getByRole('definition').last()).toHaveText(rightAnswerText(missed))
  await expect(feedback(page)).toContainText(asShown(missed.explanation.en))
  // The question stays on screen with the answer as it was given, and the answer cannot be changed.
  await expect(page.getByText('Question 1 of 10')).toBeVisible()
  expect(await answerControls(page).count()).toBeGreaterThan(0)
  for (const control of await answerControls(page).all()) await expect(control).toBeDisabled()
  await expectAnswerGiven(page, missed, 'wrong')
  expect(await goOn(page)).toBe('question')

  // Three other questions, each answered right and said to be right.
  for (let place = 2; place <= 4; place += 1) {
    await expect(page.getByText(`Question ${place} of 10`)).toBeVisible()
    const question = await questionOnScreen(page)
    expect(question.id).not.toBe(missed.id)
    await giveAnswer(page, question, 'right')
    await checkAnswer(page)
    await expect(feedback(page)).toContainText('Your answer is right')
    await expect(feedback(page)).toContainText(asShown(question.explanation.en))
    expect(await goOn(page)).toBe('question')
  }

  // The missed question again, under its own number, and said to be asked once more.
  await expect(page.getByRole('heading', { name: 'Question 1 of 10' })).toContainText('Once more')
  expect((await questionOnScreen(page)).id).toBe(missed.id)
  expect(await answerAndGoOn(page, missed, 'right')).toBe('question')

  // The other six, each once.
  await expect(page.getByText('Question 5 of 10')).toBeVisible()
  const rest = await takeTest(page, () => 'right', {
    from: 5,
    again: () => {
      throw new Error('a question answered right was asked again')
    },
  })
  expect(rest).toHaveLength(6)

  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('9 of 10 right at the first try')
  await expect(page.getByText('This topic is now done.')).toBeVisible()
  await expect(missedInResult(page)).toHaveCount(1)
  await expect(missedInResult(page)).toContainText('Question 1')
  await expect(missedInResult(page).getByText('Right answer')).toBeVisible()
  await expect(missedInResult(page)).toContainText(rightAnswerText(missed))
  await expect(missedInResult(page)).toContainText(asShown(missed.explanation.en))

  await page.reload()
  await page.goto('./')
  await expect(topicInTree(page)).toContainText('Done')
})

test('a question missed again comes back again: the round ends only when it is answered right', async ({ page }) => {
  await page.goto('./#/node/grammar-001/test')
  const stubborn = await questionOnScreen(page)
  let timesWrong = 0

  // The first question is answered wrong three times, and every time it comes back.
  await answerAndGoOn(page, stubborn, 'wrong')
  await takeTest(page, () => 'right', {
    from: 2,
    again: (question) => {
      expect(question.id).toBe(stubborn.id)
      timesWrong += 1
      return timesWrong < 3 ? 'wrong' : 'right'
    },
  })

  expect(timesWrong).toBe(3)
  // Missed three times, it is still one missed question.
  await expect(page.getByRole('main')).toContainText('9 of 10 right at the first try')
  await expect(missedInResult(page)).toHaveCount(1)
})

test('a round that is left before its end changes nothing: the topic is as it was', async ({ page }) => {
  await page.goto('./#/node/grammar-001/test')

  // Nine questions answered right, the tenth left unanswered.
  for (let place = 1; place <= 9; place += 1) {
    await expect(page.getByText(`Question ${place} of 10`)).toBeVisible()
    expect(await answerAndGoOn(page, await questionOnScreen(page), 'right')).toBe('question')
  }
  await page.getByRole('link', { name: 'Back to the topic' }).click()
  await page.getByRole('link', { name: 'All topics' }).click()

  await expect(topicInTree(page)).toContainText('Start')
  await expect(topicInTree(page)).not.toContainText('Done')
})

test('the topic is done with the last right answer, before the learner looks at the result', async ({ page }) => {
  await page.goto('./#/node/grammar-001/test')
  for (let place = 1; place <= 10; place += 1) {
    await expect(page.getByText(`Question ${place} of 10`)).toBeVisible()
    await giveAnswer(page, await questionOnScreen(page), 'right')
    await checkAnswer(page)
    if (place < 10) await goOn(page)
  }
  await expect(page.getByRole('button', { name: 'See the result' })).toBeVisible()

  await page.goto('./')

  await expect(topicInTree(page)).toContainText('Done')
})

test('a new round starts from the result and draws afresh; a round of a done topic leaves it done, however it went', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-001/test')
  await takeTest(page, () => 'right')
  await expect(page.getByText('This topic is now done.')).toBeVisible()

  await page.getByRole('button', { name: 'New round' }).click()
  await expect(page.getByText('Question 1 of 10')).toBeVisible()
  await takeTest(page, () => 'wrong')

  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('0 of 10 right at the first try')
  await expect(page.getByText('This topic was already done. It stays done.')).toBeVisible()
  await expect(missedInResult(page)).toHaveCount(ATTEMPT_SIZE)

  await page.goto('./')
  await expect(topicInTree(page)).toContainText('Done')
  await page.reload()
  await expect(topicInTree(page)).toContainText('Done')
})

/** The line above a round that goes on from an earlier visit. */
const continuedNote = (page: Page) => page.getByText('You are going on with a round you began earlier.')

/** Answers the first three questions of a new round, the second of them wrong, and returns the fourth, unanswered. */
async function threeAnswersIntoARound(page: Page) {
  await page.goto('./#/node/grammar-001/test')
  const answered = []
  for (let place = 1; place <= 3; place += 1) {
    await expect(page.getByText(`Question ${place} of 10`)).toBeVisible()
    const question = await questionOnScreen(page)
    answered.push(question)
    await answerAndGoOn(page, question, place === 2 ? 'wrong' : 'right')
  }
  await expect(page.getByText('Question 4 of 10')).toBeVisible()
  return { answered, fourth: await questionOnScreen(page) }
}

test('a learner leaves a round and comes back, reloads and switches the language: the round goes on at the same question with the same answers', async ({
  page,
}) => {
  const { answered, fourth } = await threeAnswersIntoARound(page)
  await expect(continuedNote(page)).toHaveCount(0)

  // Leave the page for the topic, and come back.
  await page.getByRole('link', { name: 'Back to the topic' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
  await page.getByRole('link', { name: 'Take the test' }).click()
  await expect(page.getByText('Question 4 of 10')).toBeVisible()
  expect((await questionOnScreen(page)).id).toBe(fourth.id)
  await expect(continuedNote(page)).toBeVisible()

  // Reload in the middle of the round.
  await page.reload()
  await expect(page.getByText('Question 4 of 10')).toBeVisible()
  expect((await questionOnScreen(page)).id).toBe(fourth.id)

  // Switch the language, and reload in the other language.
  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(page.getByText(PERSIAN.questionOf(4, 10))).toBeVisible()
  expect((await questionOnScreen(page)).id).toBe(fourth.id)
  await page.reload()
  await expect(page.getByText(PERSIAN.questionOf(4, 10))).toBeVisible()
  expect((await questionOnScreen(page)).id).toBe(fourth.id)
  await page.getByRole('button', { name: 'English' }).click()

  // The answers given before count: the question missed as the second comes back after three others
  // (the third, the fourth and the fifth), and the result knows what was answered before the round was left.
  expect(await answerAndGoOn(page, fourth, 'right')).toBe('question')
  await expect(continuedNote(page)).toHaveCount(0)
  await expect(page.getByText('Question 5 of 10')).toBeVisible()
  expect(await answerAndGoOn(page, await questionOnScreen(page), 'right')).toBe('question')
  await expect(page.getByText('Question 2 of 10')).toBeVisible()
  expect((await questionOnScreen(page)).id).toBe(answered[1]?.id)
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toContainText('Once more')
  await takeTest(page, () => 'right', { from: 6 })

  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('9 of 10 right at the first try')
  await expect(missedInResult(page)).toHaveCount(1)
  await expect(missedInResult(page)).toContainText('Question 2')

  // The round has ended, so nothing is kept: the next visit starts a new round.
  await page.reload()
  await expect(page.getByText('Question 1 of 10')).toBeVisible()
  await expect(continuedNote(page)).toHaveCount(0)
})

test('a round in progress is kept on the device, not in the progress: the progress file holds its miss, and not the round', async ({
  page,
}, testInfo) => {
  const { answered, fourth } = await threeAnswersIntoARound(page)

  await page.goto('./#/backup')
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export progress' }).click()
  const download = await downloading
  const path = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(path)

  // The file holds what is done, and every miss: the round has not ended, so no topic is done, and the
  // question that was missed is in review. The round itself, with its questions and answers, is no part of it.
  const text = await readFile(path, 'utf8')
  const [, missed] = answered
  expect(JSON.parse(text).nodes).toEqual({})
  expect(Object.keys(JSON.parse(text).review)).toEqual(['grammar-001'])
  expect(Object.keys(JSON.parse(text).review['grammar-001'])).toEqual(['questions'])
  expect(Object.keys(JSON.parse(text).review['grammar-001'].questions)).toEqual([missed?.id])
  for (const question of [answered[0], answered[2], fourth]) expect(text).not.toContain(`"${question?.id}"`)
  expect(text).not.toContain('"answered"')
  expect(text).not.toContain('"queue"')

  // The round is still there after the export.
  await page.goto('./#/node/grammar-001/test')
  await expect(page.getByText('Question 4 of 10')).toBeVisible()
  expect((await questionOnScreen(page)).id).toBe(fourth.id)
})

test('a round that goes on from an earlier visit can be given up for a new round, which draws afresh', async ({
  page,
}) => {
  await threeAnswersIntoARound(page)
  await page.reload()
  await expect(page.getByText('Question 4 of 10')).toBeVisible()
  await expect(continuedNote(page)).toBeVisible()

  await page.getByRole('main').getByRole('button', { name: 'New round' }).click()

  await expect(page.getByText('Question 1 of 10')).toBeVisible()
  await expect(continuedNote(page)).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).not.toContainText('Once more')
  // The old round is gone for good: a reload does not bring it back.
  await page.reload()
  await expect(page.getByText('Question 1 of 10')).toBeVisible()
  await expect(continuedNote(page)).toHaveCount(0)
})

test('a round of another topic takes the place of the round that was kept', async ({ page }) => {
  await threeAnswersIntoARound(page)

  // One answer in the round of another topic: the device keeps one round, the one answered last.
  await page.goto(`./#/node/${TYPED_NODE}/test`)
  await expect(page.getByText('Question 1 of 15')).toBeVisible()
  await answerAndGoOn(page, await questionOnScreen(page), 'right')
  await page.reload()
  await expect(page.getByText('Question 2 of 15')).toBeVisible()

  await page.goto('./#/node/grammar-001/test')
  await expect(page.getByText('Question 1 of 10')).toBeVisible()
  await expect(continuedNote(page)).toHaveCount(0)
})

test('every question has a "report a problem" link that opens a pre-filled issue naming the topic and the question, also in the feedback and in the result', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-001/test')
  await expect(page.getByText('Question 1 of 10')).toBeVisible()

  // While answering. The link is only read, never followed: the app itself sends nothing anywhere.
  const link = page.getByRole('link', { name: 'Report a problem' })
  const question = await questionOnScreen(page)
  const issue = await reportedIssue(link)
  expect(issue.site).toBe('https://github.com')
  expect(issue.path).toBe('/eqaderi/deutsch-tree/issues/new')
  expect(issue.title).toContain('grammar-001')
  expect(issue.title).toContain(question.id)
  expect(issue.body).toContain('Topic: grammar-001')
  expect(issue.body).toContain(`Question: ${question.id}`)
  for (const german of germanShown(question)) expect(issue.body).toContain(german)
  await expect(link).toHaveAttribute('target', '_blank')

  // In the feedback, where a learner sees the right answer and may doubt it: one link, beside the
  // feedback and not part of what is announced.
  await giveAnswer(page, question, 'wrong')
  await checkAnswer(page)
  await expect(link).toHaveCount(1)
  expect(await reportedIssue(link)).toMatchObject({ node: 'grammar-001', question: question.id })
  await expect(feedback(page).getByRole('link')).toHaveCount(0)
  const feedbackBox = await feedback(page).boundingBox()
  const linkBox = await link.boundingBox()
  expect(linkBox?.y).toBeGreaterThanOrEqual((feedbackBox?.y ?? 0) + (feedbackBox?.height ?? 0) - 1)
  await goOn(page)

  // And in the result, for each question missed at the first try.
  const met = [question, ...(await takeTest(page, () => 'wrong', { from: 2 }))]
  await expect(missedInResult(page)).toHaveCount(ATTEMPT_SIZE)
  for (const [index, missed] of met.entries()) {
    const reported = await reportedIssue(reportLink(missedInResult(page).nth(index)))
    expect(reported).toMatchObject({ node: 'grammar-001', question: missed.id })
  }
})

test('the feedback is the status of the page, which a screen reader announces, and the keyboard goes on from it', async ({
  page,
}) => {
  await page.goto(`./#/node/${TYPED_NODE}/test`)
  await expect(page.getByText('Question 1 of 15')).toBeVisible()
  const first = await questionOnScreen(page)

  // The status is on the page before there is anything to say, so that what arrives in it is announced.
  await expect(feedback(page)).toHaveCount(1)
  await expect(feedback(page)).toBeEmpty()

  await answerField(page).fill(WRONG_TEXT)
  await answerField(page).press('Enter')

  await expect(feedback(page)).toContainText('Your answer is wrong')
  await expect(feedback(page)).toContainText(rightAnswerText(first))
  await expect(feedback(page)).toContainText(asShown(first.explanation.en))
  // The field shows what was typed and takes no more; the keyboard is on the button that goes on.
  await expect(answerField(page)).toBeDisabled()
  await expect(answerField(page)).toHaveValue(WRONG_TEXT)
  await expect(page.getByRole('button', { name: 'Next' })).toBeFocused()

  await page.keyboard.press('Enter')

  // The next question, announced by its heading, with an empty status again.
  await expect(page.getByRole('heading', { name: 'Question 2 of 15' })).toBeFocused()
  await expect(feedback(page)).toBeEmpty()
  await expect(answerField(page)).toHaveValue('')
})

test('switching language in the middle of a round keeps the question, the answers already given and the feedback on screen', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-001/test')

  // Three questions answered right, the fourth chosen but not yet checked.
  for (let place = 1; place <= 3; place += 1) {
    await expect(page.getByText(`Question ${place} of 10`)).toBeVisible()
    await answerAndGoOn(page, await questionOnScreen(page), 'right')
  }
  await expect(page.getByText('Question 4 of 10')).toBeVisible()
  const fourth = await questionOnScreen(page)
  await giveAnswer(page, fourth, 'right')

  await page.getByRole('button', { name: 'فارسی' }).click()

  // The same place, the same question, the same choice, now in Persian.
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByText(PERSIAN.questionOf(4, 10))).toBeVisible()
  expect((await questionOnScreen(page)).id).toBe(fourth.id)
  await expectAnswerGiven(page, fourth, 'right', PERSIAN)
  expect(new URL(page.url()).hash).toBe('#/node/grammar-001/test')

  // The feedback follows the language while it is on screen: the reason can be read in a second language.
  await checkAnswer(page, PERSIAN)
  await expect(feedback(page)).toContainText(PERSIAN.answerIsRight)
  await expect(feedback(page)).toContainText(asShown(fourth.explanation.fa))
  await page.getByRole('button', { name: 'Deutsch' }).click()
  await expect(feedback(page)).toContainText(asShown(fourth.explanation.de))
  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(feedback(page)).toContainText(asShown(fourth.explanation.fa))

  // The first three answers still count: the rest answered right gives ten of ten.
  await goOn(page, PERSIAN)
  await takeTest(page, () => 'right', { from: 5, words: PERSIAN })
  await expect(page.getByRole('heading', { name: 'این دور تمام شد' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('۱۰ از ۱۰ سؤال در بار اول درست')

  // The result survives a change of language too.
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('10 of 10 right at the first try')
})

test('in Persian the feedback reads right to left, with the German in it left to right', async ({ page }) => {
  await page.goto(`./#/node/${TYPED_NODE}/test`)
  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const question = await questionOnScreen(page)

  await answerField(page).fill(WRONG_TEXT)
  await checkAnswer(page, PERSIAN)

  // Persian words, laid out from the right.
  await expect(feedback(page)).toContainText(PERSIAN.answerIsWrong)
  await expect(feedback(page).getByRole('term')).toHaveText(['جواب شما', 'جواب درست'])
  await expect(feedback(page)).toContainText(asShown(question.explanation.fa))
  expect(await feedback(page).evaluate((element) => getComputedStyle(element).direction)).toBe('rtl')
  const verdict = feedback(page).getByText(PERSIAN.answerIsWrong)
  expect(await startsOnTheRight(verdict)).toBe(true)
  expect(await readsLeftToRight(verdict)).toBe(false)
  expect(await readsLeftToRight(feedback(page).getByRole('term').first())).toBe(false)

  // The German of the feedback is German: what was typed and the right answer read left to right.
  const answers = feedback(page).getByRole('definition').locator('[lang="de"]')
  await expect(answers).toHaveText([WRONG_TEXT, rightAnswerText(question)])
  for (const german of await answers.all()) {
    await expect(german).toHaveAttribute('dir', 'ltr')
    expect(await readsLeftToRight(german)).toBe(true)
  }
  // And so does the German quoted inside the Persian reason.
  const quoted = feedback(page).locator('p [lang="de"]').first()
  await expect(quoted).toHaveAttribute('dir', 'ltr')
  expect(await readsLeftToRight(quoted)).toBe(true)
})

test('a round fits the screen it is taken on, in English and in Persian: the question, the feedback and the result', async ({
  page,
}) => {
  const sidewaysScroll = () =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

  await page.goto('./#/node/grammar-001/test')
  await expect(page.getByText('Question 1 of 10')).toBeVisible()
  await expect(checkButton(page)).toBeInViewport()
  expect(await sidewaysScroll()).toBe(0)

  // The feedback comes into view with the button that goes on.
  await giveAnswer(page, await questionOnScreen(page), 'wrong')
  await checkAnswer(page)
  await expect(feedback(page)).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Next' })).toBeInViewport()
  expect(await sidewaysScroll()).toBe(0)

  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(feedback(page)).toContainText(PERSIAN.answerIsWrong)
  expect(await sidewaysScroll()).toBe(0)
  await goOn(page, PERSIAN)
  await expect(checkButton(page, PERSIAN)).toBeInViewport()
  expect(await sidewaysScroll()).toBe(0)

  const met = await takeTest(page, () => 'wrong', { from: 2, words: PERSIAN })
  const missed = page.getByRole('list', { name: 'اشتباه‌های بار اول' }).getByRole('listitem')
  await expect(missed).toHaveCount(ATTEMPT_SIZE)
  expect(await sidewaysScroll()).toBe(0)

  // The reasons are in the learner's language, and change with it.
  const second = met[0]
  if (!second) throw new Error('the round had no second question')
  await expect(missed.nth(1)).toContainText(asShown(second.explanation.fa))
  await page.getByRole('button', { name: 'Deutsch' }).click()
  const missedInGerman = page.getByRole('list', { name: 'Beim ersten Mal falsch' }).getByRole('listitem')
  await expect(missedInGerman.nth(1)).toContainText(asShown(second.explanation.de))
})

test('each round shows the options in an order of its own, kept while it runs, also across a change of language', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-001/test')
  const optionsShown = () => page.getByRole('radiogroup').locator('label').allInnerTexts()

  // The orders each question was shown in, by question id: one order per round.
  const seen = new Map<string, Set<string>>()
  let languageSwitched = false
  for (let round = 1; round <= 20; round += 1) {
    for (let place = 1; place <= ATTEMPT_SIZE; place += 1) {
      await expect(page.getByText(`Question ${place} of ${ATTEMPT_SIZE}`)).toBeVisible()
      const question = await questionOnScreen(page)
      if (question.type === 'multiple-choice' || question.type === 'gap-fill') {
        const order = await optionsShown()
        expect([...order].sort()).toEqual([...question.options].sort())
        if (!languageSwitched) {
          // The German options stand in the same order on a Persian page, and again on the English one.
          await page.getByRole('button', { name: 'فارسی' }).click()
          await expect(page.getByText(PERSIAN.questionOf(place, ATTEMPT_SIZE))).toBeVisible()
          expect(await optionsShown()).toEqual(order)
          await page.getByRole('button', { name: 'English' }).click()
          await expect(page.getByText(`Question ${place} of ${ATTEMPT_SIZE}`)).toBeVisible()
          expect(await optionsShown()).toEqual(order)
          languageSwitched = true
        }
        const orders = seen.get(question.id) ?? new Set()
        orders.add(order.join(' | '))
        seen.set(question.id, orders)
        if (orders.size > 1) return
      }
      await answerAndGoOn(page, question, 'right')
    }
    await page.getByRole('button', { name: 'New round' }).click()
  }
  throw new Error('no question came up in two rounds in different orders')
})
