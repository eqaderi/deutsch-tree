import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { KEY, markSheet } from './exam-book.ts'
import { FIXTURE_BOOK_ZIP } from './fixture-book-zip.ts'
import { expect, test } from './test.ts'

/**
 * Exam books added as a zip on "Your exam books". The zip is the fixture book
 * of tests/pack-builder/fixture.ts, made by the build command
 * (tests/browser/fixture-book-zip.ts). Each test starts with a browser that
 * holds no book.
 */

/** Presses "Add a book" and chooses the zip in the file picker, as a learner does. */
async function addBook(page: Page, zip: string = FIXTURE_BOOK_ZIP) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add a book' }).click()
  await (await chooser).setFiles(zip)
}

/** Opens a module of exam 1 of the added fixture book from "Your exam books". */
async function openModule(page: Page, module: 'Lesen' | 'Hören') {
  await page
    .getByRole('region', { name: 'Fixture book' })
    .getByRole('listitem')
    .filter({ hasText: 'Exam 1' })
    .getByRole('link', { name: module })
    .click()
}

const HOW_TO = [
  'A book comes as one zip file, for example on your flash disk.',
  /Press “Add a book” and choose that zip\. The book is copied into this browser on this laptop; nothing is uploaded\. The zip can stay where it is, so you can add it again on another laptop\./,
]

test('with no book added, the page only says what to do with the zip', async ({ page }) => {
  await page.goto('./#/packs')

  await expect(page.getByRole('heading', { level: 1, name: 'Your exam books' })).toBeVisible()
  for (const text of HOW_TO) await expect(page.getByText(text)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add a book' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(0)
})

test('a book zip added on "Your exam books" is listed with its exams, also after a reload', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Your exam books' }).click()
  await addBook(page)

  const book = page.getByRole('region', { name: 'Fixture book' })
  await expect(book).toBeVisible()
  await expect(book.getByText('2 exams')).toBeVisible()
  for (const exam of ['Exam 1', 'Exam 2']) {
    const row = book.getByRole('listitem').filter({ hasText: exam })
    await expect(row.getByRole('link')).toHaveText(['Lesen', 'Hören', 'Schreiben', 'Sprechen'])
  }

  await expect(page.getByRole('status')).toHaveText('“Fixture book” is added.')
  // What to do with a zip stays above the list.
  const howTo = await page.getByText(HOW_TO[0] as string).boundingBox()
  const listed = await book.boundingBox()
  expect(howTo && listed && howTo.y < listed.y).toBe(true)

  await page.reload()
  await expect(page.getByRole('region', { name: 'Fixture book' })).toBeVisible()
})

test("an added book's reading part shows its pages beside an answer sheet and is scored from its key", async ({
  page,
}) => {
  await page.goto('./#/packs')
  await addBook(page)
  await openModule(page, 'Lesen')
  await page.getByRole('link', { name: 'Part 2', exact: true }).click()

  // Part 2 of exam 1 is on pages 3 and 4 of the book, and on no other.
  const pages = page.getByRole('region', { name: 'Pages of the book' })
  await expect(pages.getByRole('figure')).toHaveCount(2)
  await expect(pages.getByRole('figure', { name: 'Page 3 of the book' }).getByText('Fixture page 3')).toBeAttached()
  await expect(pages.getByRole('figure', { name: 'Page 4 of the book' }).getByText('Fixture page 4')).toBeAttached()

  await markSheet(page, 7, [...KEY.lesen[2].slice(0, 5), 'b'])
  await page.getByRole('button', { name: /Check answers/ }).click()

  const result = page.getByRole('region', { name: 'Result of part 2' })
  await expect(result.getByText('83', { exact: true })).toBeVisible()
  await expect(result.getByText('5 of 6 right')).toBeVisible()
  await expect(result.getByRole('listitem').filter({ hasText: 'Item 12' })).toContainText('Right answerc')
})

test("an added book's listening part plays its recordings from this browser, and the module is scored out of 100", async ({
  page,
}) => {
  await page.goto('./#/packs')
  await addBook(page)
  const fetched: string[] = []
  page.on('request', (request) => {
    if (request.url().startsWith('http')) fetched.push(request.url())
  })
  await openModule(page, 'Hören')

  const audio = page.getByRole('region', { name: 'Recording' }).locator('audio')
  // The stored file itself, not a copy held in the page, and nothing asked of the server.
  await expect(audio).toHaveAttribute('src', /^blob:/)
  const duration = await audio.evaluate(
    (element: HTMLAudioElement) =>
      new Promise<number>((resolve, reject) => {
        if (element.readyState >= 1) resolve(element.duration)
        element.addEventListener('loadedmetadata', () => resolve(element.duration))
        element.addEventListener('error', () => reject(new Error(`audio error ${element.error?.code}`)))
        element.load()
      }),
  )
  expect(duration).toBeGreaterThan(0)

  const parts = [KEY.hoeren[1], KEY.hoeren[2], KEY.hoeren[3], KEY.hoeren[4]]
  let firstItem = 1
  for (const [index, answers] of parts.entries()) {
    const part = index + 1
    if (part > 1) await page.getByRole('link', { name: `Part ${part}`, exact: true }).click()
    await expect(page.getByRole('region', { name: 'Recording' }).locator('audio')).toHaveAttribute('src', /^blob:/)
    // One mistake, in part 3.
    await markSheet(page, firstItem, part === 3 ? ['falsch', ...answers.slice(1)] : answers)
    await page.getByRole('button', { name: /Check answers/ }).click()
    await expect(page.getByRole('region', { name: `Result of part ${part}` })).toBeVisible()
    firstItem += answers.length
  }

  const module = page.getByRole('region', { name: /Hören.*: your result/ })
  await expect(module.getByText('97', { exact: true })).toBeVisible()
  await expect(module.getByText('29 of 30 right')).toBeVisible()
  expect(fetched.filter((url) => /\.(mp3|pdf)$|pack\.json|answers\.json/.test(url))).toEqual([])
})

test('progress is shown while a book is added', async ({ page }) => {
  // A slow disk: after the first part of the book, writing waits until the test lets it go on.
  await page.addInitScript(() => {
    const write = FileSystemWritableFileStream.prototype.write
    let writes = 0
    let goOn: () => void = () => {}
    const held = new Promise<void>((resolve) => {
      goOn = resolve
    })
    Object.assign(window, { goOn: () => goOn() })
    FileSystemWritableFileStream.prototype.write = async function (this: FileSystemWritableFileStream, data) {
      writes += 1
      if (writes > 3) await held
      return write.call(this, data)
    }
  })
  await page.goto('./#/packs')
  await addBook(page)

  const progress = page.getByRole('progressbar', { name: 'Adding the book' })
  await expect(progress).toBeVisible()
  // Part of the book is copied, and the bar and the words say how much.
  await expect
    .poll(async () => {
      const percent = Number(await progress.getAttribute('value'))
      const said = await page.getByRole('status').textContent()
      return percent > 0 && percent < 100 && said === `Adding the book… ${percent}%`
    })
    .toBe(true)
  await expect(page.getByRole('button', { name: 'Add a book' })).toBeDisabled()

  await page.evaluate(() => (window as unknown as { goOn: () => void }).goOn())
  await expect(page.getByRole('region', { name: 'Fixture book' })).toBeVisible()
  await expect(progress).toHaveCount(0)
})

test('a zip that fails while it is copied leaves nothing stored', async ({ page }) => {
  // The fixture zip with one byte of a recording changed, as on a damaged flash disk.
  const zip = await readFile(FIXTURE_BOOK_ZIP)
  // Its entry: a local header (30 bytes, then the name; no extra field) holding that name.
  const name = Buffer.from('exams/01/hoeren-2.mp3')
  let header = zip.indexOf(name)
  while (zip.readUInt32LE(header - 30) !== 0x04034b50) header = zip.indexOf(name, header + 1)
  const recording = header + name.length
  zip[recording + 100] = (zip[recording + 100] as number) ^ 0xff

  await page.goto('./#/packs')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add a book' }).click()
  await (await chooser).setFiles({ name: 'fixture-book.zip', mimeType: 'application/zip', buffer: zip })

  await expect(page.getByRole('alert')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Add a book' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Fixture book' })).toHaveCount(0)
  // No file of the book is left in the browser's storage, not even in a folder the list does not name.
  const stored = await page.evaluate(async () => {
    const files: string[] = []
    const walk = async (folder: FileSystemDirectoryHandle, path: string) => {
      for await (const [name, handle] of folder.entries()) {
        if (handle.kind === 'directory') await walk(handle as FileSystemDirectoryHandle, `${path}${name}/`)
        else files.push(`${path}${name}`)
      }
    }
    await walk(await navigator.storage.getDirectory(), '')
    return files
  })
  expect(stored).toEqual([])
})
