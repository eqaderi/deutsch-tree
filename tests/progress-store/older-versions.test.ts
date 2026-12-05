/**
 * Progress saved by an older version of the app must load in every later one.
 *
 * When SAVED_VERSION is raised, add a test here with text exactly as the
 * version before wrote it, written out by hand (never produced by today's
 * code), and say what today's app must make of it.
 */
import { expect, test } from 'vitest'
import {
  dueOn,
  emptyProgress,
  isDone,
  mockExamHistory,
  nodeProgress,
  officialExamScores,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { parseProgress, SAVED_VERSION, type SavedFormat } from '../../src/progress-store/index.ts'

function read(text: string, format?: SavedFormat) {
  const result = parseProgress(text, format)
  if (!result.ok) throw new Error(`could not be read: ${result.problem}`)
  return result.progress
}

test('the saved shape has a version, and a new field of progress means a new version', () => {
  // This fails when a field is added to Progress. Then: raise SAVED_VERSION,
  // add the field's reader, update the two values below, and add a test in
  // this file for text saved by the version before. An app that does not
  // know the field must refuse the data instead of dropping the field, and
  // the version number is what tells it. See src/progress-store/index.ts.
  //
  // `heard` (ticket #241) joined version 5 without a new version: version 5
  // is the version of spec #233 and had not reached learners. Text that
  // version 5 saved before it reads as no sentence heard
  // (understood-by-ear.test.ts).
  expect({ version: SAVED_VERSION, fields: Object.keys(emptyProgress()).sort() }).toEqual({
    version: 5,
    fields: ['heard', 'mockExams', 'nodes', 'officialExams', 'review', 'voice'],
  })
})

test('progress saved by version 1 loads, with no official mock exam scores recorded', () => {
  // Version 1 knew nothing of official mock exams.
  const progress = read(
    '{"version":1,"nodes":{"grammar-001":{"done":true,"attempts":3},"grammar-002":{"done":false,"attempts":1}}}',
  )

  expect(nodeProgress(progress, 'grammar-001')).toEqual({ done: true, attempts: 3 })
  expect(nodeProgress(progress, 'grammar-002')).toEqual({ done: false, attempts: 1 })
  expect(progress.officialExams).toEqual({})
  expect(officialExamScores(progress, 'goethe-b1-modellsatz-erwachsene')).toEqual({})
})

test('progress saved by version 2 loads', () => {
  // Version 2 added the module scores recorded for official mock exams. An exam may lack modules.
  const progress = read(
    '{"version":2,"nodes":{"grammar-001":{"done":true,"attempts":3}},"officialExams":{"goethe-b1-modellsatz-erwachsene":{"reading":93,"listening":90,"writing":88,"speaking":100},"goethe-b1-uebungssatz-erwachsene":{"reading":0}}}',
  )

  expect(nodeProgress(progress, 'grammar-001')).toEqual({ done: true, attempts: 3 })
  expect(officialExamScores(progress, 'goethe-b1-modellsatz-erwachsene')).toEqual({
    reading: 93,
    listening: 90,
    writing: 88,
    speaking: 100,
  })
  expect(officialExamScores(progress, 'goethe-b1-uebungssatz-erwachsene')).toEqual({ reading: 0 })
  expect(mockExamHistory(progress)).toEqual([])
})

test('progress saved by version 3 loads, with the history of mock exam modules', () => {
  // Version 3 added the finished modules of the original mock exams, oldest first.
  const progress = read(
    '{"version":3,"nodes":{},"officialExams":{},"mockExams":[{"exam":"mock-exam-1","module":"reading","finished":"2026-11-20T09:00:00.000Z","timed":true,"score":90,"parts":[{"part":1,"correct":6,"total":6},{"part":2,"correct":5,"total":6},{"part":3,"correct":6,"total":7},{"part":4,"correct":7,"total":7},{"part":5,"correct":3,"total":4}]},{"exam":"mock-exam-1","module":"listening","finished":"2026-11-21T09:00:00.000Z","timed":false,"score":57,"parts":[{"part":1,"correct":6,"total":10}]},{"exam":"mock-exam-1","module":"reading","finished":"not a date","score":"ninety"}]}',
  )

  expect(mockExamHistory(progress)).toEqual([
    {
      exam: 'mock-exam-1',
      module: 'listening',
      finished: '2026-11-21T09:00:00.000Z',
      timed: false,
      score: 57,
      parts: [{ part: 1, correct: 6, total: 10 }],
    },
    {
      exam: 'mock-exam-1',
      module: 'reading',
      finished: '2026-11-20T09:00:00.000Z',
      timed: true,
      score: 90,
      parts: [
        { part: 1, correct: 6, total: 6 },
        { part: 2, correct: 5, total: 6 },
        { part: 3, correct: 6, total: 7 },
        { part: 4, correct: 7, total: 7 },
        { part: 5, correct: 3, total: 4 },
      ],
    },
  ])
})

test('progress saved by version 3 loads with the starting voice', () => {
  // Version 4 added the voice the learner chose for everything one person says.
  const progress = read(
    '{"version":3,"nodes":{"grammar-001":{"done":true,"attempts":2}},"officialExams":{},"mockExams":[]}',
  )

  expect(progress.voice).toBe('kerstin')
  expect(nodeProgress(progress, 'grammar-001')).toEqual({ done: true, attempts: 2 })
})

test('progress saved by version 4 loads with the voice the learner chose', () => {
  const progress = read('{"version":4,"nodes":{},"officialExams":{},"mockExams":[],"voice":"thorsten"}')

  expect(progress.voice).toBe('thorsten')
})

test('progress saved by version 4 loads with its done topics and no saved miss', () => {
  // Version 5 added what the learner has in review: the saved misses.
  const progress = read(
    '{"version":4,"nodes":{"grammar-001":{"done":true,"attempts":2},"vocabulary-home":{"done":true,"attempts":1}},"officialExams":{},"mockExams":[],"voice":"thorsten"}',
  )

  expect(isDone(progress, 'grammar-001')).toBe(true)
  expect(isDone(progress, 'vocabulary-home')).toBe(true)
  expect(progress.voice).toBe('thorsten')
  expect(weakPoints(progress)).toEqual([])
})

/**
 * Text as version 5 wrote it when it only knew saved misses: a question
 * missed on day 20792, a question answered right once since on day 20795, a
 * missed word, and a word that left the weak points and is still in review.
 */
const SAVED_BY_VERSION_5 =
  '{"version":5,"nodes":{"grammar-001":{"done":true,"attempts":1},"vocabulary-home":{"done":true,"attempts":2}},"officialExams":{},"mockExams":[],"voice":"kerstin","review":{"grammar-001":{"questions":{"q2":[0,20793,0,20792],"q7":[1,20798,1,20795]}},"vocabulary-home":{"words":{"Tisch":[0,20793,0,20792],"Lampe":[2,20802,1,20795]}}}}'

test('progress saved by version 5 loads with its saved misses', () => {
  const progress = read(SAVED_BY_VERSION_5)

  expect(weakPoints(progress)).toEqual([
    {
      nodeId: 'grammar-001',
      kind: 'missed-question',
      key: 'q2',
      review: { step: 0, due: 20793, last: 'miss', lastOn: 20792 },
    },
    {
      nodeId: 'grammar-001',
      kind: 'missed-question',
      key: 'q7',
      review: { step: 1, due: 20798, last: 'right', lastOn: 20795 },
    },
    {
      nodeId: 'vocabulary-home',
      kind: 'word',
      key: 'Tisch',
      review: { step: 0, due: 20793, last: 'miss', lastOn: 20792 },
    },
  ])
  expect(dueOn(weakPoints(progress), 20793).map((point) => point.key)).toEqual(['q2', 'Tisch'])
  // The word that left the weak points is kept: it is still in review.
  expect(progress.review['vocabulary-home']?.words?.Lampe).toEqual({
    step: 2,
    due: 20802,
    last: 'right',
    lastOn: 20795,
  })
})

test('something saved in review that was never answered loads without a last answer', () => {
  // Nothing writes this yet: it is how a thing that enters review without a miss is saved.
  const progress = read('{"version":5,"nodes":{},"review":{"vocabulary-home":{"words":{"Stuhl":[1,20795]}}}}')

  expect(progress.review).toEqual({ 'vocabulary-home': { words: { Stuhl: { step: 1, due: 20795 } } } })
  expect(weakPoints(progress)).toEqual([])
})

test('what cannot be understood in the saved review is left out, the rest stays', () => {
  const progress = read(
    '{"version":5,"nodes":{},"review":{"grammar-001":{"questions":{"q1":[0,20793,0,20792],"q2":"soon","q3":[0],"q4":[-1,20793],"q5":[0,20793.5],"q6":[1,20798,7,20795]},"words":[]},"grammar-002":{"questions":{"q1":{}}},"grammar-003":7}}',
  )

  expect(progress.review).toEqual({
    'grammar-001': {
      questions: {
        q1: { step: 0, due: 20793, last: 'miss', lastOn: 20792 },
        // A last answer that is neither right nor a miss is no answer: the step and the due day stay.
        q6: { step: 1, due: 20798 },
      },
    },
  })
})

test('a saved voice the app does not offer reads as the starting voice', () => {
  for (const voice of ['"eva-k"', '"mls-5424"', '"robot"', '3', 'null']) {
    expect(read(`{"version":4,"nodes":{},"voice":${voice}}`).voice).toBe('kerstin')
  }
})

/**
 * The upgrade steps themselves, on an invented history: version 1 kept a
 * list of done topics, version 2 kept them as flags, and version 3 is the
 * shape of today.
 */
const inventedHistory: SavedFormat = {
  version: 3,
  upgrades: {
    1: (saved) => ({ passed: Object.fromEntries((saved.done as string[]).map((id) => [id, true])) }),
    2: (saved) => ({
      nodes: Object.fromEntries(Object.keys(saved.passed as object).map((id) => [id, { done: true, attempts: 1 }])),
    }),
  },
}

test('saved text is brought up to today’s shape one version at a time, from whichever version saved it', () => {
  const fromVersion1 = read('{"version":1,"done":["grammar-001","grammar-007"]}', inventedHistory)
  const fromVersion2 = read('{"version":2,"passed":{"grammar-001":true}}', inventedHistory)
  const fromVersion3 = read('{"version":3,"nodes":{"grammar-001":{"done":true,"attempts":4}}}', inventedHistory)

  expect(fromVersion1.nodes).toEqual({
    'grammar-001': { done: true, attempts: 1 },
    'grammar-007': { done: true, attempts: 1 },
  })
  expect(fromVersion2.nodes).toEqual({ 'grammar-001': { done: true, attempts: 1 } })
  expect(fromVersion3.nodes).toEqual({ 'grammar-001': { done: true, attempts: 4 } })
})

test('a version that only added a field needs no step: what was saved before it loads with the field empty', () => {
  const addedAField: SavedFormat = { version: 2, upgrades: {} }

  const progress = read('{"version":1,"nodes":{"grammar-001":{"done":true,"attempts":1}}}', addedAField)

  expect(isDone(progress, 'grammar-001')).toBe(true)
})

test('text saved by a newer version is refused, whatever it holds', () => {
  expect(parseProgress('{"version":4,"nodes":{}}', inventedHistory)).toEqual({ ok: false, problem: 'newer-version' })
  expect(parseProgress(`{"version":${SAVED_VERSION + 1},"nodes":{}}`)).toEqual({ ok: false, problem: 'newer-version' })
})

test.each([
  ['no version', '{"nodes":{}}'],
  ['a version that is not a whole number from 1 up', '{"version":"1","nodes":{}}'],
  ['version 0', '{"version":0,"nodes":{}}'],
  ['no object', '[1,2,3]'],
  ['no JSON', 'hello'],
])('text that is not saved progress (%s) is refused', (_case, text) => {
  expect(parseProgress(text)).toEqual({ ok: false, problem: 'not-progress' })
})
