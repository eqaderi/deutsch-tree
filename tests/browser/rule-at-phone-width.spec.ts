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
