import type { Locator, Page } from '@playwright/test'
import { expect, test } from './test.ts'

// How the rule of the fixture's grammar-102 "Fixture plurals" reads on a phone, in English and Persian. Its
// German has short endings (-e, -en, -er), and its Persian has German sentences of several lengths. The
// layout is measured at every width a phone may have, so that a word or a sentence that happens to fall at
// the end of a row at one width is caught.

/** The widths of a phone, in CSS pixels, one apart. */
const PHONE_WIDTHS = Array.from({ length: 121 }, (_, index) => 320 + index)

const RULE_NAME = { en: 'Rule', fa: 'قاعده' } as const

async function openRule(page: Page, language: 'en' | 'fa') {
  await page.goto('./#/node/grammar-102')
  if (language === 'fa') await page.getByRole('button', { name: 'فارسی' }).click()
  const rule = page.getByRole('region', { name: RULE_NAME[language] })
  await expect(rule.getByRole('listitem').first()).toBeVisible()
  return rule
}

/** Runs `measure` at each phone width, and returns what it found at each width where it found anything. */
async function atEveryPhoneWidth<T>(page: Page, measure: () => Promise<T[]>) {
  const found: { width: number; what: T[] }[] = []
  for (const width of PHONE_WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    const what = await measure()
    if (what.length > 0) found.push({ width, what })
  }
  return found
}

/** The German words in `rule` whose letters are drawn on more than one row. */
const germanWordsBrokenAcrossRows = (rule: Locator) =>
  rule.evaluate((element) => {
    const broken: string[] = []
    for (const german of element.querySelectorAll('[lang="de"]')) {
      const walker = document.createTreeWalker(german, NodeFilter.SHOW_TEXT)
      const letters: { letter: string; top: number; height: number }[] = []
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? ''
        for (let index = 0; index < text.length; index++) {
          const range = document.createRange()
          range.setStart(node, index)
          range.setEnd(node, index + 1)
          const { top, height } = range.getBoundingClientRect()
          letters.push({ letter: text.charAt(index), top, height })
        }
      }
      let word: typeof letters = []
      for (const letter of [...letters, { letter: ' ', top: 0, height: 0 }]) {
        if (!/\s/.test(letter.letter)) {
          word.push(letter)
          continue
        }
        const [first] = word
        if (first && word.some(({ top }) => Math.abs(top - first.top) > first.height / 2)) {
          broken.push(word.map(({ letter }) => letter).join(''))
        }
        word = []
      }
    }
    return broken
  })

for (const language of ['en', 'fa'] as const) {
  test(`in ${language === 'en' ? 'English' : 'Persian'}, a German word in the rule is never broken across rows on a phone`, async ({
    page,
  }) => {
    const rule = await openRule(page, language)

    expect(await atEveryPhoneWidth(page, () => germanWordsBrokenAcrossRows(rule))).toEqual([])
  })
}

/**
 * Each German sentence set off in `rule`, as it is drawn: in how many boxes, on how many rows, whether its
 * letters read left to right and then top to bottom, whether it stays inside the rule's column, and whether
 * the mark right after it («.», «،») stays on its last row.
 */
const germanSentencesOf = (rule: Locator) =>
  rule.evaluate((element) => {
    const column = element.getBoundingClientRect()
    return [...element.querySelectorAll('.de-sentence')].map((sentence) => {
      const letters: DOMRect[] = []
      const walker = document.createTreeWalker(sentence, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? ''
        for (let index = 0; index < text.length; index++) {
          if (/\s/.test(text.charAt(index))) continue
          const range = document.createRange()
          range.setStart(node, index)
          range.setEnd(node, index + 1)
          letters.push(range.getBoundingClientRect())
        }
      }
      let rows = 1
      let inOrder = true
      for (let index = 1; index < letters.length; index++) {
        const [before, letter] = [letters[index - 1], letters[index]] as [DOMRect, DOMRect]
        if (letter.top > before.top + before.height / 2) rows += 1
        else if (Math.abs(letter.top - before.top) > before.height / 2 || letter.left < before.left) inOrder = false
      }
      const box = sentence.getBoundingClientRect()
      const after = sentence.nextSibling
      let markOnItsRow = true
      if (after?.nodeType === Node.TEXT_NODE && /^\S/.test(after.textContent ?? '')) {
        const range = document.createRange()
        range.setStart(after, 0)
        range.setEnd(after, 1)
        markOnItsRow = range.getBoundingClientRect().top < box.bottom - 2
      }
      return {
        text: sentence.textContent ?? '',
        boxes: sentence.getClientRects().length,
        rows,
        inOrder,
        inColumn: box.left >= column.left - 0.5 && box.right <= column.right + 0.5,
        markOnItsRow,
      }
    })
  })

test('in Persian, a German sentence in the rule stays in one piece on a phone, and a long one wraps inside its own box', async ({
  page,
}) => {
  const rule = await openRule(page, 'fa')
  const long = 'Die neuen Tische und die alten Lampen stehen jetzt zusammen im großen Wohnzimmer.'

  const found = await atEveryPhoneWidth(page, async () =>
    (await germanSentencesOf(rule)).filter(
      (sentence) =>
        sentence.boxes !== 1 ||
        !sentence.inOrder ||
        !sentence.inColumn ||
        !sentence.markOnItsRow ||
        // A sentence shorter than a row stays on one row; the long one is longer than a row on every phone.
        (sentence.text === long ? sentence.rows < 2 : sentence.rows !== 1),
    ),
  )

  expect(found).toEqual([])
  expect((await germanSentencesOf(rule)).map(({ text }) => text)).toContain(long)
})
