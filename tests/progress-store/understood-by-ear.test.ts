/**
 * The sentences understood by ear in the progress store: they are saved,
 * they travel in the progress file, and text saved before they were counted
 * still loads.
 */
import { expect, test } from 'vitest'
import type { HeardExample, Question } from '../../src/content-model/index.ts'
import {
  emptyProgress,
  hearAndChooseQuestions,
  type Progress,
  sentencesUnderstoodByEar,
  understoodByEar,
} from '../../src/learning-engine/index.ts'
import {
  createProgressStore,
  exportProgress,
  importProgress,
  type KeyValueStorage,
  parseProgress,
} from '../../src/progress-store/index.ts'

const example = (de: string, en: string): HeardExample => ({
  de,
  en,
  fa: en,
  audio: { key: de, voice: 'thorsten', text: de },
})

/** Four sentences to hear, each with three others to choose among. */
const SENTENCES: Question[] = hearAndChooseQuestions([
  example('Ich wohne in Berlin.', 'I live in Berlin.'),
  example('Wohnst du hier?', 'Do you live here?'),
  example('Er kommt aus Wien.', 'He comes from Vienna.'),
  example('Wir lernen Deutsch.', 'We are learning German.'),
])

/** Progress in which the first `count` of them were heard and answered right at the first try. */
const understood = (count: number, progress = emptyProgress()): Progress =>
  SENTENCES.slice(0, count).reduce(understoodByEar, progress)

function browserStorage(saved: Record<string, string> = {}): KeyValueStorage & { saved: Record<string, string> } {
  return {
    saved,
    getItem: (key) => saved[key] ?? null,
    setItem: (key, value) => {
      saved[key] = value
    },
  }
}

function read(text: string): Progress {
  const result = parseProgress(text)
  if (!result.ok) throw new Error(`could not be read: ${result.problem}`)
  return result.progress
}

test('the sentences understood by ear are still counted when the app starts again', () => {
  const storage = browserStorage()
  const store = createProgressStore(storage)
  store.update((progress) => understood(3, progress))

  const afterReload = createProgressStore(storage).get()

  expect(sentencesUnderstoodByEar(afterReload)).toBe(3)
  expect(afterReload).toEqual(store.get())
  // A sentence that is counted is not counted again after the reload.
  expect(sentencesUnderstoodByEar(understood(4, afterReload))).toBe(4)
})

test('they are saved compactly: one short code for each sentence', () => {
  const storage = browserStorage()

  createProgressStore(storage).update((progress) => understood(2, progress))

  expect(storage.saved['deutsch-tree:progress']).toMatch(/"heard":\["s[0-9a-z]{7}","s[0-9a-z]{7}"\]/)
})

test('the count travels in the progress file', () => {
  const progress = understood(3)

  const file = exportProgress(progress, new Date(2026, 10, 26, 9, 30), 'A backup of your progress.')
  const back = importProgress(file.text)

  if (!back.ok) throw new Error(`the file was refused: ${back.problem}`)
  expect(back.progress).toEqual(progress)
  expect(sentencesUnderstoodByEar(back.progress)).toBe(3)
})

test('text saved by every earlier version loads with no sentence understood by ear yet', () => {
  for (const text of [
    '{"version":1,"nodes":{"grammar-001":{"done":true,"attempts":3}}}',
    '{"version":2,"nodes":{},"officialExams":{"adults-1":{"reading":93}}}',
    '{"version":3,"nodes":{},"officialExams":{},"mockExams":[]}',
    '{"version":4,"nodes":{},"officialExams":{},"mockExams":[],"voice":"thorsten"}',
    // Version 5 as it was written before it counted sentences.
    '{"version":5,"nodes":{"grammar-001":{"done":true,"attempts":1}},"officialExams":{},"mockExams":[],"voice":"kerstin","review":{"grammar-001":{"questions":{"q2":[0,20793,0,20792]}}}}',
  ]) {
    const progress = read(text)
    expect(sentencesUnderstoodByEar(progress), text).toBe(0)
    expect(sentencesUnderstoodByEar(understood(1, progress)), text).toBe(1)
  }
})

test('what cannot be understood among the saved sentences is left out, and a sentence saved twice counts once', () => {
  const progress = read('{"version":5,"nodes":{},"heard":["s0000001",7,"s0000002","","s0000001",null,{"a":1}]}')

  expect(progress.heard).toEqual(['s0000001', 's0000002'])
  expect(sentencesUnderstoodByEar(read('{"version":5,"nodes":{},"heard":"many"}'))).toBe(0)
})
