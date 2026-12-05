import type { Page } from '@playwright/test'
import {
  answerAndGoOn,
  checkAnswer,
  ENGLISH,
  type FixtureQuestion,
  feedback,
  goOn,
  PERSIAN,
  questionOnScreen,
  reportedIssue,
  reportLink,
  type TestWords,
  takeTest,
} from './taking-a-test.ts'
import { expect, test } from './test.ts'

/** The fixture's published vocabulary node: eleven words about the home. A round asks ten of them, each once. */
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
  await expect(wordsOnPage(page)).toHaveCount(11)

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

test('a round asks from German and into German, each word once; with all right it ends and marks the topic done', async ({
  page,
}) => {
  const met = await takeVocabularyTest(page, () => 'right')

  const directions = met.map((question) => question.type)
  expect(directions.filter((type) => type === 'meaning-of-word')).toHaveLength(5)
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

test('into German the learner reads the meaning and must type a noun with its article', async ({ page }) => {
  await page.goto(`./#/node/${NODE}/test`)
  const question = await firstOfType(
    page,
    'word-for-meaning',
    (one) => one.type === 'word-for-meaning' && /^(der|die|das) /.test(one.answers[0] ?? ''),
  )
  if (question.type !== 'word-for-meaning') throw new Error('unreachable')
  const [learned = ''] = question.answers
  const bare = learned.replace(/^(der|die|das) /, '')

  await expect(page.getByText(INTO_GERMAN)).toBeVisible()
  await expect(page.getByRole('textbox', { name: `${INTO_GERMAN} ${question.prompt.en}` })).toBeVisible()
  await page.getByRole('textbox').fill(bare)
  const place = Number(/\d+/.exec((await page.getByRole('heading', { level: 2 }).first().textContent()) ?? '')?.[0])
  await checkAnswer(page)
  // At once: the noun without its article is wrong, and the right answer has the article.
  await expect(feedback(page)).toContainText('Your answer is wrong')
  await expect(feedback(page).getByRole('definition')).toHaveText([bare, learned])
  // The word comes back later in the round and is then typed with its article.
  if ((await goOn(page)) === 'question') await takeTest(page, () => 'right', { node: NODE, from: place + 1 })

  await expect(page.getByRole('heading', { name: 'Round finished' })).toBeVisible()
  await expect(page.getByRole('main')).toContainText('9 of 10 right at the first try')
  const wrong = page.getByRole('list', { name: 'Missed at the first try' }).getByRole('listitem')
  await expect(wrong).toHaveCount(1)
  await expect(wrong).toContainText(question.prompt.en)
  await expect(wrong.getByRole('term')).toHaveText(['Your answer', 'Right answer'])
  await expect(wrong.getByRole('definition').nth(0)).toContainText(bare)
  await expect(wrong.getByRole('definition').nth(1)).toContainText(learned)
})

test('a name that takes no article is shown bare, and typed with an article it is wrong', async ({ page }) => {
  await page.goto(`./#/node/${NODE}`)
  const deutschland = wordsOnPage(page).filter({ hasText: 'Germany' })
  await expect(deutschland.locator('[lang="de"]').first()).toHaveText('Deutschland')
  await expect(deutschland).toContainText('noun')

  await page.goto(`./#/node/${NODE}/test`)
  const question = await firstOfType(page, 'word-for-meaning', (one) => 'word' in one && one.word === 'Deutschland')
  await expect(page.getByText(INTO_GERMAN)).toBeVisible()
  await page.getByRole('textbox').fill('das Deutschland')
  const place = Number(/\d+/.exec((await page.getByRole('heading', { level: 2 }).first().textContent()) ?? '')?.[0])
  await checkAnswer(page)
  await expect(feedback(page).getByRole('definition')).toHaveText(['das Deutschland', 'Deutschland'])
  if ((await goOn(page)) === 'question') await takeTest(page, () => 'right', { node: NODE, from: place + 1 })

  await expect(page.getByRole('main')).toContainText('9 of 10 right at the first try')
  const wrong = page.getByRole('list', { name: 'Missed at the first try' }).getByRole('listitem')
  await expect(wrong).toHaveCount(1)
  if (question.type === 'word-for-meaning') await expect(wrong).toContainText(question.prompt.en)
  await expect(wrong.getByRole('definition').nth(0)).toContainText('das Deutschland')
  await expect(wrong.getByRole('definition').nth(1)).toHaveText('Deutschland')
})

test('a Persian learner is asked by the Persian meaning; the report of a problem names the word’s question', async ({
  page,
}) => {
  await page.goto(`./#/node/${NODE}/test`)
  await page.getByRole('button', { name: 'فارسی' }).click()
  const question = await firstOfType(page, 'word-for-meaning', undefined, PERSIAN)
  if (question.type !== 'word-for-meaning') throw new Error('unreachable')

  await expect(page.getByRole('textbox', { name: new RegExp(`${escaped(question.prompt.fa)}$`) })).toBeVisible()
  const issue = await reportedIssue(reportLink(page))
  expect(issue.node).toBe(NODE)
  expect(issue.question).toBe(question.id)
  expect(issue.body).toContain(`Prompt: ${question.prompt.fa}`)
})

test('a learner who reads in German is asked for the word by its German definition', async ({ page }) => {
  await page.goto(`./#/node/${NODE}/test`)
  await page.getByRole('button', { name: 'Deutsch' }).click()
  const question = await firstOfType(page, 'word-for-meaning', undefined, GERMAN)
  if (question.type !== 'word-for-meaning') throw new Error('unreachable')

  // The definition is German: shown as German, and the name of the field.
  const field = page.getByRole('textbox', { name: new RegExp(`${escaped(question.prompt.de)}$`) })
  await expect(field).toBeVisible()
  await expect(page.getByText(question.prompt.de, { exact: true })).toHaveAttribute('lang', 'de')
})

/**
 * Answers the round on screen right until a question of `type` (that also
 * passes `also`) comes, and leaves that one unanswered. A round asks half
 * of its words in each direction, so a question of a type comes within the
 * first round; one about a given word may not, and then another round is
 * taken.
 */
async function firstOfType(
  page: Page,
  type: FixtureQuestion['type'],
  also: (question: FixtureQuestion) => boolean = () => true,
  words: TestWords = ENGLISH,
): Promise<FixtureQuestion> {
  for (let round = 1; round <= 40; round += 1) {
    if (round > 1) await page.getByRole('button', { name: words.newRound }).click()
    for (let place = 1; place <= 10; place += 1) {
      await expect(page.getByText(words.questionOf(place, 10))).toBeVisible()
      const question = await questionOnScreen(page)
      if (question.type === type && also(question)) return question
      await answerAndGoOn(page, question, 'right', words)
    }
  }
  throw new Error(`no such ${type} question came up in 40 rounds`)
}

/** Text for a pattern that matches it as written. */
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
