import type { Page } from '@playwright/test'
import { dayOf } from '../../src/app/today.ts'
import { audioFile, keyFor } from '../../src/content-model/audio.ts'
import { applyAttempt, emptyProgress, type Progress } from '../../src/learning-engine/index.ts'
import { listen } from './listening.ts'
import { startWithKeptRound, startWithProgress } from './saved-progress.ts'
import {
  answerAndGoOn,
  checkAnswer,
  checkButton,
  ENGLISH,
  type FixtureQuestionOf,
  feedback,
  GERMAN,
  giveAnswer,
  goOn,
  type HeardFixtureQuestion,
  isHeard,
  questionOnScreen,
  reportedIssue,
  reportLink,
  rightAnswerText,
  type TestWords,
  takeTest,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * Listening questions: a round has the learner hear a sentence or a word and
 * choose its meaning, word review asks a word by ear, and a switch turns the
 * listening questions off. The fixture's recordings are silent files.
 *
 * `grammar-103` ("Fixture negation") has four examples, so its round adds two
 * sentences to hear to its ten questions; the vocabulary topic asks three of
 * the ten words of its round by ear.
 */
const NEGATION = 'grammar-103'
const VOCABULARY = 'vocabulary-fixture-home'

const main = (page: Page) => page.getByRole('main')
const listeningSwitch = (page: Page, name = 'Listening questions') => page.getByRole('switch', { name })
/** The button of a listening question that plays what it asks about. */
const listenButton = (page: Page) => main(page).locator('fieldset').getByRole('button', { name: 'Listen' })

/** The recording that a listening question plays in a voice, as the path after the site's `content/` folder. */
const recordingOf = (question: HeardFixtureQuestion, voice: 'mia' | 'thorsten') =>
  audioFile(keyFor(question.audio, voice))

/** Answers the questions on screen right until one of `type` is asked, and leaves that one unanswered. */
async function upTo<Type extends 'hear-a-word' | 'hear-and-choose'>(
  page: Page,
  type: Type,
  words: TestWords = ENGLISH,
): Promise<FixtureQuestionOf<Type>> {
  for (let answers = 0; answers < 40; answers += 1) {
    await expect(checkButton(page, words)).toBeVisible()
    const question = await questionOnScreen(page)
    if (question.type === type) return question as FixtureQuestionOf<Type>
    if ((await answerAndGoOn(page, question, 'right', words)) === 'result') break
  }
  throw new Error(`the round asked no ${type} question`)
}

test('a learner hears a sentence, chooses its meaning, and hears it again in the feedback in the voice they chose', async ({
  page,
}) => {
  const heard = await listen(page)
  await page.goto(`./#/node/${NEGATION}/test`)
  // Ten questions of the pool and two sentences to hear.
  await expect(page.getByText(ENGLISH.questionOf(1, 12))).toBeVisible()
  const question = await upTo(page, 'hear-and-choose')

  // The sentence is heard and not read: the learner chooses among four meanings.
  await expect(main(page)).toContainText('Listen. What does the sentence mean?')
  await expect(main(page)).not.toContainText(question.prompt)
  await expect(page.getByRole('radio')).toHaveCount(4)
  await expect(checkButton(page)).toBeDisabled()
  await listenButton(page).click()
  await expect.poll(async () => (await heard()).played).toEqual([recordingOf(question, 'mia')])

  await giveAnswer(page, question, 'right')
  await checkAnswer(page)
  await expect(feedback(page)).toContainText(ENGLISH.answerIsRight)
  await expect(feedback(page)).toContainText(question.prompt)
  await expect(feedback(page)).toContainText(rightAnswerText(question))

  // The feedback has the play button of the sentence; it plays in the voice the learner chooses.
  await page.getByRole('group', { name: 'Voice' }).getByRole('button', { name: 'Male (Thorsten)' }).click()
  await feedback(page).getByRole('button', { name: 'Listen' }).click()
  await expect
    .poll(async () => (await heard()).played)
    .toEqual([recordingOf(question, 'mia'), recordingOf(question, 'thorsten')])
  expect((await heard()).builtInSpeech).toEqual([])

  // The "report a problem" link names the topic and the example.
  const issue = await reportedIssue(reportLink(page))
  expect(issue.node).toBe(NEGATION)
  expect(issue.title).toContain(question.prompt)
  expect(issue.body).toContain(`Example: ${question.prompt}`)

  if ((await goOn(page)) === 'question') await takeTest(page, () => 'right', { node: NEGATION })
  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(main(page)).toContainText('12 of 12 right at the first try')
})

test('a learner hears a word and chooses its meaning; a miss by ear comes back in the round and is a miss of the word', async ({
  page,
}) => {
  const heard = await listen(page)
  await page.goto(`./#/node/${VOCABULARY}/test`)
  // The round keeps its ten words: three of them are asked by ear.
  await expect(page.getByText(ENGLISH.questionOf(1, 10))).toBeVisible()
  const question = await upTo(page, 'hear-a-word')

  await expect(main(page)).toContainText('Listen. What does the word mean?')
  await expect(main(page).locator('fieldset')).not.toContainText(question.prompt)
  await listenButton(page).click()
  await expect.poll(async () => (await heard()).played).toEqual([recordingOf(question, 'mia')])

  await giveAnswer(page, question, 'wrong')
  await checkAnswer(page)
  await expect(feedback(page)).toContainText(ENGLISH.answerIsWrong)
  // The word with its article is read here for the first time, beside its play button.
  await expect(feedback(page)).toContainText(question.prompt)
  await expect(feedback(page)).toContainText(rightAnswerText(question))
  await feedback(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await heard()).played).toHaveLength(2)
  const issue = await reportedIssue(reportLink(page))
  expect(issue.node).toBe(VOCABULARY)
  expect(issue.body).toContain(`Word: ${question.prompt}`)

  // The missed word comes back later in the round, by ear again, and the round ends.
  const again: string[] = []
  if ((await goOn(page)) === 'question') {
    await takeTest(page, () => 'right', {
      node: VOCABULARY,
      again: (asked) => {
        again.push(`${asked.type} ${asked.id}`)
        return 'right'
      },
    })
  }
  expect(again).toEqual([`hear-a-word ${question.id}`])
  await expect(main(page)).toContainText('9 of 10 right at the first try')

  // A miss by ear is a miss of the word: it is one of the weak points.
  await page.getByRole('banner').getByRole('link', { name: 'Weak points', exact: true }).click()
  const weak = page.getByRole('region', { name: 'Fixture home words' })
  await expect(weak.getByRole('listitem')).toHaveCount(1)
  await expect(weak.getByRole('listitem')).toContainText(question.prompt)
})

test('with the listening questions switched off, a round asks none of them and ends', async ({ page }) => {
  await page.goto(`./#/node/${NEGATION}/test`)
  await expect(page.getByText(ENGLISH.questionOf(1, 12))).toBeVisible()
  await expect(listeningSwitch(page)).toBeChecked()

  await listeningSwitch(page).uncheck()

  await expect(page.getByText(ENGLISH.questionOf(1, 10))).toBeVisible()
  const met = await takeTest(page, () => 'right', { node: NEGATION })
  expect(met).toHaveLength(10)
  expect(met.filter(isHeard)).toEqual([])
  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(main(page)).toContainText('10 of 10 right at the first try')
  await expect(page.getByText('This topic is now done.')).toBeVisible()

  // The next round of this visit is asked the same way, until the learner switches listening on again.
  await page.getByRole('button', { name: 'New round' }).click()
  await expect(listeningSwitch(page)).not.toBeChecked()
  await expect(page.getByText(ENGLISH.questionOf(1, 10))).toBeVisible()
  await listeningSwitch(page).check()
  await expect(page.getByText(ENGLISH.questionOf(1, 12))).toBeVisible()
})

test('switching listening off in the middle of a round keeps the answers: the word on screen is then read, not heard', async ({
  page,
}) => {
  await page.goto(`./#/node/${VOCABULARY}/test`)
  const question = await upTo(page, 'hear-a-word')
  const place = await main(page).getByRole('heading', { level: 2 }).first().textContent()

  await listeningSwitch(page).uncheck()

  // The same question of the round, with the same word, now in writing.
  await expect(main(page).getByRole('heading', { level: 2 }).first()).toHaveText(place ?? '')
  expect(await questionOnScreen(page)).toMatchObject({ type: 'meaning-of-word', word: question.word })
  await expect(main(page).locator('fieldset')).toContainText(question.prompt)
  await expect(listenButton(page)).toHaveCount(0)
  const rest = await takeTest(page, () => 'right', { node: VOCABULARY })
  expect(rest.filter(isHeard)).toEqual([])
  await expect(main(page)).toContainText('10 of 10 right at the first try')
})

test('a round that is left goes on where it was, with its listening questions and the switch as it stood', async ({
  page,
}) => {
  await page.goto(`./#/node/${NEGATION}/test`)
  const first = await questionOnScreen(page)
  await answerAndGoOn(page, first, 'right')
  await listeningSwitch(page).uncheck()
  // A sentence that was heard and answered stays in the round; those still to come are gone.
  const total = isHeard(first) ? 11 : 10
  await expect(page.getByText(ENGLISH.questionOf(2, total))).toBeVisible()
  await answerAndGoOn(page, await questionOnScreen(page), 'right')

  await page.reload()

  await expect(page.getByText('You are going on with a round you began earlier.')).toBeVisible()
  await expect(page.getByText(ENGLISH.questionOf(3, total))).toBeVisible()
  await expect(listeningSwitch(page)).not.toBeChecked()

  // With listening on, a round that is left on a sentence to hear opens on that sentence again.
  await page.getByRole('button', { name: 'New round' }).click()
  await listeningSwitch(page).check()
  const sentence = await upTo(page, 'hear-and-choose')
  // Only a round with an answer is kept: the first question may be the sentence itself.
  await answerAndGoOn(page, sentence, 'wrong')
  await page.reload()
  await expect(page.getByText('You are going on with a round you began earlier.')).toBeVisible()
  await expect(listeningSwitch(page)).toBeChecked()
  const rest = await takeTest(page, () => 'right', { node: NEGATION })
  expect(rest.filter((question) => question.type === 'hear-and-choose').length).toBeGreaterThan(0)
  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
})

test('a round whose only answer went out with its listening question is not kept: the next visit begins a new round', async ({
  page,
}) => {
  await page.goto(`./#/node/${NEGATION}/test`)
  // A round with no answer is not kept, so each visit draws afresh: until one begins with a sentence to hear.
  let first = await questionOnScreen(page)
  for (let visits = 0; !isHeard(first) && visits < 100; visits += 1) {
    await page.reload()
    await expect(checkButton(page)).toBeVisible()
    first = await questionOnScreen(page)
  }
  if (!isHeard(first)) throw new Error('no round began with a sentence to hear')
  await answerAndGoOn(page, first, 'wrong')

  // The missed sentence would come back. Switched off, it leaves the round, and its answer with it.
  await listeningSwitch(page).uncheck()
  await expect(page.getByText(ENGLISH.questionOf(1, 10))).toBeVisible()
  await page.reload()

  await expect(page.getByText(ENGLISH.questionOf(1, 12))).toBeVisible()
  await expect(page.getByText('You are going on with a round you began earlier.')).toHaveCount(0)
  await expect(listeningSwitch(page)).toBeChecked()
})

test('a topic without listening questions has no switch', async ({ page }) => {
  // "Fixture verbs" has two examples: too few to choose a meaning among.
  await page.goto('./#/node/grammar-001/test')
  await expect(page.getByText(ENGLISH.questionOf(1, 10))).toBeVisible()
  await expect(page.getByRole('switch')).toHaveCount(0)
})

test('changing to simple German in the middle of a round takes out the sentences to hear: they have no translation there', async ({
  page,
}) => {
  // A round that an earlier visit left: one written question answered, then a sentence to hear, nine more
  // written questions, and the second sentence. (Where the dice put both sentences last, taking them out
  // would end the round: that is the journey after this one.)
  await startWithKeptRound(page, NEGATION, (pool, made) => {
    const [first, second] = made.filter((question) => question.type === 'hear-and-choose')
    return [pool[0], first, ...pool.slice(1, 10), second]
  })
  await expect(page.getByText(ENGLISH.questionOf(2, 12))).toBeVisible()
  expect(isHeard(await questionOnScreen(page))).toBe(true)

  await page.getByRole('button', { name: 'Deutsch' }).click()

  // The sentences to hear are gone, and with them the switch: this topic has nothing else to hear.
  await expect(main(page).getByRole('heading', { level: 2 }).first()).toContainText(/Frage \d+ von 10/)
  await expect(page.getByRole('switch')).toHaveCount(0)
  expect(isHeard(await questionOnScreen(page))).toBe(false)
  const rest = await takeTest(page, () => 'right', { node: NEGATION, words: GERMAN })
  expect(rest.filter(isHeard)).toEqual([])
  await expect(main(page)).toContainText('10 von 10 beim ersten Mal richtig')
})

test('a round with only sentences to hear left, opened again in simple German, has ended: its result comes and the topic is done', async ({
  page,
}) => {
  await page.goto(`./#/node/${NEGATION}/test`)
  await expect(page.getByText(ENGLISH.questionOf(1, 12))).toBeVisible()
  // Every written question is answered right and every sentence to hear wrong, as often as it comes back:
  // after the tenth written question only the two sentences are left.
  for (let written = 0; written < 10; ) {
    const question = await questionOnScreen(page)
    if (!isHeard(question)) written += 1
    expect(await answerAndGoOn(page, question, isHeard(question) ? 'wrong' : 'right')).toBe('question')
  }
  expect(isHeard(await questionOnScreen(page))).toBe(true)

  // The learner leaves the round, changes to simple German on the tree, and opens the test again.
  await page.goto('./')
  await page.getByRole('button', { name: 'Deutsch' }).click()
  await page.goto(`./#/node/${NEGATION}/test`)

  // Simple German has no translation, so nothing of the round is left to ask: it has ended, with its result.
  await expect(page.getByRole('heading', { name: 'Runde fertig' })).toBeVisible()
  await expect(main(page)).toContainText('10 von 10 beim ersten Mal richtig')
  await expect(main(page)).toContainText('Dieses Thema ist jetzt fertig.')
  await expect(page.getByText('Du machst mit einer Runde von früher weiter.')).toHaveCount(0)

  // The topic is done, also after a reload, and the next visit of the test starts a new round.
  await page.goto(`./#/node/${NEGATION}`)
  await page.reload()
  await expect(main(page).getByText('Fertig', { exact: true })).toBeVisible()
  await page.goto(`./#/node/${NEGATION}/test`)
  await expect(page.getByText(GERMAN.questionOf(1, 10))).toBeVisible()
})

test.describe('in simple German', () => {
  test.use({ firstLanguage: 'de' })

  test('a round asks no sentence for its meaning, and a heard word offers German definitions', async ({ page }) => {
    await page.goto(`./#/node/${NEGATION}/test`)
    await expect(page.getByText(GERMAN.questionOf(1, 10))).toBeVisible()
    await expect(page.getByRole('switch')).toHaveCount(0)

    await page.goto(`./#/node/${VOCABULARY}/test`)
    await expect(listeningSwitch(page, 'Fragen zum Hören')).toBeChecked()
    const question = await upTo(page, 'hear-a-word', GERMAN)
    await expect(main(page)).toContainText('Hör zu. Was bedeutet das Wort?')
    for (const option of question.options) {
      await expect(page.getByRole('radio', { name: option.meaning.de, exact: true })).toBeVisible()
    }
    await giveAnswer(page, question, 'right', GERMAN)
    await checkAnswer(page, GERMAN)
    await expect(feedback(page)).toContainText(GERMAN.answerIsRight)
    await expect(feedback(page)).toContainText(question.prompt)
  })
})

// ---------- word review by ear, in today's practice ----------

/** Nine in the morning of the day of these journeys, on the learner's own clock. */
const TODAY = new Date(2026, 11, 5, 9, 0)

/**
 * Progress of a learner who finished the vocabulary topic and has answered
 * "Tisch" right in its first review, 21 days ago: it is due today, and it is the turn of the ear.
 */
function tischDueByEar(): Progress {
  const day = dayOf(TODAY)
  const done = applyAttempt(emptyProgress(), VOCABULARY, { passed: true })
  return {
    ...done,
    review: { [VOCABULARY]: { words: { Tisch: { step: 2, due: day, last: 'right', lastOn: day - 21 } } } },
  }
}

test('in today’s practice a word in review is asked by ear when it is the turn of the ear; missed, it is a weak point', async ({
  page,
}) => {
  await page.clock.setFixedTime(TODAY)
  const heard = await listen(page)
  await startWithProgress(page, tischDueByEar())
  await page
    .getByRole('region', { name: 'Your next topic' })
    .getByRole('link', { name: 'Start today’s practice' })
    .click()

  await expect(page.getByText(ENGLISH.questionOf(1, 1))).toBeVisible()
  const question = await questionOnScreen(page)
  expect(question).toMatchObject({ node: VOCABULARY, type: 'hear-a-word', word: 'Tisch' })
  if (!isHeard(question)) throw new Error('unreachable')
  await expect(main(page).locator('fieldset')).not.toContainText('der Tisch')
  await listenButton(page).click()
  await expect.poll(async () => (await heard()).played).toEqual([recordingOf(question, 'mia')])

  await giveAnswer(page, question, 'wrong')
  await checkAnswer(page)
  await expect(feedback(page)).toContainText('der Tisch')
  await feedback(page).getByRole('button', { name: 'Listen' }).click()
  await expect.poll(async () => (await heard()).played).toHaveLength(2)
  // A session asks a miss once more.
  expect(await goOn(page)).toBe('question')
  expect(await answerAndGoOn(page, question, 'right')).toBe('result')
  await expect(page.getByRole('heading', { name: 'Session finished' })).toBeVisible()

  await page.getByRole('banner').getByRole('link', { name: 'Weak points', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Fixture home words' }).getByRole('listitem')).toContainText(
    'der Tisch',
  )
})

test('with listening switched off, a session asks the word in writing', async ({ page }) => {
  await page.clock.setFixedTime(TODAY)
  await startWithProgress(page, tischDueByEar())
  await page.goto('./#/practice')
  expect(await questionOnScreen(page)).toMatchObject({ type: 'hear-a-word', word: 'Tisch' })

  await listeningSwitch(page).uncheck()

  await expect(page.getByText(ENGLISH.questionOf(1, 1))).toBeVisible()
  await expect(listeningSwitch(page)).not.toBeChecked()
  const question = await questionOnScreen(page)
  expect(isHeard(question)).toBe(false)
  expect(question).toMatchObject({ node: VOCABULARY, word: 'Tisch' })
  expect(await answerAndGoOn(page, question, 'right')).toBe('result')
  await expect(main(page)).toContainText('1 of 1 right at the first try')
})
