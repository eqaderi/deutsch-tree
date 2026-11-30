import type { Page } from '@playwright/test'
import { FIXTURE_BOOK_ZIP } from './fixture-book-zip.ts'

/**
 * The fixture book in the exam view: a hand that adds it and opens its
 * modules, the right answers of its key and a hand that marks the answer sheet. The book is the synthetic book of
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

/** A file a test makes, as the file picker hands it to the page. */
export interface ChosenFile {
  name: string
  mimeType: string
  buffer: Buffer
}

/**
 * Presses "Add a book" on "Your exam books" and chooses the zip in the file
 * picker, as a learner does: a file on disk, or one a test made.
 */
export async function addBook(page: Page, zip: string | ChosenFile = FIXTURE_BOOK_ZIP) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add a book' }).click()
  await (await chooser).setFiles(zip)
}

/** Opens a module of exam 1 of the added fixture book from "Your exam books". */
export async function openModule(page: Page, module: 'Lesen' | 'Hören') {
  await page
    .getByRole('region', { name: 'Fixture book' })
    .getByRole('listitem')
    .filter({ hasText: 'Exam 1' })
    .getByRole('link', { name: module })
    .click()
}
