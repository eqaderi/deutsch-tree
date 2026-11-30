import type { Page } from '@playwright/test'

/**
 * The fixture book in the exam view: the right answers of its key and a
 * hand that marks the answer sheet. The book is the synthetic book of
 * tests/pack-builder/fixture.ts; its answers are the lines of that book's key.
 */

/** The answers of exam 1 in the fixture book's key, by module and part. */
export const KEY = {
  lesen: {
    2: ['a', 'c', 'b', 'b', 'a', 'c'],
  },
  hoeren: {
    1: ['falsch', 'b', 'richtig', 'a', 'richtig', 'c', 'falsch', 'a', 'falsch', 'b'],
    2: ['c', 'a', 'b', 'b', 'a'],
    3: ['richtig', 'falsch', 'falsch', 'richtig', 'falsch', 'richtig', 'richtig'],
    4: ['a', 'c', 'b', 'b', 'a', 'c', 'a', 'b'],
  },
} as const

/** Marks the answer sheet on screen: one choice for each item, from the given number on. */
export async function markSheet(page: Page, firstItem: number, choices: readonly string[]) {
  const sheet = page.getByRole('region', { name: 'Answer sheet' })
  for (const [index, choice] of choices.entries()) {
    await sheet
      .getByRole('radiogroup', { name: `Item ${firstItem + index}` })
      .getByRole('radio', { name: choice, exact: true })
      .check()
  }
}
