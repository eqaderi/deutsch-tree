import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerNodeRound,
  answerRound,
  applyAnswer,
  applyAttempt,
  applyEnteredScore,
  applyRound,
  applyRoundAnswer,
  applySessionAnswer,
  emptyProgress,
  enteredScores,
  enterOlderNodes,
  isDone,
  needsAnotherLook,
  officialExamScores,
  olderNodesEntering,
  type Progress,
  type Round,
  recordOfficialExamScores,
  rightAnswer,
  startSession,
  thingsInReview,
  vocabularyPool,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import {
  createProgressStore,
  exportProgress,
  importProgress,
  type KeyValueStorage,
} from '../../src/progress-store/index.ts'
import { questions } from '../learning-engine/questions.ts'
import { seededRandom } from '../learning-engine/random.ts'
import { HOME, LAMPE, STUHL, TISCH, word } from '../learning-engine/words.ts'

/** Browser storage as the store sees it: text kept under a key. */
function browserStorage(saved: Record<string, string> = {}): KeyValueStorage & { saved: Record<string, string> } {
  return {
    saved,
    getItem: (key) => saved[key] ?? null,
    setItem: (key, value) => {
      saved[key] = value
    },
  }
}

const passGrammar1 = (progress = emptyProgress()) => applyAttempt(progress, 'grammar-001', { passed: true })

test('a browser that was never used has empty progress', () => {
  const store = createProgressStore(browserStorage())

  expect(store.get()).toEqual(emptyProgress())
})

test('progress is still there when the app starts again on the same browser', () => {
  const storage = browserStorage()
  createProgressStore(storage).update(passGrammar1)

  const afterReload = createProgressStore(storage)

  expect(isDone(afterReload.get(), 'grammar-001')).toBe(true)
  expect(isDone(afterReload.get(), 'grammar-002')).toBe(false)
})

test('saved progress carries a version number', () => {
  const storage = browserStorage()

  createProgressStore(storage).update(passGrammar1)

  const [text] = Object.values(storage.saved)
  expect(JSON.parse(text ?? '')).toMatchObject({ version: expect.any(Number) })
})

test('saved misses are still there when the app starts again, with their days', () => {
  const [q1, q2] = questions(2) as [Question, Question]
  const [tisch] = vocabularyPool([TISCH, LAMPE]) as [Question]
  const storage = browserStorage()
  const store = createProgressStore(storage)
  store.update((progress) => applyAnswer(progress, 'grammar-001', q1, 'miss', 20792))
  store.update((progress) => applyAnswer(progress, 'grammar-001', q2, 'miss', 20792))
  store.update((progress) => applyAnswer(progress, 'grammar-001', q2, 'right', 20795))
  store.update((progress) => applyAnswer(progress, 'vocabulary-home', tisch, 'miss', 20792))

  const afterReload = createProgressStore(storage).get()

  expect(afterReload).toEqual(store.get())
  expect(weakPoints(afterReload).map((point) => [point.nodeId, point.key, point.review.due])).toEqual([
    ['grammar-001', 'q1', 20793],
    ['grammar-001', 'q2', 20802],
    ['vocabulary-home', 'Tisch', 20793],
  ])
})

test('what is in review is saved compactly: a few numbers for each thing', () => {
  const [q1] = questions(1) as [Question]
  const storage = browserStorage()

  createProgressStore(storage).update((progress) => applyAnswer(progress, 'grammar-001', q1, 'miss', 20792))

  expect(storage.saved['deutsch-tree:progress']).toBe(
    '{"version":6,"nodes":{},"officialExams":{},"mockExams":[],"voice":"mia","review":{"grammar-001":{"questions":{"q1":[0,20793,0,20792]}}},"heard":[],"days":[]}',
  )
})

test('a miss of a round that has not ended is still known as such when the app starts again', () => {
  const pool = vocabularyPool([TISCH, LAMPE, STUHL])
  const storage = browserStorage()
  const store = createProgressStore(storage)
  store.update((progress) => vocabularyDone('vocabulary-home', [TISCH, LAMPE, STUHL], 20792, progress))
  // A new round a week later: the first two words are missed, and the round is left.
  const asked = pool.filter((question) => question.type === 'meaning-of-word')
  let round: Round = { of: 'node', questions: asked, queue: asked.map((_, place) => place), answered: [] }
  for (const _miss of [1, 2]) {
    round = answerNodeRound(round, undefined)
    store.update((progress) => applyRoundAnswer(progress, 'vocabulary-home', round, 20799, pool))
  }

  const afterReload = createProgressStore(storage).get()

  expect(afterReload).toEqual(store.get())
  expect(afterReload.review['vocabulary-home']?.words?.Tisch).toEqual({
    step: 0,
    due: 20800,
    last: 'miss',
    lastOn: 20799,
    inRound: true,
  })
  // Two of three words missed, in a round: that is no review, so the topic needs no other look.
  expect(needsAnotherLook(afterReload, 'vocabulary-home')).toBe(false)
  // A fifth number says that the miss is of a round.
  expect(storage.saved['deutsch-tree:progress']).toContain(
    '"words":{"Tisch":[0,20800,0,20799,1],"Lampe":[0,20800,0,20799,1],"Stuhl":[1,20799]}',
  )
})

/**
 * The progress after the round of a vocabulary node of these words ended on
 * `day`: it asked the first word, which was missed once, and every word of
 * the node is in review.
 */
function vocabularyDone(nodeId: string, words: Parameters<typeof vocabularyPool>[0], day: number, progress: Progress) {
  const pool = vocabularyPool(words)
  const [first] = pool as [Question]
  const start: Round = { of: 'node', questions: [first], queue: [0], answered: [] }
  const round = answerRound(answerRound(start, undefined), rightAnswer(first))
  return applyRound(progress, nodeId, round, day, pool)
}

test('the words of a done vocabulary node are still in review when the app starts again: step, due day and last answer', () => {
  const pool = vocabularyPool([TISCH, LAMPE, STUHL])
  const storage = browserStorage()
  const store = createProgressStore(storage)
  store.update((progress) => vocabularyDone('vocabulary-home', [TISCH, LAMPE, STUHL], 20792, progress))
  // The next day a session asks "Tisch", which the round missed, and the answer is right.
  const tisch = thingsInReview(store.get()).filter((thing) => thing.key === 'Tisch')
  const session = startSession(tisch, { 'vocabulary-home': { pool, recogniseOnly: false } }, seededRandom(1))
  const answered = { ...session, round: answerRound(session.round, 'der Tisch') }
  store.update((progress) => applySessionAnswer(progress, answered, 20793))

  const afterReload = createProgressStore(storage).get()

  expect(afterReload).toEqual(store.get())
  expect(thingsInReview(afterReload).map(({ key, review }) => ({ key, ...review }))).toEqual([
    { key: 'Tisch', step: 1, due: 20800, last: 'right', lastOn: 20793 },
    { key: 'Lampe', step: 1, due: 20799 },
    { key: 'Stuhl', step: 1, due: 20799 },
  ])
  // Compactly: a few numbers for each word, and the day of the node's last round.
  expect(storage.saved['deutsch-tree:progress']).toContain(
    '"review":{"vocabulary-home":{"words":{"Tisch":[1,20800,1,20793],"Lampe":[1,20799],"Stuhl":[1,20799]},"round":20792}}',
  )
})

/**
 * The progress after the round of a grammar node of ten questions (q1 to
 * q10) ended on `day`: it asked q1, q2 and q3, all right, and the node has
 * its check.
 */
function grammarDone(nodeId: string, day: number, progress: Progress) {
  const pool = questions(10)
  const start: Round = { of: 'node', questions: pool.slice(0, 3), queue: [0, 1, 2], answered: [] }
  const round = ['right', 'right', 'right'].reduce(answerRound, start)
  return applyRound(progress, nodeId, round, day, pool)
}

/** The session that asks the check of a grammar node of `grammarDone`, with these answers given. */
function checkAnswered(progress: Progress, nodeId: string, answers: string[]) {
  const check = thingsInReview(progress).filter((thing) => thing.nodeId === nodeId && thing.kind === 'node-check')
  const session = startSession(check, { [nodeId]: { pool: questions(10), recogniseOnly: false } }, seededRandom(1))
  return answers.map((_, given) => ({
    ...session,
    round: answers.slice(0, given + 1).reduce(answerRound, session.round),
  }))
}

test('the check of a done grammar node is still there when the app starts again: where it stands, what was asked, and the checks missed', () => {
  const storage = browserStorage()
  const store = createProgressStore(storage)
  store.update((progress) => grammarDone('grammar-001', 20792, progress))
  expect(storage.saved['deutsch-tree:progress']).toContain(
    '"review":{"grammar-001":{"check":{"at":[1,20799],"asked":"q1 q2 q3"}}}',
  )

  // A week later, on its day, the check is asked: the first answer is a miss, the other two are right.
  for (const session of checkAnswered(store.get(), 'grammar-001', ['wrong', 'right', 'right'])) {
    store.update((progress) => applySessionAnswer(progress, session, 20799))
  }
  const afterReload = createProgressStore(storage).get()

  expect(afterReload).toEqual(store.get())
  const [missed, check] = thingsInReview(afterReload)
  expect(missed).toMatchObject({ kind: 'missed-question', review: { step: 0, due: 20800, last: 'miss' } })
  expect(check).toMatchObject({
    kind: 'node-check',
    review: { step: 0, due: 20800, last: 'miss', lastOn: 20799 },
    draws: { missed: [missed?.key] },
  })
  expect(check?.draws?.asked).toHaveLength(6)
  expect(needsAnotherLook(afterReload, 'grammar-001')).toBe(false)

  // The next day the check is missed again: the node needs another look, also after the app starts again.
  for (const session of checkAnswered(store.get(), 'grammar-001', ['wrong', 'right', 'right'])) {
    store.update((progress) => applySessionAnswer(progress, session, 20800))
  }
  expect(needsAnotherLook(store.get(), 'grammar-001')).toBe(true)
  expect(needsAnotherLook(createProgressStore(storage).get(), 'grammar-001')).toBe(true)
  expect(createProgressStore(storage).get()).toEqual(store.get())
  expect(storage.saved['deutsch-tree:progress']).toMatch(
    /"check":\{"at":\[0,20801,0,20800\],"missed":2,"asked":"[q0-9 ]+"\}/,
  )
})

test('how many older nodes entered review today is still known when the app starts again: no sixth node enters that day', () => {
  const ids = Array.from({ length: 8 }, (_, index) => `grammar-00${index + 1}`)
  const nodes = ids.map((id) => ({ id, kind: 'grammar' as const, status: 'published' as const }))
  const pools = Object.fromEntries(ids.map((id) => [id, questions(10)]))
  // As version 4 of the app saved it: eight done nodes, and nothing in review.
  const storage = browserStorage({
    'deutsch-tree:progress': JSON.stringify({
      version: 4,
      nodes: Object.fromEntries(ids.map((id) => [id, { done: true, attempts: 1 }])),
    }),
  })
  const store = createProgressStore(storage)
  expect(olderNodesEntering(nodes, store.get(), 20800)).toHaveLength(5)

  store.update((progress) => enterOlderNodes(progress, nodes, pools, 20800))
  const afterReload = createProgressStore(storage).get()

  expect(afterReload).toEqual(store.get())
  expect(thingsInReview(afterReload)).toHaveLength(5)
  expect(olderNodesEntering(nodes, afterReload, 20800)).toEqual([])
  expect(olderNodesEntering(nodes, afterReload, 20801)).toHaveLength(3)
  expect(storage.saved['deutsch-tree:progress']).toContain('"olderNodes":{"day":20800,"entered":5}')
})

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

/** A vocabulary node of two hundred invented words. */
const MANY_WORDS = Array.from({ length: 200 }, (_, index) => word({ word: `Wort${index + 1}`, class: 'adverb' }))

test('when the progress does not fit in the browser’s storage, the store says so and drops nothing', () => {
  const storage = nearlyFullStorage(1000)
  const store = createProgressStore(storage)
  let heard = 0
  store.subscribe(() => {
    heard += 1
  })

  store.update((progress) => vocabularyDone('vocabulary-home', HOME, 20792, progress))
  expect(store.saveFailed()).toBe(false)
  const fitted = store.get()

  store.update((progress) => vocabularyDone('vocabulary-many', MANY_WORDS, 20793, progress))

  // The learner is told, and what the app holds is whole: "done" and every word in review.
  expect(store.saveFailed()).toBe(true)
  expect(heard).toBe(2)
  expect(isDone(store.get(), 'vocabulary-many')).toBe(true)
  expect(thingsInReview(store.get())).toHaveLength(HOME.length + MANY_WORDS.length)
  // So a progress file exported now holds all of it.
  const file = importProgress(exportProgress(store.get(), new Date(2026, 11, 5), 'A backup.').text)
  expect(file).toMatchObject({ ok: true, progress: store.get() })
  // And storage still holds the last progress that fitted, whole: nothing was written by halves.
  expect(createProgressStore(storage).get()).toEqual(fitted)
})

test('once there is room again, the next change is saved whole and the store has nothing to warn of', () => {
  const storage = nearlyFullStorage(1000)
  const store = createProgressStore(storage)
  store.update((progress) => vocabularyDone('vocabulary-many', MANY_WORDS, 20793, progress))
  expect(store.saveFailed()).toBe(true)

  storage.room = 100_000
  store.update(passGrammar1)

  expect(store.saveFailed()).toBe(false)
  expect(createProgressStore(storage).get()).toEqual(store.get())
  expect(thingsInReview(createProgressStore(storage).get())).toHaveLength(MANY_WORDS.length)
})

test('progress saved by version 1 of the app loads', () => {
  // Written out by hand: this is what version 1 put into browser storage.
  const storage = browserStorage({
    'deutsch-tree:progress':
      '{"version":1,"nodes":{"grammar-001":{"done":true,"attempts":3},"grammar-002":{"done":false,"attempts":1}}}',
  })

  const progress = createProgressStore(storage).get()

  expect(isDone(progress, 'grammar-001')).toBe(true)
  expect(isDone(progress, 'grammar-002')).toBe(false)
})

test('the scores a learner entered are still there when the app starts again', () => {
  const storage = browserStorage()
  const store = createProgressStore(storage)
  store.update((progress) => applyEnteredScore(progress, 'exam-schreiben-1', 72))
  store.update((progress) => applyEnteredScore(progress, 'exam-schreiben-1', 93))

  const afterReload = createProgressStore(storage).get()

  expect(enteredScores(afterReload, 'exam-schreiben-1')).toEqual([72, 93])
  expect(isDone(afterReload, 'exam-schreiben-1')).toBe(true)
})

test('progress saved before scores could be entered loads with no score yet', () => {
  const storage = browserStorage({
    'deutsch-tree:progress': '{"version":1,"nodes":{"exam-schreiben-1":{"done":false,"attempts":0}}}',
  })

  const progress = createProgressStore(storage).get()

  expect(enteredScores(progress, 'exam-schreiben-1')).toEqual([])
  expect(progress.nodes['exam-schreiben-1']).toEqual({ done: false, attempts: 0 })
})

test('a saved score that is not a whole number from 0 to 100 is left out, the others stay', () => {
  const storage = browserStorage({
    'deutsch-tree:progress':
      '{"version":1,"nodes":{"exam-sprechen-1":{"done":true,"attempts":5,"scores":[88,"95",140,-1,87.5,null,91]},"exam-schreiben-1":{"done":false,"attempts":1,"scores":"none"}}}',
  })

  const progress = createProgressStore(storage).get()

  expect(enteredScores(progress, 'exam-sprechen-1')).toEqual([88, 91])
  expect(enteredScores(progress, 'exam-schreiben-1')).toEqual([])
})

test.each([
  ['text that is not progress', 'hello'],
  ['another shape', '["grammar-001"]'],
])('saved data that cannot be read (%s) starts the learner empty instead of breaking the app', (_case, text) => {
  const store = createProgressStore(browserStorage({ 'deutsch-tree:progress': text }))

  expect(store.get()).toEqual(emptyProgress())
  store.update(passGrammar1)
  expect(isDone(store.get(), 'grammar-001')).toBe(true)
})

test('progress works for the visit when the browser refuses to store anything', () => {
  const refusing: KeyValueStorage = {
    getItem: () => {
      throw new Error('storage is switched off')
    },
    setItem: () => {
      throw new Error('storage is switched off')
    },
  }

  for (const storage of [refusing, null]) {
    const store = createProgressStore(storage)
    // Nothing was done yet, so nothing is unsaved.
    expect(store.saveFailed()).toBe(false)
    store.update(passGrammar1)

    expect(isDone(store.get(), 'grammar-001')).toBe(true)
    // It lasts only until the page is closed, and the store says so.
    expect(store.saveFailed()).toBe(true)
  }
})

test('whoever subscribed hears of every change until they stop listening', () => {
  const store = createProgressStore(browserStorage())
  let heard = 0
  const stop = store.subscribe(() => {
    heard += 1
  })

  store.update(passGrammar1)
  store.update(passGrammar1)
  stop()
  store.update(passGrammar1)

  expect(heard).toBe(2)
})

test('progress saved by a newer version of the app is left alone, not overwritten', () => {
  const fromTheFuture = '{"version":99,"nodes":{"grammar-001":{"done":true}},"somethingNew":[1,2,3]}'
  const storage = browserStorage({ 'deutsch-tree:progress': fromTheFuture })

  const store = createProgressStore(storage)

  // The app says why, and still works for the visit.
  expect(store.problem).toBe('newer-version')
  // That problem has its own notice: the store does not also report a failed save.
  expect(store.saveFailed()).toBe(false)
  store.update(passGrammar1)
  expect(isDone(store.get(), 'grammar-001')).toBe(true)
  expect(storage.saved).toEqual({ 'deutsch-tree:progress': fromTheFuture })
})

test('progress that loads has no problem to report', () => {
  expect(createProgressStore(browserStorage()).problem).toBeNull()
})

test('saved text that cannot be read is set aside before new progress takes its place', () => {
  const damaged = '{"version":1,"nodes":{"grammar-001":{"done":tr'
  const storage = browserStorage({ 'deutsch-tree:progress': damaged })

  const store = createProgressStore(storage)
  store.update(passGrammar1)

  expect(storage.saved['deutsch-tree:progress:unreadable']).toBe(damaged)
  expect(isDone(createProgressStore(storage).get(), 'grammar-001')).toBe(true)
})

test('progress for a topic that the content no longer has is kept', () => {
  // The store knows nothing of content: whatever was done stays, whatever the tree shows today.
  const storage = browserStorage({
    'deutsch-tree:progress': '{"version":1,"nodes":{"grammar-removed":{"done":true,"attempts":2}}}',
  })

  const store = createProgressStore(storage)
  store.update(passGrammar1)

  const afterReload = createProgressStore(storage).get()
  expect(afterReload.nodes['grammar-removed']).toEqual({ done: true, attempts: 2 })
  expect(isDone(afterReload, 'grammar-001')).toBe(true)
})

test('recorded scores of an official mock exam are still there when the app starts again', () => {
  const storage = browserStorage()
  const store = createProgressStore(storage)
  store.update(passGrammar1)
  store.update((progress) => recordOfficialExamScores(progress, 'adults-1', { reading: 93, listening: 0 }))

  const afterReload = createProgressStore(storage).get()

  expect(officialExamScores(afterReload, 'adults-1')).toEqual({ reading: 93, listening: 0 })
  expect(officialExamScores(afterReload, 'adults-2')).toEqual({})
  expect(isDone(afterReload, 'grammar-001')).toBe(true)
})

test('a saved score that is not a whole number from 0 to 100 counts as not recorded', () => {
  const storage = browserStorage({
    'deutsch-tree:progress': JSON.stringify({
      version: 2,
      nodes: {},
      officialExams: {
        'adults-1': { reading: 93, listening: '97', writing: 100.5, speaking: 101, other: 95 },
        'adults-2': 'ninety',
        'adults-3': { reading: -1 },
      },
    }),
  })

  const progress = createProgressStore(storage).get()

  expect(progress.officialExams).toEqual({ 'adults-1': { reading: 93 } })
})
