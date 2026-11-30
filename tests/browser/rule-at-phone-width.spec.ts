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

/**
 * The empty space between the texts of the rule's points, in pixels, measured from the letters drawn (not
 * from the boxes around them): `betweenPoints` from the last row of each point (its last line, if it has
 * lines) to the first row of the next, and `inTrees` from the text of a point with lines to its first line,
 * and from each line to the next.
 */
const spacesOf = (rule: Locator) =>
  rule.evaluate((element) => {
    /** From the top of the first row of letters in `block` to the bottom of its last, leaving out `skip`. */
    const letters = (block: Element, skip: string) => {
      let top = Number.POSITIVE_INFINITY
      let bottom = Number.NEGATIVE_INFINITY
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim() || node.parentElement?.closest(skip)) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const row of range.getClientRects()) {
          top = Math.min(top, row.top)
          bottom = Math.max(bottom, row.bottom)
        }
      }
      return { top, bottom }
    }
    const betweenPoints: number[] = []
    const inTrees: number[] = []
    const points = [...element.querySelectorAll('.rule-points > li')]
    let before: number | undefined
    for (const point of points) {
      const text = letters(point, '.rule-lines, .term-explanation')
      if (before !== undefined) betweenPoints.push(text.top - before)
      before = text.bottom
      for (const line of point.querySelectorAll('.rule-lines > li')) {
        const { top, bottom } = letters(line, '.term-explanation')
        inTrees.push(top - before)
        before = bottom
      }
    }
    return { betweenPoints, inTrees }
  })

for (const language of ['en', 'fa'] as const) {
  test(`in ${language === 'en' ? 'English' : 'Persian'}, a German word in the rule is never broken across rows on a phone`, async ({
    page,
  }) => {
    const rule = await openRule(page, language)

    expect(await atEveryPhoneWidth(page, () => germanWordsBrokenAcrossRows(rule))).toEqual([])
  })

  test(`in ${language === 'en' ? 'English' : 'Persian'}, the lines of a point sit closer to each other and to their point than one point to the next`, async ({
    page,
  }) => {
    const rule = await openRule(page, language)

    const found = await atEveryPhoneWidth(page, async () => {
      const { betweenPoints, inTrees } = await spacesOf(rule)
      expect(inTrees.length).toBeGreaterThan(1)
      // Clearly more: the space between two points is at least twice the largest space inside a tree.
      return Math.min(...betweenPoints) >= 2 * Math.max(...inTrees) ? [] : [{ betweenPoints, inTrees }]
    })

    expect(found).toEqual([])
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

/** Each German part of `rule` (a word, a phrase or a sentence) that is drawn in more than one piece. */
const germanPartsInPieces = (rule: Locator) =>
  rule.evaluate((element) =>
    [...element.querySelectorAll('.de')]
      .filter((german) => german.getClientRects().length > 1)
      .map((german) => german.textContent ?? ''),
  )

test('in Persian, a German phrase in the rule stays in one piece on a phone', async ({ page }) => {
  const rule = await openRule(page, 'fa')

  expect(await atEveryPhoneWidth(page, () => germanPartsInPieces(rule))).toEqual([])
  expect(await rule.locator('.de').allTextContents()).toContain('die Lampen')
})
