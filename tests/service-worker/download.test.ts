import { expect, test } from 'vitest'
import { type Download, downloadSite, type SiteFile } from '../../src/service-worker/download.ts'
import { type DownloadProgress, percentKept } from '../../src/service-worker/messages.ts'

/**
 * What the service worker reports while it downloads the site: how many
 * files of its list are kept, for the line "Saving for offline use: 42%".
 * The cache and the server are stand-ins; the download is the worker's own.
 */

const SITE = 'https://example.test/deutsch-tree/'

/** A file of the list, as the worker makes it from the build's list: `page.js` at revision `r1`. */
function file(name: string, revision = 'r1'): SiteFile {
  return { address: `${SITE}${name}`, key: `${SITE}${name}?revision=${revision}`, fixed: false }
}

const files = (count: number) => Array.from({ length: count }, (_, index) => file(`file-${index}.json`))

/** A download with a stand-in for the cache, which holds `kept` already, and for the server. */
function download(kept: SiteFile[] = [], answer: (address: string) => Response = () => new Response('text')) {
  const cache = new Set(kept.map(({ key }) => key))
  const asked: string[] = []
  const told: DownloadProgress[] = []
  const parts: Download = {
    cache: {
      keys: async () => [...cache].map((url) => ({ url })),
      put: async (key) => {
        cache.add(key)
      },
    },
    fetch: async (address) => {
      asked.push(address)
      return answer(address)
    },
    tell: (progress) => told.push(progress),
  }
  return { parts, cache, asked, told }
}

test('with nothing kept it reports none of the files, then each file as it is kept, and at last that it is complete', async () => {
  const { parts, told } = download()

  await downloadSite(files(4), parts)

  expect(told).toEqual([
    { state: 'saving', kept: 0, total: 4 },
    { state: 'saving', kept: 1, total: 4 },
    { state: 'saving', kept: 2, total: 4 },
    { state: 'saving', kept: 3, total: 4 },
    { state: 'complete', kept: 4, total: 4 },
  ])
})

test('a file already kept counts as kept and is not downloaded again; a file kept at another revision does not count', async () => {
  const [first, second, third, fourth] = files(4) as [SiteFile, SiteFile, SiteFile, SiteFile]
  const olderThird = { ...third, key: `${third.address}?revision=r0` }
  const { parts, told, asked, cache } = download([first, olderThird])

  await downloadSite([first, second, third, fourth], parts)

  expect(told).toEqual([
    { state: 'saving', kept: 1, total: 4 },
    { state: 'saving', kept: 2, total: 4 },
    { state: 'saving', kept: 3, total: 4 },
    { state: 'complete', kept: 4, total: 4 },
  ])
  expect(asked.toSorted()).toEqual([second.address, third.address, fourth.address])
  expect([...cache]).toEqual(expect.arrayContaining([first.key, second.key, third.key, fourth.key]))
})

test('with every file kept it downloads nothing and says only that it is complete', async () => {
  const { parts, told, asked } = download(files(4))

  await downloadSite(files(4), parts)

  expect(told).toEqual([{ state: 'complete', kept: 4, total: 4 }])
  expect(asked).toEqual([])
})

test('when a file cannot be fetched the download fails, says that it stopped with what is kept, and reports nothing after that', async () => {
  const list = files(20)
  const lost = list[2] as SiteFile
  const { parts, told } = download([list[0] as SiteFile], (address) => {
    if (address === lost.address) throw new TypeError('Failed to fetch')
    return new Response('text')
  })

  await expect(downloadSite(list, parts)).rejects.toThrow('Failed to fetch')
  // The downloads that were running beside the lost one may still end.
  await new Promise((resolve) => setTimeout(resolve, 10))

  const last = told.at(-1)
  expect(last?.state).toBe('stopped')
  expect(last?.kept).toBeGreaterThanOrEqual(1)
  expect(last?.kept).toBeLessThan(20)
  expect(told.filter(({ state }) => state !== 'saving')).toEqual([last])
})

test('a file that the server does not have stops the download too', async () => {
  const list = files(3)
  const { parts, told } = download([], (address) =>
    address === list[1]?.address ? new Response('Not found', { status: 404 }) : new Response('text'),
  )

  await expect(downloadSite(list, parts)).rejects.toThrow('answered 404')

  expect(told.at(-1)?.state).toBe('stopped')
})

test('a long list is reported once for each whole percent, not once for each file', async () => {
  const { parts, told } = download()

  await downloadSite(files(1000), parts)

  // 0% to 99% while it saves, and the end.
  expect(told).toHaveLength(101)
  expect(told.slice(0, 3)).toEqual([
    { state: 'saving', kept: 0, total: 1000 },
    { state: 'saving', kept: 10, total: 1000 },
    { state: 'saving', kept: 20, total: 1000 },
  ])
  expect(told.at(-2)).toEqual({ state: 'saving', kept: 990, total: 1000 })
  expect(told.at(-1)).toEqual({ state: 'complete', kept: 1000, total: 1000 })
})

test('the percentage is the share of the files that are kept, as a whole number that reaches 100 only with the last file', () => {
  expect(percentKept({ kept: 0, total: 20374 })).toBe(0)
  expect(percentKept({ kept: 8557, total: 20374 })).toBe(41)
  expect(percentKept({ kept: 8558, total: 20374 })).toBe(42)
  expect(percentKept({ kept: 20373, total: 20374 })).toBe(99)
  expect(percentKept({ kept: 20374, total: 20374 })).toBe(100)
  // A list with no file has nothing left to keep.
  expect(percentKept({ kept: 0, total: 0 })).toBe(100)
})
