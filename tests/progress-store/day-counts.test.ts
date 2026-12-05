/**
 * The day counts in the progress store: they are saved and read, they travel
 * in the progress file, text saved before they existed still loads, and when
 * the browser's storage is too full for everything, the oldest of them go
 * first and nothing else does.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyRound,
  emptyProgress,
  isDone,
  lastDays,
  type Progress,
  type Round,
  rightAnswer,
  roundEnded,
  roundQuestion,
  sentencesUnderstoodByEar,
  thingsInReview,
  vocabularyPool,
} from '../../src/learning-engine/index.ts'
import {
  createProgressStore,
  exportProgress,
  importProgress,
  type KeyValueStorage,
  parseProgress,
} from '../../src/progress-store/index.ts'
import { questions } from '../learning-engine/questions.ts'
import { HOME } from '../learning-engine/words.ts'

const KEY = 'deutsch-tree:progress'

const POOLS: Record<string, Question[]> = {
  'grammar-001': questions(20),
  'grammar-002': questions(20),
  'vocabulary-home': vocabularyPool(HOME),
}

/** Progress after a round of `size` questions of a node ended on `day`, every answer right. */
function roundEndedOn(day: number, nodeId: string, size: number, progress: Progress): Progress {
  const asked = (POOLS[nodeId] ?? []).slice(0, size)
  let round: Round = { of: 'node', questions: asked, queue: asked.map((_, place) => place), answered: [] }
  while (!roundEnded(round)) round = answerRound(round, rightAnswer(roundQuestion(round)?.question as Question))
  return applyRound(progress, nodeId, round, day, POOLS[nodeId])
}

function browserStorage(saved: Record<string, string> = {}): KeyValueStorage & { saved: Record<string, string> } {
  return {
    saved,
    getItem: (key) => saved[key] ?? null,
    setItem: (key, value) => {
      saved[key] = value
    },
  }
}

/** Browser storage with room for `room` characters under one key, as a browser that is nearly full. */
function nearlyFullStorage(room: number): KeyValueStorage & { saved: Record<string, string>; room: number } {
  const storage = {
    saved: {} as Record<string, string>,
    room,
    getItem: (key: string) => storage.saved[key] ?? null,
    setItem: (key: string, value: string) => {
      if (value.length > storage.room) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      storage.saved[key] = value
    },
  }
  return storage
}

function read(text: string): Progress {
  const result = parseProgress(text)
  if (!result.ok) throw new Error(`could not be read: ${result.problem}`)
  return result.progress
}

test('what the learner did on each day is still there when the app starts again', () => {
  const storage = browserStorage()
  const store = createProgressStore(storage)
  store.update((progress) => roundEndedOn(20792, 'grammar-001', 10, progress))
  store.update((progress) => roundEndedOn(20793, 'grammar-002', 8, progress))
  store.update((progress) => roundEndedOn(20793, 'grammar-001', 10, progress))

  const afterReload = createProgressStore(storage).get()

  expect(afterReload).toEqual(store.get())
  expect(lastDays(afterReload, 20793)).toEqual([
    { day: 20793, questions: 18, nodes: 1 },
    { day: 20792, questions: 10, nodes: 1 },
  ])
  // A day that is counted goes on being counted after the reload.
  expect(lastDays(roundEndedOn(20793, 'grammar-001', 10, afterReload), 20793)[0]?.questions).toBe(28)
})

test('they are saved compactly: three numbers for each day', () => {
  const storage = browserStorage()
  const store = createProgressStore(storage)

  store.update((progress) => roundEndedOn(20792, 'grammar-001', 10, progress))
  store.update((progress) => roundEndedOn(20793, 'grammar-001', 8, progress))

  expect(storage.saved[KEY]).toContain('"days":[[20792,10,1],[20793,8]]')
})

test('the day counts travel in the progress file', () => {
  let progress = roundEndedOn(20792, 'grammar-001', 10, emptyProgress())
  progress = roundEndedOn(20795, 'vocabulary-home', 6, progress)

  const file = exportProgress(progress, new Date(2026, 11, 5, 9, 30), 'A backup of your progress.')
  const back = importProgress(file.text)

  if (!back.ok) throw new Error(`the file was refused: ${back.problem}`)
  expect(back.progress).toEqual(progress)
  expect(lastDays(back.progress, 20795).map((work) => work.day)).toEqual([20795, 20792])
})

test('text saved by every earlier version loads with no day counted yet, and counts from then on', () => {
  for (const text of [
    '{"version":1,"nodes":{"grammar-001":{"done":true,"attempts":3}}}',
    '{"version":2,"nodes":{},"officialExams":{"adults-1":{"reading":93}}}',
    '{"version":3,"nodes":{},"officialExams":{},"mockExams":[]}',
    '{"version":4,"nodes":{},"officialExams":{},"mockExams":[],"voice":"thorsten"}',
    // Version 5 as it was written before it counted days.
    '{"version":5,"nodes":{"grammar-001":{"done":true,"attempts":1}},"officialExams":{},"mockExams":[],"voice":"kerstin","review":{"grammar-001":{"questions":{"q2":[0,20793,0,20792]}}},"heard":["s0000001"]}',
  ]) {
    const progress = read(text)
    expect(lastDays(progress, 20800), text).toEqual([])
    expect(lastDays(roundEndedOn(20800, 'grammar-002', 10, progress), 20800), text).toEqual([
      { day: 20800, questions: 10, nodes: 1 },
    ])
  }
})

test('what cannot be understood among the saved days is left out, and the days are read oldest first, each once', () => {
  const progress = read(
    '{"version":5,"nodes":{},"days":[[20795,4],[20792,10,1],"yesterday",[20793],[20794,-2,1],[20792,3,0],[20796,0,2],null,[20797,1.5]]}',
  )

  expect(progress.days).toEqual([
    { day: 20792, questions: 10, nodes: 1 },
    { day: 20795, questions: 4, nodes: 0 },
    { day: 20796, questions: 0, nodes: 2 },
  ])
  expect(read('{"version":5,"nodes":{},"days":{"20792":[10,1]}}').days).toEqual([])
})

/** Progress with a done grammar node, a done vocabulary node with its words in review, and work on each of 40 days. */
function fortyDays(): Progress {
  let progress = roundEndedOn(20700, 'vocabulary-home', 6, emptyProgress())
  for (let day = 20701; day < 20740; day += 1) progress = roundEndedOn(day, 'grammar-001', 10, progress)
  return { ...progress, heard: ['s0000001', 's0000002'] }
}

test('when the progress does not fit in the browser’s storage, the oldest day counts go first and nothing else is dropped', () => {
  const whole = fortyDays()
  const everything = browserStorage()
  createProgressStore(everything).update(() => whole)
  const size = (everything.saved[KEY] ?? '').length
  // Room for all of it but about ten of the forty days.
  const storage = nearlyFullStorage(size - 10 * '[20700,10],'.length)
  const store = createProgressStore(storage)

  store.update(() => whole)

  // It was saved, so there is nothing to warn of.
  expect(store.saveFailed()).toBe(false)
  const afterReload = createProgressStore(storage).get()
  // The newest days are there, in one piece, and only as many of the oldest went as had to.
  const keptDays = afterReload.days.length
  expect(keptDays).toBeGreaterThanOrEqual(29)
  expect(keptDays).toBeLessThan(40)
  expect(afterReload.days).toEqual(whole.days.slice(-keptDays))
  // Everything else is whole: done topics, review, the sentences understood by ear.
  expect({ ...afterReload, days: [] }).toEqual({ ...whole, days: [] })
  expect(isDone(afterReload, 'vocabulary-home')).toBe(true)
  expect(thingsInReview(afterReload)).toEqual(thingsInReview(whole))
  expect(sentencesUnderstoodByEar(afterReload)).toBe(2)
  // The page still holds every day until it is closed, so a progress file exported now has them all.
  expect(store.get()).toEqual(whole)
})

test('when it does not fit even without any day count, nothing is written and the store says so', () => {
  const whole = fortyDays()
  const withoutDays = browserStorage()
  createProgressStore(withoutDays).update(() => ({ ...whole, days: [] }))
  const storage = nearlyFullStorage((withoutDays.saved[KEY] ?? '').length - 1)
  const store = createProgressStore(storage)

  store.update(() => whole)

  expect(store.saveFailed()).toBe(true)
  expect(storage.saved[KEY]).toBeUndefined()
  expect(store.get()).toEqual(whole)

  // With one more character of room it fits without its days: done and review are saved, and nothing warns.
  storage.room += 1
  store.update((progress) => progress)

  expect(store.saveFailed()).toBe(false)
  expect(createProgressStore(storage).get()).toEqual({ ...whole, days: [] })
})
