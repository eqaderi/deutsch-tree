/**
 * Progress store: keeps the learner's progress in browser storage, so it is
 * still there after a reload, with no account. It also writes and reads the
 * progress file a learner exports as a backup or to move to another device.
 *
 * Progress is written whole or not at all, with one exception: when it does
 * not fit, the oldest day counts are left out of what is written, as few as
 * it takes (`writeToStorage`). Nothing else is ever dropped to make it fit. When it
 * cannot be written even without a day count (the storage is full or
 * switched off), the store keeps all of it for the visit and reports the
 * failure (`saveFailed`), and the app warns the learner, who can still
 * export a progress file.
 *
 * It only stores. How progress changes is decided by the learning engine: a
 * caller passes `update` a function built from the engine's rules.
 *
 * ## The saved shape and its version
 *
 * What is saved is the `Progress` object of the learning engine plus a
 * `version` number: `{ "version": 5, "nodes": { … }, "officialExams": { … }, "mockExams": [ … ], "voice": "thorsten", "review": { … }, "heard": [ … ], "olderNodes": { … }, "days": [ … ] }`.
 * The file a learner exports is the same object with three more lines that
 * say what it is.
 *
 * Two fields are saved in a shorter form than the engine holds them:
 * `review`, which grows with every word a learner has in review (its form is
 * at `writeReview`), and `days`, three numbers a day (`writeDays`). Such a
 * field has a line in `WRITERS` beside its reader.
 *
 * The version number is what keeps progress from being lost. An app reads
 * every version up to its own, and refuses a newer one without touching it,
 * because it would drop whatever it does not know and save the rest.
 *
 * To add a field to progress:
 *   1. Add it to `Progress` and `emptyProgress` in the learning engine.
 *   2. Give it a reader in `READERS` below. The type checker asks for it. The
 *      reader returns the empty value when the field is missing, which is how
 *      everything saved before the field existed still loads.
 *   3. Raise `SAVED_VERSION` by one and add a line to its history.
 *   4. Add a test that loads text written by the version before
 *      (`tests/progress-store/older-versions.test.ts`).
 * It is then saved, loaded, exported and imported with no further code.
 *
 * A new field inside a node (beside `done` and `attempts`) is the same, with
 * its line in `readNodes` in place of step 2. One that may be absent, and
 * whose absence means "nothing yet", needs no new version: `scores` (the
 * scores a learner typed in for a writing or speaking node) was added so.
 *
 * To change the shape of something already saved (rename, move, convert):
 * do the steps above, and add a step to `UPGRADES` that turns the old saved
 * object into the new one. A version that only added a field needs no step.
 *
 * Never remove a reader's tolerance or an upgrade step: a learner may come
 * back with a file exported years ago.
 *
 * ## Adding to `review` (spec #233)
 *
 * Version 5 is the version of review. It holds the missed questions, every
 * word of a done vocabulary node (ticket #239 put the words in, in the form
 * the version already had), and, since ticket #240, the check of a done
 * grammar or phrases node (`check`), the day of the last round of a node
 * with words (`round`) and the count of the older nodes that entered review
 * (`olderNodes`, a field of `Progress` that may be absent). Ticket #240
 * changed version 5 itself, because no app of version 5 had reached a
 * learner: the saves of its earlier form are read, with no check (their done
 * nodes enter review a few a day, like those of versions 1 to 4). Whether a
 * later addition needs a new version depends on what an app that does not
 * know the addition would do with it:
 *   - More words under `words`, in the form version 5 already reads, need no
 *     new version: such an app reads them, lists only the weak ones
 *     (`isWeakPoint`), and saves them back whole.
 *   - Anything this app would drop does, once version 5 has reached learners:
 *     a new key beside `questions` and `words`, a new place in a saved
 *     review, a new field of `Progress`. The reader keeps only what it knows,
 *     and the next save would lose the rest.
 *
 * Version 5 had not reached learners while spec #233 was built: it is the
 * version of that spec as a whole. So ticket #241 added `heard` (the
 * sentences understood by ear) to it without a new version. Text that
 * version 5 saved before has no `heard` and reads as none, like text of
 * every earlier version. Ticket #243 added `days` (what the learner did on
 * each of the last days) the same way, and the fixes after the review of the
 * spec the fifth number of a saved review (`Review.inRound`: a miss of a
 * round that has not ended). Text from before has no such number, and reads
 * as a miss like any other.
 *
 * ## A change of the review gaps (version 6)
 *
 * Version 5 has reached learners since. A saved review holds a step and a
 * due day, and a step is a place in the gaps (`REVIEW_SETTINGS.gaps`). So a
 * change of the gaps changes what a saved step means, though no field and
 * no shape changes: step 2 waited 7 days in version 5 and waits 21 in
 * version 6. Such a change needs a new version with a step in `UPGRADES`
 * that counts every saved step anew, and the version number is the only
 * thing that tells which gaps a saved step counts in. Version 6 is that
 * (`withoutTheGapOfThreeDays`); a later change of the gaps does the same. An
 * app of version 5 refuses text of version 6, as it must: it would read
 * every step in its own gaps.
 */
import { CHOOSABLE_VOICES, type ChoosableVoice, FORMER_VOICES, STARTING_VOICE } from '../content-model/audio.ts'
import {
  type DayWork,
  EXAM_MODULES,
  type ExamModule,
  emptyProgress,
  isScore,
  type MockModuleResult,
  type MockPartResult,
  type ModuleScores,
  type NodeCheck,
  type NodeProgress,
  type NodeReview,
  type Progress,
  REVIEW_SLOTS,
  type Review,
} from '../learning-engine/index.ts'

/** The part of the browser's `localStorage` that the store needs. */
export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface ProgressStore {
  /** The progress as it is now. The same object until the next change. */
  get(): Progress
  /** Replaces the progress with `change(progress)`, saves it and tells the subscribers. */
  update(change: (progress: Progress) => Progress): void
  /** Calls `listener` after every change. Returns the function that stops it. */
  subscribe(listener: () => void): () => void
  /**
   * `'newer-version'` when browser storage holds progress saved by a newer
   * version of the app than this one. The store then leaves storage alone:
   * progress starts empty and lasts only until the page is closed. Reloading
   * the page brings the newer app, which can read it. Otherwise null.
   */
  readonly problem: 'newer-version' | null
  /**
   * True when the last change could not be written to browser storage: the
   * storage is full, or switched off. Nothing is dropped: the whole progress
   * stays in the store, and can be exported, until the page is closed; what
   * storage holds is the last progress that could be written. The app tells
   * the learner. False again once a change is saved. Subscribers hear of it
   * as of every change. A change that was saved without its oldest day
   * counts, because only so it fitted, is saved: this stays false.
   */
  saveFailed(): boolean
}

/** Where progress lives in browser storage. */
export const STORAGE_KEY = 'deutsch-tree:progress'

/** Where saved text that could not be read is kept, so that replacing it destroys nothing. */
const UNREADABLE_KEY = 'deutsch-tree:progress:unreadable'

/**
 * The version of the saved shape written today.
 *
 * History, one line per version:
 *   1  nodes: done and number of attempts, by node identifier
 *   2  officialExams: the module scores recorded for official mock exams, by exam identifier
 *   3  mockExams: every finished module of an original mock exam, oldest first (the history)
 *   4  voice: the voice the learner chose for everything one person says (earlier versions read as the starting voice)
 *   5  review: what the learner has in review, by node identifier: the missed questions and the words of the done vocabulary nodes, each with its step, its due day and its last answer; the node check of a done grammar or phrases node, with the questions asked and the checks missed in a row; the day of the last round of a vocabulary node. olderNodes: how many nodes done before review existed entered review, on the last day any did.
 *      heard: the sentences the learner understood by ear, each by its short code, once
 *      days: the questions answered and the nodes made done on each of the last 60 days with work
 *   6  review: the same shape, and a step counts in the gaps without the gap of 3 days (1, 7, 21, 60, then 120; version 5 counted in 1, 3, 7, 21, 60, then 120). No field was added: see `withoutTheGapOfThreeDays`.
 */
export const SAVED_VERSION = 6

/** A saved object as it comes out of JSON, before anything is known about it. */
type Saved = Record<string, unknown>

/**
 * Step `n` turns the saved object of version `n` into that of version
 * `n + 1`. Only a version that reshaped saved data has a step; see the top
 * of this file. Example: `2: (saved) => ({ ...saved, exams: saved.mockExams })`.
 */
export type Upgrades = Record<number, (saved: Saved) => Saved>

const UPGRADES: Upgrades = { 5: withoutTheGapOfThreeDays }

/**
 * The step of version 6 for each step of version 5, by the days that a thing
 * at the step waits: the step with the same gap, or with the next longer one
 * where the gap is gone.
 *
 *   version 5   step 0  1  2  3   4   5     waits 1, 3, 7, 21, 60, 120 days
 *   version 6   step 0  1  1  2   3   4     waits 1, 7, 7, 21, 60, 120 days
 *
 * These are the numbers of the two versions, written out: a later change of
 * the gaps in force must not change what this step does to text of version 5.
 */
const STEP_WITHOUT_THE_GAP_OF_3_DAYS = [0, 1, 1, 2, 3, 4]

/** Past the last gap of version 6: where a thing is asked every 120 days. A step that version 5 could not write reads as this one. */
const LAST_STEP_OF_VERSION_6 = 4

/**
 * In version 5, a thing that waited 7 days stood at this step. A word or a
 * question is a weak point while it was answered and stands below it: the
 * step counts the right days since the miss, and two take it out.
 */
const STEP_OF_7_DAYS_IN_VERSION_5 = 2

/**
 * Version 5 to version 6: the review gaps lost the gap of 3 days (the
 * decision on issue #233), so every saved step is counted anew
 * (`STEP_WITHOUT_THE_GAP_OF_3_DAYS`). The shape stays as `writeReview` has it.
 *
 * - The due day is never touched: a thing comes back on the day that was
 *   saved, not earlier and not later. Only the gap after its next answer is
 *   one of the new gaps.
 * - Nothing leaves review, and what the step does not concern (the last
 *   answer and its day, the questions a check asked, the checks missed, the
 *   day of a round) is kept, with one exception.
 * - The exception: a word that waited 7 days was answered right after 3
 *   days, and was no weak point. In version 6 a word that waits 7 days and
 *   has a last answer is one that was missed and has one right day: a weak
 *   point. So such a word is saved without its last answer, like a word
 *   that entered review and was not asked yet, which is how it then behaves:
 *   it is no weak point, it is not counted as known (its review after 3 days
 *   was too early for that), and a right answer after its 7 days makes it
 *   known. A node check keeps its last answer: it is never a weak point, and
 *   the answer says that the next check is not the first one.
 * - A word that waited 3 days and is right on its day is counted as known,
 *   though it was asked after 3 days and not 7. It is left so: the due day
 *   is worth more than the count.
 *
 * Anything that is not in the shape of version 5 is left as it is, for the
 * reader to keep or to skip.
 */
function withoutTheGapOfThreeDays(saved: Saved): Saved {
  if (!isRecord(saved.review)) return saved
  const review = Object.entries(saved.review).map(([id, node]) => {
    if (!isRecord(node)) return [id, node]
    const upgraded: Saved = { ...node }
    for (const slot of REVIEW_SLOTS) {
      const things = node[slot]
      if (!isRecord(things)) continue
      upgraded[slot] = Object.fromEntries(
        Object.entries(things).map(([key, thing]) => [key, atStepOfVersion6(thing, { canBeAWeakPoint: true })]),
      )
    }
    if (isRecord(node.check)) {
      upgraded.check = { ...node.check, at: atStepOfVersion6(node.check.at, { canBeAWeakPoint: false }) }
    }
    return [id, upgraded]
  })
  return { ...saved, review: Object.fromEntries(review) }
}

/** One saved review of version 5 (`writeOneReview`) as version 6 saves it. */
function atStepOfVersion6(saved: unknown, { canBeAWeakPoint }: { canBeAWeakPoint: boolean }): unknown {
  if (!Array.isArray(saved)) return saved
  const [step, ...rest] = saved as unknown[]
  if (!isCount(step)) return saved
  const [due, ...lastAnswer] = rest
  const kept = canBeAWeakPoint && step === STEP_OF_7_DAYS_IN_VERSION_5 ? [] : lastAnswer
  return [STEP_WITHOUT_THE_GAP_OF_3_DAYS[step] ?? LAST_STEP_OF_VERSION_6, due, ...kept]
}

/**
 * One reader per field of `Progress`: the field's value from what was saved
 * under its name. A reader never fails. For a missing value it returns the
 * empty value, and it skips what it cannot understand.
 */
const READERS: { [Field in keyof Progress]-?: (saved: unknown) => Progress[Field] } = {
  nodes: readNodes,
  officialExams: readOfficialExams,
  mockExams: readMockExams,
  voice: readVoice,
  review: readReview,
  heard: readHeard,
  olderNodes: readOlderNodes,
  days: readDays,
}

/**
 * A writer for each field that is saved in another form than `Progress`
 * holds it. Its reader takes that form back. Every other field is saved as
 * it is.
 */
const WRITERS: { [Field in keyof Progress]?: (value: Progress[Field]) => unknown } = {
  review: writeReview,
  days: writeDays,
}

/** How the last answer is saved in a review: one digit. */
const SAVED_RESULTS = ['miss', 'right'] as const

/**
 * What is in review, as it is saved: by node identifier, then `questions`
 * (by question id) or `words` (by word), each thing as a short list of
 * numbers, `[step, due day]`, and once it has been answered
 * `[step, due day, last answer, day of it]` with 1 for right and 0 for a
 * miss. A miss of a round that has not ended (`Review.inRound`) has a fifth
 * number, 1:
 *
 *   "review": { "grammar-001": { "questions": { "q2": [0, 20793, 0, 20792] },
 *                                "check": { "at": [0, 20797, 0, 20796], "missed": 2, "asked": "q1 q2 q3 q7" } },
 *               "vocabulary-home": { "words": { "Tisch": [1, 20798, 1, 20795] }, "round": 20792 } }
 *
 * The node check of a grammar or phrases node is `check`: `at` is where it
 * stands, in the same short list; `missed` how many checks in a row had a
 * miss, left out when none; `asked` the ids of the questions the learner was
 * asked, in one text with a space between them (an id has no space), left
 * out when none. `round` is the day the last round of a node with words
 * ended.
 *
 * A day is the number the app gives it: the days since 1 January 1970 on the
 * learner's calendar. It is saved as that number, so a file means the same
 * days on another device.
 */
function writeReview(review: Record<string, NodeReview>): unknown {
  const saved: Record<string, Record<string, unknown>> = {}
  for (const [id, node] of Object.entries(review)) {
    const savedNode: Record<string, unknown> = {}
    for (const slot of REVIEW_SLOTS) {
      const things = Object.entries(node[slot] ?? {})
      if (things.length > 0) {
        savedNode[slot] = Object.fromEntries(things.map(([key, thing]) => [key, writeOneReview(thing)]))
      }
    }
    if (node.check) savedNode.check = writeCheck(node.check)
    if (node.roundOn !== undefined) savedNode.round = node.roundOn
    saved[id] = savedNode
  }
  return saved
}

/** What separates the ids of the questions asked in a saved node check. An id is lower-case words joined by hyphens. */
const BETWEEN_IDS = ' '

function writeCheck({ review, missed, asked }: NodeCheck): unknown {
  return {
    at: writeOneReview(review),
    ...(missed > 0 ? { missed } : {}),
    ...(asked.length > 0 ? { asked: asked.join(BETWEEN_IDS) } : {}),
  }
}

/**
 * A node check from its saved form (`writeCheck`). One that does not say
 * where it stands is no check. What else cannot be understood reads as
 * nothing: no check missed, no question asked.
 */
function readCheck(saved: unknown): NodeCheck | undefined {
  if (!isRecord(saved)) return undefined
  const { missed, asked } = saved
  const review = readOneReview(saved.at)
  return (
    review && {
      review,
      asked: typeof asked === 'string' ? asked.split(BETWEEN_IDS).filter((id) => id !== '') : [],
      missed: isCount(missed) ? missed : 0,
    }
  )
}

function writeOneReview({ step, due, last, lastOn, inRound }: Review): number[] {
  if (last === undefined) return [step, due]
  if (lastOn === undefined) return [step, due, SAVED_RESULTS.indexOf(last)]
  return [step, due, SAVED_RESULTS.indexOf(last), lastOn, ...(inRound ? [1] : [])]
}

/**
 * What is in review, from its saved form (`writeReview`). A thing whose step
 * or due day is not a whole number is skipped, and so is a node left with
 * nothing; a last answer that cannot be understood reads as none.
 */
function readReview(saved: unknown): Record<string, NodeReview> {
  const review: Record<string, NodeReview> = {}
  if (!isRecord(saved)) return review
  // Every identifier is kept, also of a node the content no longer has.
  for (const [id, savedNode] of Object.entries(saved)) {
    if (!isRecord(savedNode)) continue
    const node: NodeReview = {}
    for (const slot of REVIEW_SLOTS) {
      const savedThings = savedNode[slot]
      if (!isRecord(savedThings)) continue
      const things = Object.entries(savedThings).flatMap(([key, thing]) => {
        const review = readOneReview(thing)
        return review ? [[key, review] as const] : []
      })
      if (things.length > 0) node[slot] = Object.fromEntries(things)
    }
    const check = readCheck(savedNode.check)
    if (check) node.check = check
    // A node with nothing in review has no entry, and so no day of a round to keep.
    if (Object.keys(node).length === 0) continue
    if (isCount(savedNode.round)) node.roundOn = savedNode.round
    review[id] = node
  }
  return review
}

/**
 * The count of the older nodes that entered review on the last day any did.
 * It is saved as it is held: `"olderNodes": { "day": 20800, "entered": 5 }`.
 * Absent, or not understood, reads as none: at worst five more nodes enter
 * on that day.
 */
function readOlderNodes(saved: unknown): Progress['olderNodes'] {
  if (!isRecord(saved)) return undefined
  const { day, entered } = saved
  return isCount(day) && isCount(entered) ? { day, entered } : undefined
}

/** One thing in review from its saved form (`writeOneReview`), or undefined when it does not say where the thing stands. */
function readOneReview(saved: unknown): Review | undefined {
  if (!Array.isArray(saved)) return undefined
  const [step, due, savedLast, lastOn, inRound] = saved as unknown[]
  if (!isCount(step) || !isCount(due)) return undefined
  const last = isCount(savedLast) ? SAVED_RESULTS[savedLast] : undefined
  if (last === undefined) return { step, due }
  if (!isCount(lastOn)) return { step, due, last }
  return { step, due, last, lastOn, ...(last === 'miss' && inRound === 1 ? { inRound: true } : {}) }
}

/**
 * The sentences understood by ear: a list of their codes, saved as it is.
 * Anything that is no code is skipped, and a code that stands twice is read
 * once, so that the number of sentences stays a number of different ones.
 */
function readHeard(saved: unknown): string[] {
  if (!Array.isArray(saved)) return []
  return [...new Set(saved.filter((code): code is string => typeof code === 'string' && code !== ''))]
}

/**
 * What the learner did on each day, as it is saved: a short list of numbers
 * for each day, oldest first, `[day, questions answered, nodes made done]`,
 * with the nodes left out when there were none:
 *
 *   "days": [[20792, 10, 1], [20793, 8]]
 */
function writeDays(days: DayWork[]): unknown {
  return days.map(({ day, questions, nodes }) => (nodes > 0 ? [day, questions, nodes] : [day, questions]))
}

/**
 * The day counts from their saved form (`writeDays`), oldest first. A day
 * whose numbers are not whole numbers from 0 is skipped, and a day that
 * stands twice is read once, as it stands first.
 */
function readDays(saved: unknown): DayWork[] {
  if (!Array.isArray(saved)) return []
  const days = new Map<number, DayWork>()
  for (const entry of saved as unknown[]) {
    if (!Array.isArray(entry)) continue
    const [day, questions, nodes = 0] = entry as unknown[]
    if (!isCount(day) || !isCount(questions) || !isCount(nodes) || days.has(day)) continue
    days.set(day, { day, questions, nodes })
  }
  return [...days.values()].sort((one, other) => one.day - other.day)
}

/** A whole number from 0 up: a step, or a day. */
function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

/**
 * The chosen voice. A voice that was replaced is the one of the same kind
 * that replaced it ("kerstin" is Mia, `FORMER_VOICES`); anything else, also a
 * voice the app does not offer to choose, is the starting voice.
 */
function readVoice(saved: unknown): ChoosableVoice {
  if ((CHOOSABLE_VOICES as readonly unknown[]).includes(saved)) return saved as ChoosableVoice
  return (typeof saved === 'string' && Object.hasOwn(FORMER_VOICES, saved) && FORMER_VOICES[saved]) || STARTING_VOICE
}

function readNodes(saved: unknown): Record<string, NodeProgress> {
  const nodes: Record<string, NodeProgress> = {}
  if (!isRecord(saved)) return nodes
  // Every identifier is kept, also one the content no longer has: content may
  // change, and what a learner has done is never thrown away.
  for (const [id, node] of Object.entries(saved)) {
    if (!isRecord(node)) continue
    nodes[id] = {
      done: node.done === true,
      attempts: wholeNumber(node.attempts),
      // Absent stays absent: a node without entered scores is saved as it always was.
      ...(Array.isArray(node.scores) ? { scores: node.scores.filter(isScore) } : {}),
    }
  }
  return nodes
}

/**
 * The recorded module scores of official mock exams. A score that is not a
 * whole number from 0 to 100 is skipped, and so is an exam left with none.
 */
function readOfficialExams(saved: unknown): Record<string, ModuleScores> {
  const exams: Record<string, ModuleScores> = {}
  if (!isRecord(saved)) return exams
  // Every identifier is kept, also of an exam the content no longer lists.
  for (const [id, savedScores] of Object.entries(saved)) {
    if (!isRecord(savedScores)) continue
    const scores: ModuleScores = {}
    for (const module of EXAM_MODULES) {
      const score = savedScores[module]
      if (isScore(score)) scores[module] = score
    }
    if (Object.keys(scores).length > 0) exams[id] = scores
  }
  return exams
}

/**
 * The history of mock exam modules. A result that lacks what makes it a
 * result (its exam, its module, a score, a time) is skipped; the rest are
 * kept in the order they were saved.
 */
function readMockExams(saved: unknown): MockModuleResult[] {
  if (!Array.isArray(saved)) return []
  return saved.flatMap((result): MockModuleResult[] => {
    if (!isRecord(result)) return []
    const { exam, module, finished, timed, score, parts } = result
    if (typeof exam !== 'string' || exam === '' || !isScore(score)) return []
    if (!(EXAM_MODULES as readonly unknown[]).includes(module)) return []
    if (typeof finished !== 'string' || Number.isNaN(Date.parse(finished))) return []
    return [
      {
        exam,
        module: module as ExamModule,
        finished,
        timed: timed === true,
        score,
        parts: Array.isArray(parts) ? parts.flatMap(readPartResult) : [],
      },
    ]
  })
}

function readPartResult(saved: unknown): MockPartResult[] {
  if (!isRecord(saved)) return []
  const part = wholeNumber(saved.part)
  const total = wholeNumber(saved.total)
  const correct = typeof saved.correct === 'number' && Number.isInteger(saved.correct) ? saved.correct : -1
  return part > 0 && total > 0 && correct >= 0 && correct <= total ? [{ part, correct, total }] : []
}

/** Why saved text or a file was not read. */
export type ReadProblem =
  /** Not progress at all: other text, another shape, a damaged file. */
  | 'not-progress'
  /** Saved by a newer version of the app than this one. */
  | 'newer-version'

export type ReadProgress = { ok: true; progress: Progress } | { ok: false; problem: ReadProblem }

/** The saved shape an app reads: its version and the steps that lead up to it. */
export interface SavedFormat {
  version: number
  upgrades: Upgrades
}

const TODAY: SavedFormat = { version: SAVED_VERSION, upgrades: UPGRADES }

/** Progress as the text that is saved. */
function serialiseProgress(progress: Progress): string {
  return JSON.stringify(savedObject(progress))
}

/**
 * Saved text back into progress, whichever version of the app saved it.
 * (`format` is for tests of the upgrade steps; the app never passes it.)
 */
export function parseProgress(text: string, format: SavedFormat = TODAY): ReadProgress {
  return readSaved(parseJson(text), format)
}

function savedObject(progress: Progress): Saved {
  const saved: Saved = { version: SAVED_VERSION }
  for (const field of Object.keys(progress) as Array<keyof Progress>) saved[field] = written(progress, field)
  return saved
}

/** One field of the progress as it is saved. */
function written<Field extends keyof Progress>(progress: Progress, field: Field): unknown {
  const write = WRITERS[field] as ((value: Progress[Field]) => unknown) | undefined
  return write ? write(progress[field]) : progress[field]
}

function readSaved(saved: unknown, format: SavedFormat): ReadProgress {
  if (!isRecord(saved)) return { ok: false, problem: 'not-progress' }
  const version = saved.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, problem: 'not-progress' }
  }
  if (version > format.version) return { ok: false, problem: 'newer-version' }

  let current = saved
  for (let from = version; from < format.version; from += 1) {
    current = format.upgrades[from]?.(current) ?? current
  }

  const progress = emptyProgress()
  for (const field of Object.keys(READERS) as Array<keyof Progress>) {
    assign(progress, field, READERS[field](current[field]))
  }
  return { ok: true, progress }
}

/** Puts a field into the progress. A field that may be absent, and is, is left out. */
function assign<Field extends keyof Progress>(progress: Progress, field: Field, value: Progress[Field]): void {
  if (value !== undefined) progress[field] = value
}

/** The name that marks a file as a progress file of this app. */
const APP_NAME = 'deutsch-tree'

export interface ProgressFile {
  /** A file name that says what the file is and the day it was made. */
  name: string
  text: string
}

/**
 * The progress as a file for the learner to keep: the saved object, headed
 * by the app's name, `about` (a sentence on what the file is, in the
 * learner's language: `strings.aboutProgressFile`), and the moment of the
 * export. Laid out so that a person can read it.
 */
export function exportProgress(progress: Progress, now: Date, about: string): ProgressFile {
  const { version, ...fields } = savedObject(progress)
  const file = { app: APP_NAME, about, exported: now.toISOString(), version, ...fields }
  // The day as the learner's own clock has it, which is what they will look for.
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-')
  return { name: `${APP_NAME}-progress-${day}.json`, text: `${readableJson(file)}\n` }
}

export type ImportedProgress =
  | {
      ok: true
      progress: Progress
      /** When the file was exported, if it says so. */
      exported: Date | null
    }
  | { ok: false; problem: ReadProblem }

/** The text of a progress file back into progress, whichever version of the app exported it. */
export function importProgress(text: string): ImportedProgress {
  const file = parseJson(text)
  if (!isRecord(file) || file.app !== APP_NAME) return { ok: false, problem: 'not-progress' }
  const read = readSaved(file, TODAY)
  if (!read.ok) return read
  const exported = typeof file.exported === 'string' ? new Date(file.exported) : null
  return { ...read, exported: exported && !Number.isNaN(exported.getTime()) ? exported : null }
}

/**
 * JSON with the first two levels on lines of their own and everything deeper
 * on one line: one line per topic, per exam, per whatever a field lists.
 */
function readableJson(value: unknown, depth = 0): string {
  const inner = '  '.repeat(depth + 1)
  const close = '  '.repeat(depth)
  if (depth < 2 && Array.isArray(value) && value.length > 0) {
    return `[\n${value.map((item) => inner + readableJson(item, depth + 1)).join(',\n')}\n${close}]`
  }
  if (depth < 2 && isRecord(value) && Object.keys(value).length > 0) {
    const lines = Object.entries(value).map(
      ([key, item]) => `${inner}${JSON.stringify(key)}: ${readableJson(item, depth + 1)}`,
    )
    return `{\n${lines.join(',\n')}\n${close}}`
  }
  return onOneLine(value)
}

function onOneLine(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(onOneLine).join(', ')}]`
  if (isRecord(value)) {
    const parts = Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}: ${onOneLine(item)}`)
    return parts.length > 0 ? `{ ${parts.join(', ')} }` : '{}'
  }
  return JSON.stringify(value) ?? 'null'
}

/**
 * A store on the given storage (the browser's `localStorage`). With `null`,
 * or with storage that refuses to work (some private windows), progress still
 * works but lasts only until the page is closed.
 */
export function createProgressStore(storage: KeyValueStorage | null): ProgressStore {
  const loaded = load(storage)
  let progress = loaded.progress
  const problem = loaded.problem
  const listeners = new Set<() => void>()
  let saveFailed = false

  return {
    problem,
    get: () => progress,
    saveFailed: () => saveFailed,
    update(change) {
      progress = change(progress)
      // Progress from a newer version is left alone in storage, and has its own notice (`problem`).
      if (!problem) saveFailed = !writeToStorage(storage, progress)
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/**
 * Writes the progress to storage. False when it could not be written: there
 * is no storage, or it is full or switched off. The progress then stays in
 * memory, and storage keeps what it held.
 *
 * When the whole progress does not fit, it is written without its oldest day
 * counts: one day fewer at each try, so that as few go as have to (spec
 * #233). The day counts are the one thing that may be left out, since they
 * only look back; "done", the review and everything else are written whole
 * or not at all. The progress in memory keeps every day until the page is
 * closed.
 */
function writeToStorage(storage: KeyValueStorage | null, progress: Progress): boolean {
  if (!storage) return false
  for (let dropped = 0; dropped <= progress.days.length; dropped += 1) {
    try {
      storage.setItem(STORAGE_KEY, serialiseProgress({ ...progress, days: progress.days.slice(dropped) }))
      return true
    } catch {
      // It did not fit: the next try leaves out one more of the oldest days.
    }
  }
  return false
}

function load(storage: KeyValueStorage | null): Pick<ProgressStore, 'problem'> & { progress: Progress } {
  try {
    const text = storage?.getItem(STORAGE_KEY)
    const read = text ? parseProgress(text) : undefined
    if (read?.ok) return { progress: read.progress, problem: null }
    if (read?.problem === 'newer-version') return { progress: emptyProgress(), problem: 'newer-version' }
    // Damaged text is of no use to the app, but it may be to a person. It is
    // kept beside the progress that is about to replace it.
    if (text) storage?.setItem(UNREADABLE_KEY, text)
  } catch {
    // Storage is switched off.
  }
  return { progress: emptyProgress(), problem: null }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function wholeNumber(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
