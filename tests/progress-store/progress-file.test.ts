/**
 * The progress file: what a learner exports as a backup and imports on
 * another device, or on this one after the browser was cleared.
 */
import { expect, test } from 'vitest'
import type { Question } from '../../src/content-model/index.ts'
import {
  answerRound,
  applyAnswer,
  applyAttempt,
  applyEnteredScore,
  applyRound,
  applySessionAnswer,
  chooseVoice,
  dueOn,
  emptyProgress,
  enteredScores,
  enterOlderNodes,
  isDone,
  needsAnotherLook,
  officialExamScores,
  olderNodesEntering,
  type Progress,
  type Round,
  readiness,
  recordOfficialExamScores,
  rightAnswer,
  startSession,
  thingsInReview,
  vocabularyPool,
  weakPoints,
} from '../../src/learning-engine/index.ts'
import { exportProgress, importProgress, SAVED_VERSION } from '../../src/progress-store/index.ts'
import { questions } from '../learning-engine/questions.ts'
import { LAMPE, STUHL, TISCH } from '../learning-engine/words.ts'

/** A morning in Berlin, in whatever time zone the test runs. */
const morning = new Date(2026, 10, 26, 9, 30)

function someProgress(): Progress {
  let progress = emptyProgress()
  progress = applyAttempt(progress, 'grammar-001', { passed: false })
  progress = applyAttempt(progress, 'grammar-001', { passed: true })
  progress = applyAttempt(progress, 'grammar-002', { passed: false })
  progress = recordOfficialExamScores(progress, 'adults-1', { reading: 93, listening: 90, writing: 88, speaking: 100 })
  progress = recordOfficialExamScores(progress, 'adults-2', { reading: 0 })
  return progress
}

/** The sentence the app gives the file, in the learner's language (`strings.aboutProgressFile`). */
const ABOUT = 'A backup of your progress, in the learner’s language.'

function imported(text: string) {
  const result = importProgress(text)
  if (!result.ok) throw new Error(`the file was refused: ${result.problem}`)
  return result
}

test('an exported file comes back as the same progress', () => {
  const progress = someProgress()

  const file = exportProgress(progress, morning, ABOUT)

  expect(imported(file.text).progress).toEqual(progress)
})

test('the scores a learner typed in for writing and speaking go into the file and come back from it', () => {
  let progress = someProgress()
  progress = applyEnteredScore(progress, 'exam-schreiben-1', 72)
  progress = applyEnteredScore(progress, 'exam-schreiben-1', 93)
  progress = applyEnteredScore(progress, 'exam-sprechen-1', 85)

  const file = exportProgress(progress, morning, ABOUT)

  expect(file.text).toContain('    "exam-schreiben-1": { "done": true, "attempts": 2, "scores": [72, 93] },\n')
  const back = imported(file.text).progress
  expect(enteredScores(back, 'exam-schreiben-1')).toEqual([72, 93])
  expect(enteredScores(back, 'exam-sprechen-1')).toEqual([85])
  expect(isDone(back, 'exam-schreiben-1')).toBe(true)
  expect(isDone(back, 'exam-sprechen-1')).toBe(false)
  expect(back).toEqual(progress)
})

test('the voice a learner chose goes into the file and comes back from it', () => {
  const progress = chooseVoice(someProgress(), 'thorsten')

  const file = exportProgress(progress, morning, ABOUT)

  expect(file.text).toContain('  "voice": "thorsten"')
  expect(imported(file.text).progress.voice).toBe('thorsten')
})

test('the saved misses go into the file and come back from it as the same weak points, due on the same days', () => {
  const [q1, q2] = questions(2) as [Question, Question]
  const [tisch, , lampe] = vocabularyPool([TISCH, LAMPE]) as [Question, Question, Question]
  let progress = someProgress()
  progress = applyAnswer(progress, 'grammar-001', q1, 'miss', 20792)
  progress = applyAnswer(progress, 'grammar-001', q2, 'miss', 20792)
  progress = applyAnswer(progress, 'grammar-001', q2, 'right', 20795)
  progress = applyAnswer(progress, 'vocabulary-home', tisch, 'miss', 20792)
  // A word that has left the weak points is still in review, and travels too.
  progress = applyAnswer(progress, 'vocabulary-home', lampe, 'miss', 20792)
  progress = applyAnswer(progress, 'vocabulary-home', lampe, 'right', 20793)
  progress = applyAnswer(progress, 'vocabulary-home', lampe, 'right', 20795)

  const file = exportProgress(progress, morning, ABOUT)
  const back = imported(file.text).progress

  expect(weakPoints(back)).toEqual(weakPoints(progress))
  expect(weakPoints(back).map((point) => `${point.nodeId} ${point.key} due ${point.review.due}`)).toEqual([
    'grammar-001 q1 due 20793',
    'grammar-001 q2 due 20802',
    'vocabulary-home Tisch due 20793',
  ])
  expect(back).toEqual(progress)
  // A person can read it: one line per topic.
  expect(file.text).toContain(
    '    "grammar-001": { "questions": { "q1": [0, 20793, 0, 20792], "q2": [1, 20802, 1, 20795] } },\n',
  )
})

test('the words in review go into the file and come back from it, each at its step and due on its day', () => {
  const pool = vocabularyPool([TISCH, LAMPE, STUHL])
  const [tisch] = pool as [Question]
  // The round of the node asked "Tisch", missed it once, and ended: all three words are in review.
  const start: Round = { of: 'node', questions: [tisch], queue: [0], answered: [] }
  const round = answerRound(answerRound(start, undefined), rightAnswer(tisch))
  const progress = applyRound(someProgress(), 'vocabulary-home', round, 20792, pool)

  const file = exportProgress(progress, morning, ABOUT)
  const back = imported(file.text).progress

  expect(back).toEqual(progress)
  expect(
    thingsInReview(back).map((thing) => `${thing.key} at step ${thing.review.step} due ${thing.review.due}`),
  ).toEqual(['Tisch at step 0 due 20793', 'Lampe at step 1 due 20799', 'Stuhl at step 1 due 20799'])
  expect(dueOn(thingsInReview(back), 20793)).toEqual(dueOn(thingsInReview(progress), 20793))
  // A person can read it: one line per topic, a few numbers per word, and the day of the topic's last round.
  expect(file.text).toContain(
    '    "vocabulary-home": { "words": { "Tisch": [0, 20793, 0, 20792], "Lampe": [1, 20799], "Stuhl": [1, 20799] }, "round": 20792 }\n',
  )
})

test('the node checks go into the file and come back from it: where each stands, what was asked, and the mark "needs another look"', () => {
  const pool = questions(10)
  const sources = { 'grammar-001': { pool, recogniseOnly: false }, 'grammar-002': { pool, recogniseOnly: false } }
  // The rounds of two grammar nodes asked q1 to q3 and ended: each node has its check.
  const start: Round = { of: 'node', questions: pool.slice(0, 3), queue: [0, 1, 2], answered: [] }
  const round = ['right', 'right', 'right'].reduce(answerRound, start)
  let progress = applyRound(someProgress(), 'grammar-001', round, 20792, pool)
  progress = applyRound(progress, 'grammar-002', round, 20792, pool)
  // The check of the first node is missed on two days in a row.
  for (const day of [20799, 20800]) {
    const check = thingsInReview(progress).filter(
      ({ nodeId, kind }) => nodeId === 'grammar-001' && kind === 'node-check',
    )
    const session = startSession(check, sources, () => 0)
    progress = applySessionAnswer(progress, { ...session, round: answerRound(session.round, 'wrong') }, day)
  }
  expect(needsAnotherLook(progress, 'grammar-001')).toBe(true)

  const file = exportProgress(progress, morning, ABOUT)
  const back = imported(file.text).progress

  expect(back).toEqual(progress)
  expect(thingsInReview(back)).toEqual(thingsInReview(progress))
  expect(needsAnotherLook(back, 'grammar-001')).toBe(true)
  expect(needsAnotherLook(back, 'grammar-002')).toBe(false)
  expect(dueOn(thingsInReview(back), 20801).map((thing) => `${thing.nodeId} ${thing.kind}`)).toEqual([
    'grammar-002 node-check',
    'grammar-001 missed-question',
    'grammar-001 node-check',
  ])
  // A person can read it: one line per topic.
  expect(file.text).toContain(
    '    "grammar-001": { "questions": { "q4": [0, 20801, 0, 20800] }, "check": { "at": [0, 20801, 0, 20800], "missed": 2, "asked": "q1 q2 q3 q4" } },\n',
  )
  expect(file.text).toContain('    "grammar-002": { "check": { "at": [1, 20799], "asked": "q1 q2 q3" } }\n')
})

test('the count of the older nodes that entered review today goes into the file and comes back from it', () => {
  const nodes = [{ id: 'grammar-001', kind: 'grammar' as const, status: 'published' as const }]
  const progress = enterOlderNodes(someProgress(), nodes, { 'grammar-001': questions(10) }, 20800)

  const file = exportProgress(progress, morning, ABOUT)
  const back = imported(file.text).progress

  expect(back).toEqual(progress)
  expect(olderNodesEntering(nodes, back, 20800)).toEqual(olderNodesEntering(nodes, progress, 20800))
  expect(file.text).toContain('  "olderNodes": {\n    "day": 20800,\n    "entered": 1\n  }\n')
})

test('the file says in its name and in its first lines what it is, and when it was made', () => {
  const file = exportProgress(someProgress(), morning, ABOUT)

  expect(file.name).toBe('deutsch-tree-progress-2026-11-26.json')
  const lines = file.text.split('\n')
  expect(lines[1]).toBe('  "app": "deutsch-tree",')
  expect(lines[2]).toBe('  "about": "A backup of your progress, in the learner’s language.",')
  expect(lines[3]).toBe(`  "exported": "${morning.toISOString()}",`)
  expect(lines[4]).toBe(`  "version": ${SAVED_VERSION},`)
  expect(imported(file.text).exported).toEqual(morning)
})

test('every field of the progress is in the file, so that nothing is left behind on the old device', () => {
  const file = JSON.parse(exportProgress(emptyProgress(), morning, ABOUT).text)

  expect(Object.keys(file)).toEqual(['app', 'about', 'exported', 'version', ...Object.keys(emptyProgress())])
})

test('a person can read the file: one line per topic', () => {
  const file = exportProgress(someProgress(), morning, ABOUT)

  expect(file.text).toContain('    "grammar-001": { "done": true, "attempts": 2 },\n')
  expect(file.text).toContain('    "grammar-002": { "done": false, "attempts": 1 }\n')
})

test('the scores recorded for official mock exams travel in the file, and readiness with them', () => {
  let progress = emptyProgress()
  progress = recordOfficialExamScores(progress, 'adults-1', { reading: 93, listening: 90, writing: 91, speaking: 100 })
  progress = recordOfficialExamScores(progress, 'adults-2', { reading: 95, listening: 94, writing: 90, speaking: 92 })
  progress = recordOfficialExamScores(progress, 'youth-1', { reading: 70 })
  expect(readiness(progress, ['adults-1', 'adults-2', 'youth-1']).ready).toBe(true)

  const file = exportProgress(progress, morning, ABOUT)
  const onTheOtherDevice = imported(file.text).progress

  // A person can read them: one line per exam.
  expect(file.text).toContain('    "adults-1": { "reading": 93, "listening": 90, "writing": 91, "speaking": 100 },\n')
  expect(officialExamScores(onTheOtherDevice, 'adults-2')).toEqual({
    reading: 95,
    listening: 94,
    writing: 90,
    speaking: 92,
  })
  expect(officialExamScores(onTheOtherDevice, 'youth-1')).toEqual({ reading: 70 })
  expect(readiness(onTheOtherDevice, ['adults-1', 'adults-2', 'youth-1']).ready).toBe(true)
})

test('a file exported by version 2 imports, with its official mock exam scores', () => {
  // Written out by hand: a file as version 2 of the app exported it.
  const file = `{
  "app": "deutsch-tree",
  "about": "A backup of your learning progress in deutsch-tree.",
  "exported": "2026-11-26T08:30:00.000Z",
  "version": 2,
  "nodes": {
    "grammar-001": { "done": true, "attempts": 2 }
  },
  "officialExams": {
    "goethe-b1-modellsatz-erwachsene": { "reading": 93, "listening": 90, "writing": 88, "speaking": 100 },
    "an-exam-no-longer-listed": { "speaking": 77 }
  }
}
`

  const result = imported(file)

  expect(isDone(result.progress, 'grammar-001')).toBe(true)
  expect(officialExamScores(result.progress, 'goethe-b1-modellsatz-erwachsene')).toEqual({
    reading: 93,
    listening: 90,
    writing: 88,
    speaking: 100,
  })
  // Scores for an exam that today's list does not have are kept all the same.
  expect(officialExamScores(result.progress, 'an-exam-no-longer-listed')).toEqual({ speaking: 77 })
})

test('a file exported by version 1 imports', () => {
  // Written out by hand: a file as version 1 of the app exported it.
  const file = `{
  "app": "deutsch-tree",
  "about": "A backup of your learning progress in deutsch-tree.",
  "exported": "2026-11-26T08:30:00.000Z",
  "version": 1,
  "nodes": {
    "grammar-001": { "done": true, "attempts": 2 },
    "grammar-retired": { "done": true, "attempts": 1 }
  }
}
`

  const result = imported(file)

  expect(isDone(result.progress, 'grammar-001')).toBe(true)
  // A topic that today's content does not have is kept all the same.
  expect(isDone(result.progress, 'grammar-retired')).toBe(true)
  // Version 1 had no official mock exam scores: none are recorded.
  expect(result.progress.officialExams).toEqual({})
  expect(result.exported).toEqual(new Date('2026-11-26T08:30:00.000Z'))
})

test('a file exported by version 5 imports: what it has in review is due on the same days, at the steps of today’s gaps', () => {
  // Written out by hand: a file as version 5 of the app exported it, when the review gaps had a gap of 3 days.
  const file = `{
  "app": "deutsch-tree",
  "about": "A backup of your learning progress in deutsch-tree.",
  "exported": "2026-12-06T08:30:00.000Z",
  "version": 5,
  "nodes": {
    "grammar-001": { "done": true, "attempts": 1 },
    "vocabulary-home": { "done": true, "attempts": 1 }
  },
  "officialExams": {},
  "mockExams": [],
  "voice": "mia",
  "review": {
    "grammar-001": { "questions": { "q4": [0, 20797, 0, 20796] }, "check": { "at": [3, 20815, 1, 20794], "asked": "q1 q2 q3 q4" } },
    "vocabulary-home": { "words": { "Tisch": [0, 20797, 0, 20796], "Lampe": [2, 20802, 1, 20795], "Stuhl": [1, 20798] }, "round": 20792 }
  },
  "heard": [],
  "days": [
    [20796, 12, 1]
  ]
}
`

  const { progress } = imported(file)

  expect(thingsInReview(progress).map(({ key, review }) => `${key} at step ${review.step} due ${review.due}`)).toEqual([
    'q4 at step 0 due 20797',
    // It waited 21 days: the step of 21 days is the third today, where it was the fourth.
    'check at step 2 due 20815',
    'Tisch at step 0 due 20797',
    // The two words waited 7 and 3 days: both stand at the step of 7 days.
    'Lampe at step 1 due 20802',
    'Stuhl at step 1 due 20798',
  ])
  expect(weakPoints(progress).map((point) => point.key)).toEqual(['q4', 'Tisch'])
  // Exported again, it is a file of today's version.
  expect(exportProgress(progress, morning, ABOUT).text).toContain(`"version": ${SAVED_VERSION},`)
})

test('a file from a newer version of the app is refused and says so', () => {
  const file = '{"app":"deutsch-tree","exported":"2031-01-01T00:00:00.000Z","version":99,"nodes":{},"somethingNew":{}}'

  expect(importProgress(file)).toEqual({ ok: false, problem: 'newer-version' })
})

test.each([
  [
    'a file cut off in the middle',
    '{\n  "app": "deutsch-tree",\n  "version": 1,\n  "nodes": {\n    "grammar-001": { "do',
  ],
  ['a file of another kind', 'Front;Back\nder Hund;the dog\n'],
  ['JSON from somewhere else', '{"version":1,"nodes":{"a":{"done":true}}}'],
  ['an empty file', ''],
])('a file that is not a progress file (%s) is refused', (_case, text) => {
  expect(importProgress(text)).toEqual({ ok: false, problem: 'not-progress' })
})
