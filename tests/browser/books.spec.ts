import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { unzipSync, zipSync } from 'fflate'
import { addBook, type ChosenFile, KEY, markSheet, openModule } from './exam-book.ts'
import { FIXTURE_BOOK_ZIP } from './fixture-book-zip.ts'
import { expect, test } from './test.ts'

/**
 * Exam books added as a zip on "Your exam books". The zip is the fixture book
 * of tests/pack-builder/fixture.ts, made by the build command
 * (tests/browser/fixture-book-zip.ts). Each test starts with a browser that
 * holds no book.
 */

/** The fixture book's zip with its files changed: `undefined` leaves a file out. */
async function fixtureZipWith(changes: Record<string, Uint8Array<ArrayBuffer> | undefined>): Promise<ChosenFile> {
  const entries = { ...unzipSync(new Uint8Array(await readFile(FIXTURE_BOOK_ZIP))) }
  for (const [name, bytes] of Object.entries(changes)) {
    if (bytes === undefined) delete entries[name]
    else entries[name] = bytes
  }
  return { name: 'fixture-book.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync(entries, { level: 0 })) }
}

/** The names of the books on the page, as their headings say. */
const listedBooks = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 })

/** Every file in this browser's storage for the site, by its path. */
function storedFiles(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const files: string[] = []
    const walk = async (folder: FileSystemDirectoryHandle, path: string) => {
      for await (const [name, handle] of folder.entries()) {
        if (handle.kind === 'directory') await walk(handle as FileSystemDirectoryHandle, `${path}${name}/`)
        else files.push(`${path}${name}`)
      }
    }
    await walk(await navigator.storage.getDirectory(), '')
    return files.sort()
  })
}

const HOW_TO = [
  'A book comes as one zip file, for example on your flash disk.',
  /Press “Add a book” and choose that zip\. The book is copied into this browser on this laptop; nothing is uploaded\. The zip can stay where it is, so you can add it again on another laptop\./,
]

const NO_BOOK =
  'No book is added in this browser. If you added one before, the browser may have cleared what it kept: add the zip again.'

test('with no book added, the page only says what to do with the zip', async ({ page }) => {
  await page.goto('./#/packs')

  await expect(page.getByRole('heading', { level: 1, name: 'Your exam books' })).toBeVisible()
  // Also what a learner sees whose browser cleared the books it kept.
  await expect(page.getByText(NO_BOOK)).toBeVisible()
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
  await expect(page.getByText(NO_BOOK)).toHaveCount(0)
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
  expect(await storedFiles(page)).toEqual([])
})

test('what a tab closed while adding a book left behind is deleted when the books are next opened', async ({
  page,
}) => {
  await page.goto('./#/packs')
  await addBook(page)
  await expect(listedBooks(page)).toHaveText(['Fixture book'])
  // A folder the list does not name, as adding leaves it when its tab is closed halfway.
  await page.evaluate(async () => {
    const books = await (await navigator.storage.getDirectory()).getDirectoryHandle('books')
    const left = await books.getDirectoryHandle('fixture-book.0a1b2c3d', { create: true })
    const writable = await (await left.getFileHandle('pack.json', { create: true })).createWritable()
    await writable.write('{}')
    await writable.close()
  })

  await page.reload()
  await expect(listedBooks(page)).toHaveText(['Fixture book'])
  await expect
    .poll(async () => (await storedFiles(page)).filter((file) => file.startsWith('books/fixture-book.0a1b2c3d/')))
    .toEqual([])
  // The book itself is untouched.
  await openModule(page, 'Lesen')
  await expect(page.getByRole('region', { name: 'Answer sheet' })).toBeVisible()
})

const wrongFiles: Array<{ wrong: string; file: () => Promise<ChosenFile>; says: RegExp }> = [
  {
    wrong: 'a file that is not a zip',
    file: async () => ({ name: 'notes.zip', mimeType: 'application/zip', buffer: Buffer.from('Not a zip at all.') }),
    says: /This file is not a zip, or only part of it was copied\./,
  },
  {
    wrong: 'a zip without a description of a book',
    file: () => fixtureZipWith({ 'pack.json': undefined }),
    says: /This zip holds no book: it has no description of a book \(pack\.json\)\./,
  },
  {
    wrong: 'a zip missing a recording',
    file: () => fixtureZipWith({ 'exams/01/hoeren-2.mp3': undefined }),
    says: /Files of the book are missing from this zip\..*exams\/01\/hoeren-2\.mp3/s,
  },
]

for (const { wrong, file, says } of wrongFiles) {
  test(`${wrong} gets its own message and leaves the books as they were`, async ({ page }) => {
    await page.goto('./#/packs')
    await addBook(page)
    await expect(listedBooks(page)).toHaveText(['Fixture book'])

    await addBook(page, await file())

    const alert = page.getByRole('alert')
    await expect(alert).toContainText('This file could not be added as a book. Nothing was stored.')
    await expect(alert).toContainText(says)
    await expect(listedBooks(page)).toHaveText(['Fixture book'])
    await page.reload()
    await expect(listedBooks(page)).toHaveText(['Fixture book'])
  })
}

/** Fails the test on any browser dialog: replacing and removing ask in the page. */
function noDialogs(page: Page): () => void {
  const dialogs: string[] = []
  page.on('dialog', async (dialog) => {
    dialogs.push(`${dialog.type()}: ${dialog.message()}`)
    await dialog.dismiss()
  })
  return () => expect(dialogs, 'browser dialogs').toEqual([])
}

test('adding a book that is already added asks in the page before replacing it', async ({ page }) => {
  const noDialogsShown = noDialogs(page)
  // The same book, as a newer printing of it: same id, another name.
  const description = JSON.parse(
    new TextDecoder().decode(unzipSync(new Uint8Array(await readFile(FIXTURE_BOOK_ZIP)))['pack.json']),
  )
  const newer = await fixtureZipWith({
    'pack.json': new TextEncoder().encode(JSON.stringify({ ...description, name: 'Fixture book, second printing' })),
  })
  await page.goto('./#/packs')
  await addBook(page)
  await expect(listedBooks(page)).toHaveText(['Fixture book'])

  await addBook(page, newer)
  const question = page.getByRole('alertdialog', {
    name: '“Fixture book, second printing” is already added. Replace it?',
  })
  await expect(question).toBeVisible()
  await expect(question).toHaveAccessibleDescription('The book in this browser is then the one in this zip.')
  await expect(question.getByRole('button', { name: 'Keep the one I have' })).toBeFocused()
  await question.getByRole('button', { name: 'Keep the one I have' }).click()
  await expect(question).toHaveCount(0)
  await expect(listedBooks(page)).toHaveText(['Fixture book'])

  await addBook(page, newer)
  await page.getByRole('alertdialog').getByRole('button', { name: 'Replace the book' }).click()
  await expect(page.getByRole('status')).toHaveText('“Fixture book, second printing” is replaced.')
  await expect(listedBooks(page)).toHaveText(['Fixture book, second printing'])
  await page.reload()
  await expect(listedBooks(page)).toHaveText(['Fixture book, second printing'])
  noDialogsShown()
})

test('Remove asks in the page, then the book is gone', async ({ page }) => {
  const noDialogsShown = noDialogs(page)
  await page.goto('./#/packs')
  await addBook(page)
  const book = page.getByRole('region', { name: 'Fixture book' })

  await book.getByRole('button', { name: 'Remove', exact: true }).click()
  const question = book.getByRole('alertdialog', { name: 'Remove “Fixture book” from this browser?' })
  await expect(question).toHaveAccessibleDescription(
    'Its pages, recordings and answer key are deleted here. The zip stays where it is.',
  )
  await question.getByRole('button', { name: 'Keep it' }).click()
  await expect(question).toHaveCount(0)
  await expect(book.getByRole('button', { name: 'Remove', exact: true })).toBeFocused()

  await book.getByRole('button', { name: 'Remove', exact: true }).click()
  await question.getByRole('button', { name: 'Remove the book' }).click()
  await expect(page.getByRole('status')).toHaveText('“Fixture book” is removed.')
  await expect(listedBooks(page)).toHaveCount(0)
  await expect(page.getByText(NO_BOOK)).toBeVisible()

  await page.reload()
  await expect(page.getByText(NO_BOOK)).toBeVisible()
  await expect(listedBooks(page)).toHaveCount(0)
  noDialogsShown()
})

test('a book that can no longer be read can still be removed', async ({ page }) => {
  await page.goto('./#/packs')
  await addBook(page)
  await expect(listedBooks(page)).toHaveText(['Fixture book'])
  // Its description is deleted by hand, as a cleaning tool might.
  await page.evaluate(async () => {
    const books = await (await navigator.storage.getDirectory()).getDirectoryHandle('books')
    for await (const handle of books.values()) {
      if (handle.kind === 'directory') await (handle as FileSystemDirectoryHandle).removeEntry('pack.json')
    }
  })
  await page.reload()

  const unreadable = page.getByRole('region', { name: 'fixture-book' })
  await expect(unreadable).toContainText('The book “fixture-book” in this browser cannot be read. Add its zip again.')
  await unreadable.getByRole('button', { name: 'Remove', exact: true }).click()
  await unreadable
    .getByRole('alertdialog', { name: 'Remove “fixture-book” from this browser?' })
    .getByRole('button', { name: 'Remove the book' })
    .click()
  await expect(page.getByRole('status')).toHaveText('“fixture-book” is removed.')
  await expect(page.getByText(NO_BOOK)).toBeVisible()
  expect((await storedFiles(page)).filter((file) => file.startsWith('books/fixture-book'))).toEqual([])
})

test('the browser is asked to keep this site’s storage only when a book is stored', async ({ page }) => {
  await page.addInitScript(() => {
    const asked: string[] = []
    Object.assign(window, { askedToPersist: asked })
    navigator.storage.persist = async () => {
      asked.push('persist')
      return true
    }
  })
  const asked = () => page.evaluate(() => (window as unknown as { askedToPersist: string[] }).askedToPersist.length)
  await page.goto('./#/packs')
  expect(await asked()).toBe(0)

  // A wrong file stores nothing, so nothing is asked.
  await addBook(page, { name: 'notes.zip', mimeType: 'application/zip', buffer: Buffer.from('Not a zip at all.') })
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await asked()).toBe(0)

  await addBook(page)
  await expect(listedBooks(page)).toHaveText(['Fixture book'])
  expect(await asked()).toBe(1)

  // The same book again, kept as it is: nothing is stored, and nothing asked.
  await addBook(page)
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep the one I have' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  expect(await asked()).toBe(1)

  await addBook(page)
  await page.getByRole('alertdialog').getByRole('button', { name: 'Replace the book' }).click()
  await expect(page.getByRole('status')).toHaveText('“Fixture book” is replaced.')
  expect(await asked()).toBe(2)
})
