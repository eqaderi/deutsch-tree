import type { Page } from '@playwright/test'
import { audioFile, keyFor } from '../../src/content-model/audio.ts'
import { readsLeftToRight, startsOnTheRight } from './direction.ts'
import { listen } from './listening.ts'
import { startWithKeptRound } from './saved-progress.ts'
import {
  answerAndGoOn,
  answerField,
  checkAnswer,
  checkButton,
  ENGLISH,
  type FixtureQuestion,
  feedback,
  fixturePool,
  giveAnswer,
  goOn,
  PERSIAN,
  questionOnScreen,
  reportedIssue,
  reportLink,
  type TestWords,
  takeTest,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

/**
 * The fixture's published vocabulary node: eleven words about the home, and
 * the sibling words "der Dank", "danke" and "danken". A round asks ten of
 * the fourteen, each once.
 */
const NODE = 'vocabulary-fixture-home'

/** The words of the test screens in simple German, as far as these journeys need them. */
const GERMAN_QUESTION_OF = (place: number, total: number) => `Frage ${place} von ${total}`
const GERMAN: TestWords = {
  ...ENGLISH,
  language: 'de',
  questionOf: GERMAN_QUESTION_OF,
  askedAgain: 'Noch einmal',
  check: 'Prüfen',
  next: 'Weiter',
  seeResult: 'Zum Ergebnis',
  newRound: 'Neue Runde',
}

/** What a question into German asks of a learner who reads in English. */
const INTO_GERMAN = 'Type the German word. A noun needs its article, if it takes one, and a reflexive verb its sich.'

/** The word list on the page, one item per word. */
const wordsOnPage = (page: Page) => page.getByRole('list', { name: 'Words' }).getByRole('listitem')

test('a vocabulary page lists each word with its article, plural, word class, level, meaning and example', async ({
  page,
}) => {
  await page.goto(`./#/node/${NODE}`)

  await expect(page.getByRole('heading', { level: 1, name: 'Fixture home words' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Words',
    'Flashcards for Anki',
    'Test',
  ])
  await expect(wordsOnPage(page)).toHaveCount(14)

  const tisch = wordsOnPage(page).first()
  await expect(tisch.locator('[lang="de"]').first()).toHaveText('der Tisch')
  await expect(tisch).toContainText('noun')
  await expect(tisch).toContainText('A1')
  await expect(tisch).toContainText('Plural')
  await expect(tisch.locator('[lang="de"]').filter({ hasText: 'die Tische' })).toBeVisible()
  await expect(tisch).toContainText('table')
  await expect(tisch.locator('[lang="de"]').filter({ hasText: 'ein Möbelstück mit einer Platte' })).toBeVisible()
  await expect(tisch.locator('[lang="de"]').filter({ hasText: 'Das Essen steht auf dem Tisch.' })).toBeVisible()
  await expect(tisch).toContainText('The food is on the table.')

  const moebel = wordsOnPage(page).filter({ hasText: 'die Möbel' })
  await expect(moebel).toContainText('plural only')
  await expect(moebel).toContainText('A2')

  const schlafen = wordsOnPage(page).filter({ hasText: 'to sleep' })
  await expect(schlafen).toContainText('verb')
  await expect(schlafen).not.toContainText('Plural')
})

test('in Persian the meaning is Persian, right to left, and the German still reads left to right', async ({ page }) => {
  await page.goto(`./#/node/${NODE}`)
  await page.getByRole('button', { name: 'فارسی' }).click()

  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const tisch = page.getByRole('list', { name: 'کلمه‌ها' }).getByRole('listitem').first()
  await expect(tisch).toContainText('میز')
  await expect(tisch).toContainText('غذا روی میز است.')
  await expect(tisch.locator('[lang="de"]').first()).toHaveAttribute('dir', 'ltr')
})

test('in simple German a word is explained by its German definition, with no translation', async ({ page }) => {
  await page.goto(`./#/node/${NODE}`)
  await page.getByRole('button', { name: 'Deutsch' }).click()

  const tisch = page.getByRole('list', { name: 'Wörter' }).getByRole('listitem').first()
  await expect(tisch).toContainText('ein Möbelstück mit einer Platte und vier Beinen')
  await expect(tisch).toContainText('Nomen')
  await expect(tisch).not.toContainText('table')
  await expect(tisch).not.toContainText('The food is on the table.')
})

/** Takes the vocabulary test from its page, answering each question as `how` says. */
async function takeVocabularyTest(
  page: Page,
  how: (place: number, question: FixtureQuestion) => 'right' | 'wrong',
  words: TestWords = ENGLISH,
) {
  await page.goto(`./#/node/${NODE}/test`)
  return takeTest(page, how, { node: NODE, words })
}

test('a round asks from German, by ear and into German, each word once; with all right it ends and marks the topic done', async ({
  page,
}) => {
  const met = await takeVocabularyTest(page, () => 'right')

  // Half of the ten words are typed in German. Of the other half, three are heard and two are read.
  const directions = met.map((question) => question.type)
  expect(directions.filter((type) => type === 'meaning-of-word')).toHaveLength(2)
  expect(directions.filter((type) => type === 'hear-a-word')).toHaveLength(3)
  expect(directions.filter((type) => type === 'word-for-meaning')).toHaveLength(5)
  expect(new Set(met.map((question) => ('word' in question ? question.word : question.id))).size).toBe(10)
  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('10 of 10 right at the first try')
  await expect(page.getByText('This topic is now done.')).toBeVisible()

  await page.reload()
  await page.goto(`./#/node/${NODE}`)
  await expect(page.getByRole('main').getByText('Done', { exact: true })).toBeVisible()
})

test('from German the learner reads the word with its article and chooses its meaning in their language', async ({
  page,
}) => {
  await page.goto(`./#/node/${NODE}/test`)
  const question = await firstOfType(page, 'meaning-of-word')
  if (question.type !== 'meaning-of-word') throw new Error('unreachable')

  await expect(page.getByText('What does this word mean?')).toBeVisible()
  // The word is shown as German, and names the choice.
  const choice = page.getByRole('radiogroup', { name: `What does this word mean? ${question.prompt}` })
  await expect(choice.getByText(question.prompt, { exact: true })).toHaveAttribute('lang', 'de')
  await expect(page.getByRole('radio')).toHaveCount(4)
  for (const option of question.options) {
    await expect(page.getByRole('radio', { name: option.meaning.en, exact: true })).toBeVisible()
  }
})

/** The words of the round's result that were nearly right, and right at the second try. */
const rightAtSecondTry = (page: Page) =>
  page.getByRole('list', { name: 'Right at the second try' }).getByRole('listitem')

/** The questions that the result of a round lists as missed at the first try. */
const missedInResult = (page: Page) => page.getByRole('list', { name: 'Missed at the first try' }).getByRole('listitem')

/** The number of the question on screen in its round, from 1. */
const placeOnScreen = async (page: Page) =>
  Number(/\d+/.exec((await page.getByRole('heading', { level: 2 }).first().textContent()) ?? '')?.[0])

/** Brings the question that asks for `word` in German on screen, and leaves it unanswered. */
async function askedFor(page: Page, word: string, words: TestWords = ENGLISH) {
  const question = await firstOfType(page, 'word-for-meaning', (one) => 'word' in one && one.word === word, words)
  if (question.type !== 'word-for-meaning') throw new Error('unreachable')
  return question
}

test('into German the learner reads the meaning with the kind of word beside it: a noun, a verb, what you say', async ({
  page,
}) => {
  const words = [
    ['Tisch', 'noun'],
    ['schlafen', 'verb'],
    ['danke', 'what you say'],
  ] as const
  // A round that an earlier visit left asks for the three words, one after the other, after a word that was read.
  await startWithKeptRound(page, NODE, (pool) => [
    pool.find((question) => question.type === 'meaning-of-word' && question.word === 'Lampe'),
    ...words.map(([word]) => pool.find((question) => question.type === 'word-for-meaning' && question.word === word)),
  ])
  for (const [word, kind] of words) {
    await expect(checkButton(page)).toBeVisible()
    const question = await questionOnScreen(page)
    if (question.type !== 'word-for-meaning') throw new Error('the round asks for a word in German')
    expect(question.word).toBe(word)

    await expect(page.getByText(INTO_GERMAN)).toBeVisible()
    // The kind stands beside the meaning, and is part of what the field is asked by.
    const sentence = page.getByRole('main').locator('p', { hasText: question.prompt.en }).first()
    await expect(sentence).toHaveText(`${question.prompt.en} ${kind}`)
    await expect(page.getByRole('textbox', { name: `${INTO_GERMAN} ${question.prompt.en} ${kind}` })).toBeVisible()
    await answerAndGoOn(page, question, 'right')
  }
})

test('the feedback to a written question about a word has the play button of the word, read or asked for', async ({
  page,
}) => {
  const heard = await listen(page)
  const byEar = [...(await fixturePool(NODE)).values()].filter((question) => question.type === 'hear-a-word')
  await page.goto(`./#/node/${NODE}/test`)

  let played = 0
  for (const type of ['meaning-of-word', 'word-for-meaning'] as const) {
    const question = await firstOfType(page, type)
    if (question.type !== type) throw new Error('unreachable')
    const recording = byEar.find((one) => one.word === question.word)?.audio
    if (!recording) throw new Error(`${question.word} has no recording`)
    // The word as it is learned: what was read, or what was asked for.
    const learned = question.type === 'meaning-of-word' ? question.prompt : (question.answers[0] ?? '')
    await giveAnswer(page, question, 'wrong')
    await checkAnswer(page)

    const word = feedback(page)
      .getByRole('paragraph')
      .filter({ has: page.getByRole('button', { name: 'Listen' }) })
    await expect(word.locator('[lang="de"]')).toHaveText(learned)
    await word.getByRole('button', { name: 'Listen' }).click()
    played += 1
    await expect.poll(async () => (await heard()).played).toHaveLength(played)
    expect((await heard()).played.at(-1)).toBe(audioFile(keyFor(recording, 'kerstin')))
    await goOn(page)
  }
  expect((await heard()).builtInSpeech).toEqual([])
})

test('a noun typed without its article gets the hint "check the article" and a second try; typed right then, it counts as right for the round', async ({
  page,
}) => {
  await page.goto(`./#/node/${NODE}/test`)
  const question = await askedFor(page, 'Tisch')
  const place = await placeOnScreen(page)

  await answerField(page).fill('Tisch')
  await checkButton(page).click()

  // A hint, not a verdict: it names the fault and does not give the answer away.
  await expect(feedback(page)).toContainText('Almost')
  await expect(feedback(page)).toContainText('Check the article.')
  await expect(feedback(page)).toContainText('Type it once more.')
  await expect(feedback(page)).not.toContainText('der Tisch')
  await expect(feedback(page)).not.toContainText('Your answer is wrong')
  // The same question, still open, with what was typed: it is corrected, not typed again.
  await expect(page.getByText(`Question ${place} of 10`)).toBeVisible()
  expect((await questionOnScreen(page)).id).toBe(question.id)
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).not.toContainText('Once more')
  await expect(answerField(page)).toBeEnabled()
  await expect(answerField(page)).toHaveValue('Tisch')
  await expect(answerField(page)).toBeFocused()
  // The same answer cannot be sent a second time by mistake.
  await expect(checkButton(page)).toBeDisabled()

  await answerField(page).fill('der Tisch')
  await checkAnswer(page)

  await expect(feedback(page)).toContainText('Right at the second try')
  await expect(feedback(page).getByRole('definition')).toHaveText(['der Tisch'])
  // The word does not come back: the rest of the round is the other nine questions.
  if ((await goOn(page)) === 'question') {
    await takeTest(page, () => 'right', {
      node: NODE,
      from: place + 1,
      again: () => {
        throw new Error('a word right at the second try was asked again')
      },
    })
  }

  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('9 of 10 right at the first try')
  await expect(missedInResult(page)).toHaveCount(0)
  await expect(rightAtSecondTry(page)).toHaveCount(1)
  await expect(rightAtSecondTry(page)).toContainText(question.prompt.en)
  await expect(rightAtSecondTry(page).getByRole('definition')).toHaveText(['Tisch', 'der Tisch'])
  // The round has ended, so the topic is done (it already was, when the word only came in a later round).
  await expect(page.getByText(/^This topic (is now done|was already done)/)).toBeVisible()
})

test('a sibling word gets a hint that names what was typed and what is asked', async ({ page }) => {
  await page.goto(`./#/node/${NODE}/test`)
  const question = await askedFor(page, 'Dank')

  await answerField(page).fill('danke')
  await checkButton(page).click()

  await expect(feedback(page)).toContainText(
    'This is danke (what you say). The word asked for here is of another kind: noun.',
  )
  await expect(feedback(page).locator('[lang="de"]')).toHaveText(['danke'])
  expect((await questionOnScreen(page)).id).toBe(question.id)

  await answerField(page).fill('der Dank')
  await checkAnswer(page)
  await expect(feedback(page)).toContainText('Right at the second try')
})

test('a second try waits for the learner: after a reload the hint is still there, and the try is still theirs', async ({
  page,
}) => {
  await page.goto(`./#/node/${NODE}/test`)
  const question = await askedFor(page, 'Dank')
  const place = await placeOnScreen(page)
  await answerField(page).fill('Dank')
  await checkButton(page).click()
  await expect(feedback(page)).toContainText('Check the article.')

  await page.reload()

  await expect(page.getByText(`Question ${place} of 10`)).toBeVisible()
  expect((await questionOnScreen(page)).id).toBe(question.id)
  await expect(feedback(page)).toContainText('Check the article.')
  await answerField(page).fill('der Dank')
  await checkAnswer(page)
  await expect(feedback(page)).toContainText('Right at the second try')
})

test('one wrong letter in a long word gets a hint and a second try; a second wrong try is a miss, and the word comes back', async ({
  page,
}) => {
  await page.goto(`./#/node/${NODE}/test`)
  const question = await askedFor(page, 'Fenster')
  const place = await placeOnScreen(page)

  await answerField(page).fill('das Fenstre')
  await checkButton(page).click()
  await expect(feedback(page)).toContainText('One letter is wrong. Check the spelling.')

  // Nearly right again: there is no third try.
  await answerField(page).fill('das Fenstr')
  await checkAnswer(page)
  await expect(feedback(page)).toContainText('Your answer is wrong')
  await expect(feedback(page).getByRole('definition')).toHaveText(['das Fenstr', 'das Fenster'])

  // It comes back later in the round, as any miss, and is then typed right.
  if ((await goOn(page)) === 'question') await takeTest(page, () => 'right', { node: NODE, from: place + 1 })
  await expect(page.getByRole('main')).toContainText('9 of 10 right at the first try')
  await expect(rightAtSecondTry(page)).toHaveCount(0)
  await expect(missedInResult(page)).toHaveCount(1)
  await expect(missedInResult(page)).toContainText(question.prompt.en)
  await expect(missedInResult(page).getByRole('definition')).toHaveText(['das Fenstre', 'das Fenster'])
})

test('a name that takes no article is shown bare, and typed with an article it gets the hint for the article', async ({
  page,
}) => {
  await page.goto(`./#/node/${NODE}`)
  const deutschland = wordsOnPage(page).filter({ hasText: 'Germany' })
  await expect(deutschland.locator('[lang="de"]').first()).toHaveText('Deutschland')
  await expect(deutschland).toContainText('noun')

  await page.goto(`./#/node/${NODE}/test`)
  await askedFor(page, 'Deutschland')
  await expect(page.getByText(INTO_GERMAN)).toBeVisible()
  await answerField(page).fill('das Deutschland')
  await checkButton(page).click()
  await expect(feedback(page)).toContainText('Check the article.')

  await answerField(page).fill('Deutschland')
  await checkAnswer(page)
  await expect(feedback(page)).toContainText('Right at the second try')
  await expect(feedback(page).getByRole('definition')).toHaveText(['Deutschland'])
})

test('a short word with a wrong letter, or another word, is a miss at once, with no second try', async ({ page }) => {
  await page.goto(`./#/node/${NODE}/test`)
  await askedFor(page, 'Bett')

  await answerField(page).fill('das Bet')
  await checkAnswer(page)

  await expect(feedback(page)).toContainText('Your answer is wrong')
  await expect(feedback(page).getByRole('definition')).toHaveText(['das Bet', 'das Bett'])
})

test('a Persian learner is asked by the Persian meaning; the report of a problem names the word’s question', async ({
  page,
}) => {
  await page.goto(`./#/node/${NODE}/test`)
  await page.getByRole('button', { name: 'فارسی' }).click()
  const question = await firstOfType(page, 'word-for-meaning', undefined, PERSIAN)
  if (question.type !== 'word-for-meaning') throw new Error('unreachable')

  await expect(page.getByRole('textbox', { name: new RegExp(escaped(question.prompt.fa)) })).toBeVisible()
  const issue = await reportedIssue(reportLink(page))
  expect(issue.node).toBe(NODE)
  expect(issue.question).toBe(question.id)
  expect(issue.body).toContain(`Prompt: ${question.prompt.fa}`)
})

test('in Persian the kind of word and the hint read right to left, with the German in the hint left to right', async ({
  page,
}) => {
  await page.goto(`./#/node/${NODE}/test`)
  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const question = await askedFor(page, 'Dank', PERSIAN)

  // The kind of word is Persian, and stands after the Persian meaning: to its left.
  await expect(page.getByRole('textbox', { name: new RegExp(`${escaped(question.prompt.fa)} اسم$`) })).toBeVisible()
  const meaning = page.getByRole('main').getByText(question.prompt.fa, { exact: true })
  const kind = page.getByRole('main').getByText('اسم', { exact: true })
  expect(await readsLeftToRight(kind)).toBe(false)
  expect(await startsOnTheRight(meaning)).toBe(true)
  const [meaningBox, kindBox] = [await meaning.boundingBox(), await kind.boundingBox()]
  if (!meaningBox || !kindBox) throw new Error('the meaning and the kind of word are not on the page')
  expect(kindBox.x + kindBox.width).toBeLessThanOrEqual(meaningBox.x)

  await answerField(page).fill('danke')
  await checkButton(page, PERSIAN).click()

  // The hint is Persian, laid out from the right, and names both kinds in Persian.
  await expect(feedback(page)).toContainText('تقریباً درست')
  await expect(feedback(page)).toContainText('(چیزی که می‌گویید)')
  await expect(feedback(page)).toContainText('کلمه‌ای که این‌جا خواسته شده «اسم» است.')
  await expect(feedback(page)).toContainText('یک بار دیگر بنویسید.')
  expect(await feedback(page).evaluate((element) => getComputedStyle(element).direction)).toBe('rtl')
  const almost = feedback(page).getByText('تقریباً درست')
  expect(await startsOnTheRight(almost)).toBe(true)
  expect(await readsLeftToRight(almost)).toBe(false)
  // The word that was typed is German: it reads left to right inside the Persian sentence.
  const typed = feedback(page).locator('[lang="de"]')
  await expect(typed).toHaveText(['danke'])
  await expect(typed).toHaveAttribute('dir', 'ltr')
  expect(await readsLeftToRight(typed)).toBe(true)

  await answerField(page).fill('der Dank')
  await checkAnswer(page, PERSIAN)
  await expect(feedback(page)).toContainText('در بار دوم درست')
})

test('a learner who reads in German is asked for the word by its German definition', async ({ page }) => {
  await page.goto(`./#/node/${NODE}/test`)
  await page.getByRole('button', { name: 'Deutsch' }).click()
  const question = await askedFor(page, 'Tisch', GERMAN)

  // The definition is German: shown as German, and with the kind of word the name of the field.
  const field = page.getByRole('textbox', { name: new RegExp(`${escaped(question.prompt.de)} Nomen$`) })
  await expect(field).toBeVisible()
  await expect(page.getByText(question.prompt.de, { exact: true })).toHaveAttribute('lang', 'de')

  // The hint for a second try is simple German too.
  await answerField(page).fill('Tisch')
  await checkButton(page, GERMAN).click()
  await expect(feedback(page)).toContainText('Fast richtig')
  await expect(feedback(page)).toContainText('Prüf den Artikel.')
})

/**
 * Answers the round on screen right until a question of `type` (that also
 * passes `also`) comes, and leaves that one unanswered. A round asks ten of
 * the fourteen words, half of them in each direction, so a question of a
 * type comes within the first round; one about a given word may not, and
 * then another round is taken. It starts wherever the page is: in a round,
 * or at the result of one.
 */
async function firstOfType(
  page: Page,
  type: FixtureQuestion['type'],
  also: (question: FixtureQuestion) => boolean = () => true,
  words: TestWords = ENGLISH,
): Promise<FixtureQuestion> {
  const newRound = page.getByRole('button', { name: words.newRound })
  // A word is asked for in about one round of three: 600 answers are sixty rounds.
  for (let answers = 0; answers < 600; answers += 1) {
    await expect(checkButton(page, words).or(newRound)).toBeVisible()
    if (await newRound.isVisible()) {
      await newRound.click()
      continue
    }
    const question = await questionOnScreen(page)
    if (question.type === type && also(question)) return question
    await answerAndGoOn(page, question, 'right', words)
  }
  throw new Error(`no such ${type} question came up`)
}

/** Text for a pattern that matches it as written. */
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
