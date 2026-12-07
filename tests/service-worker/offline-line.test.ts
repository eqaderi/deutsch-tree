import { expect, test } from 'vitest'
import { bottomLine, offlineLine } from '../../src/app/offlineLine.ts'
import type { OfflineProgress } from '../../src/service-worker/messages.ts'

/**
 * The page's side of the download: what the line at the bottom of every page
 * says, from the messages of the service worker. The storage of the device is
 * a stand-in.
 */

/** The storage of one device, which outlives the page. */
function device(): Pick<Storage, 'getItem' | 'setItem'> {
  const saved: Record<string, string> = {}
  return {
    getItem: (key) => saved[key] ?? null,
    setItem: (key, value) => {
      saved[key] = value
    },
  }
}

/** A message of the worker during the first download on a device, with `kept` of 200 files kept. */
const first = (state: OfflineProgress['state'], kept: number): OfflineProgress => ({
  type: 'offline-progress',
  first: true,
  state,
  kept,
  total: 200,
})

/** The same during the download of a later version. */
const later = (state: OfflineProgress['state'], kept: number): OfflineProgress => ({
  ...first(state, kept),
  first: false,
})

test('before the worker has said anything there is no line', () => {
  expect(offlineLine(device()).get()).toBeNull()
})

test('the percentage shown follows the messages of the worker', () => {
  const line = offlineLine(device())
  const shown: unknown[] = []
  line.subscribe(() => shown.push(line.get()))

  line.hear(first('saving', 0))
  line.hear(first('saving', 84))
  line.hear(first('saving', 199))

  expect(shown).toEqual([
    { says: 'saving', percent: 0 },
    { says: 'saving', percent: 42 },
    { says: 'saving', percent: 99 },
  ])
})

test('a page opened in the middle of a download shows the state as the worker answers it', () => {
  const line = offlineLine(device())

  // The worker's answer to the page's question, not the next file.
  line.hear(first('saving', 84))

  expect(line.get()).toEqual({ says: 'saving', percent: 42 })
})

test('when the first download ends, the line says that the app is ready for offline use', () => {
  const line = offlineLine(device())
  line.hear(first('saving', 199))

  line.hear(first('complete', 200))

  expect(line.get()).toEqual({ says: 'ready' })
})

test('ready for offline use is said once on a device: not at the next open of the app, and not after a later version', () => {
  const storage = device()
  const firstOpen = offlineLine(storage)
  firstOpen.hear(first('saving', 0))
  firstOpen.hear(first('complete', 200))
  expect(firstOpen.get()).toEqual({ says: 'ready' })

  // The app is opened again: nothing is being downloaded, and nothing is said.
  const nextOpen = offlineLine(storage)
  expect(nextOpen.get()).toBeNull()

  // A later version is downloaded and ends.
  nextOpen.hear(later('saving', 190))
  expect(nextOpen.get()).toEqual({ says: 'saving', percent: 95 })
  nextOpen.hear(later('complete', 200))
  expect(nextOpen.get()).toBeNull()

  // Even when the browser dropped what was kept, and the whole site is downloaded once more.
  const muchLater = offlineLine(storage)
  muchLater.hear(first('saving', 0))
  muchLater.hear(first('complete', 200))
  expect(muchLater.get()).toBeNull()
})

test('two pages that are open when the first download ends both say it, and a page opened after that does not', () => {
  const storage = device()
  const onePage = offlineLine(storage)
  const otherPage = offlineLine(storage)
  onePage.hear(first('saving', 199))
  otherPage.hear(first('saving', 199))

  onePage.hear(first('complete', 200))
  otherPage.hear(first('complete', 200))

  expect(onePage.get()).toEqual({ says: 'ready' })
  expect(otherPage.get()).toEqual({ says: 'ready' })
  const laterPage = offlineLine(storage)
  laterPage.hear(first('complete', 200))
  expect(laterPage.get()).toBeNull()
})

test('the end of the download of a later version says nothing on a device that was never told, and leaves it to be told', () => {
  // A device that kept the app before the line existed.
  const storage = device()
  const line = offlineLine(storage)
  line.hear(later('saving', 190))

  line.hear(later('complete', 200))
  expect(line.get()).toBeNull()

  // It was not said, so it is not remembered as said.
  line.hear(first('complete', 200))
  expect(line.get()).toEqual({ says: 'ready' })
})

test('a download that stops takes the line away, and the line comes back when the download goes on', () => {
  const storage = device()
  const line = offlineLine(storage)
  line.hear(first('saving', 84))

  line.hear(first('stopped', 90))
  expect(line.get()).toBeNull()

  // The next try starts where the last one stood.
  line.hear(first('saving', 90))
  expect(line.get()).toEqual({ says: 'saving', percent: 45 })
  line.hear(first('complete', 200))
  expect(line.get()).toEqual({ says: 'ready' })
})

test('a worker that is dropped in the middle of its download, without a word, takes the line away too', () => {
  const line = offlineLine(device())
  line.hear(first('saving', 84))

  line.downloadLost()

  expect(line.get()).toBeNull()
})

test('the end heard twice, by a page that asked and was told with the others, is still said', () => {
  const line = offlineLine(device())

  line.hear(first('complete', 200))
  line.hear(first('complete', 200))

  expect(line.get()).toEqual({ says: 'ready' })
})

test('ready for offline use is gone when the learner opens the next page; a download that is running stays', () => {
  const line = offlineLine(device())
  line.hear(first('saving', 84))
  line.pageOpened()
  expect(line.get()).toEqual({ says: 'saving', percent: 42 })

  line.hear(first('complete', 200))
  line.pageOpened()

  expect(line.get()).toBeNull()
})

test('a device whose storage is switched off is still told, and nothing breaks', () => {
  const line = offlineLine({
    getItem: () => {
      throw new Error('storage is off')
    },
    setItem: () => {
      throw new Error('storage is off')
    },
  })

  line.hear(first('complete', 200))

  expect(line.get()).toEqual({ says: 'ready' })
})

test('a new version that waits for Reload has the line to itself: the two lines are never shown together', () => {
  expect(bottomLine(false, null)).toBeNull()
  expect(bottomLine(false, { says: 'saving', percent: 42 })).toEqual({ says: 'saving', percent: 42 })
  expect(bottomLine(false, { says: 'ready' })).toEqual({ says: 'ready' })
  expect(bottomLine(true, null)).toEqual({ says: 'new-version' })
  // A still newer version is being downloaded while one waits.
  expect(bottomLine(true, { says: 'saving', percent: 42 })).toEqual({ says: 'new-version' })
  expect(bottomLine(true, { says: 'ready' })).toEqual({ says: 'new-version' })
})

test('when the download of a new version ends, the progress line is gone and the update line takes over', () => {
  const line = offlineLine(device())
  line.hear(later('saving', 199))
  expect(bottomLine(false, line.get())).toEqual({ says: 'saving', percent: 99 })

  line.hear(later('complete', 200))
  // The new version's worker now waits, and newVersion.ts says so.
  expect(bottomLine(true, line.get())).toEqual({ says: 'new-version' })
})
