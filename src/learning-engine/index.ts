/**
 * Learning engine: the rules of learning as pure functions. No interface, no
 * storage, no clock. Whatever is random comes in as a `Random`, so a caller
 * (and a test) decides the dice.
 */
import { type ChoosableVoice, type Spoken, STARTING_VOICE } from '../content-model/audio.ts'
import {
  asLearned,
  type Example,
  type HearAndChooseQuestion,
  type HearAndTypeQuestion,
  type HearAWordQuestion,
  type HeardExample,
  type HeardSentenceQuestion,
  type HeardWord,
  type ItemTask,
  type Language,
  type Localised,
  MADE_QUESTION_TYPES,
  MADE_QUESTIONS,
  type MadeQuestion,
  type NodeStatus,
  type NodeSummary,
  type Question,
  type RichText,
  type SayItInGermanQuestion,
  SELF_MARKS,
  type SelfMark,
  type VocabularyWord,
  type WordClass,
  type WordForMeaningQuestion,
  type WordQuestion,
} from '../content-model/index.ts'

import { type ConversationRun, conversationEnded } from './conversation.ts'
import { drawAttempt, inDrawnOrder, type Random } from './draw.ts'
import { isRecord } from './record.ts'
// The review schedule (when a learned thing is asked again) is a file of its own.
import {
  answeredOutOfTurn,
  CHECKS_MISSED_TO_LOOK_AGAIN,
  type Day,
  isWeakPoint,
  LOOK_AGAIN_AT_ONE_WORD_IN,
  nodeCheckEnteringReview,
  olderNodeEnteringReview,
  REVIEW_SETTINGS,
  type Review,
  type ReviewKind,
  type ReviewResult,
  type ReviewSettings,
  reviewed,
} from './review.ts'

// The items of a conversation while they are answered are a file of their own too.
export * from './conversation.ts'
export * from './draw.ts'
export * from './review.ts'

/**
 * The questions of one round of a test, drawn from a node's pool.
 *
 * Two questions about the same word (a vocabulary node asks every word in
 * both directions) give each other away, so a round asks about a word
 * once, and takes the directions in turn: as many questions from German as
 * into German, or one more of either. Only a pool with fewer words than
 * `size` asks a word both ways. A pool without such questions is drawn as
 * `drawAttempt` draws it. Each question comes as `asAsked` asks it.
 */
export function drawQuestions(pool: readonly Question[], size: number, random: Random): Question[] {
  return chooseQuestions(pool, size, random).map((question) => asAsked(question, random))
}

/** Which questions of the pool a round asks, in which order: the draw of `drawQuestions`. */
function chooseQuestions(pool: readonly Question[], size: number, random: Random): Question[] {
  const about = new Map<string, Question[]>()
  for (const question of pool) {
    const subject = isAboutAWord(question) ? `word ${question.word}` : `question ${about.size}`
    about.set(subject, [...(about.get(subject) ?? []), question])
  }
  const subjects = drawAttempt([...about.values()], size, random)

  // Which of a word's questions comes first is drawn once; after that they take turns.
  let turn = subjects.some((questions) => questions.length > 1) ? Math.floor(random() * 2) : 0
  const drawn = subjects.map((questions) => {
    if (questions.length > 1) turn += 1
    return questions[turn % questions.length] as Question
  })
  if (drawn.length === size) return drawn

  const left = pool.filter((question) => !drawn.includes(question))
  return [...drawn, ...drawAttempt(left, size - drawn.length, random)]
}

/**
 * The practice task of the next attempt at an exam part. A task is always
 * taken whole, so an attempt is one task and not a draw of items. After a
 * task, the next attempt takes another one, so that a retry is not the text
 * the learner has just seen with its answers; a part with a single task gives
 * that task again. `last` is the task of the attempt before, if there was one.
 */
export function nextTask<T>(tasks: readonly T[], last: T | undefined, random: Random): T | undefined {
  const others = tasks.filter((task) => task !== last)
  return drawAttempt(others.length > 0 ? others : tasks, 1, random)[0]
}

/**
 * A question as one round (or one attempt at a practice task) asks it: what
 * the learner chooses from comes in an order drawn for it, so that a learner
 * cannot remember where
 * the right answer stood. The options of a multiple choice, gap fill,
 * vocabulary or listening question are drawn in any order; the partners of a matching
 * question in any order but that of the answer, so that it never arrives
 * solved. Answers name an option or partner, not its place, so the order
 * changes nothing in what is right. Other questions are asked as written:
 * yes or no, Richtig or Falsch, and the texts or speakers of an exam task
 * stand as on the exam's answer sheet.
 */
export function asAsked<Q extends Question>(question: Q, random: Random): Q {
  const q: Question = question
  switch (q.type) {
    case 'multiple-choice':
    case 'gap-fill':
      return { ...question, options: inDrawnOrder(q.options, random) }
    case 'meaning-of-word':
    case 'hear-a-word':
      return { ...question, options: inDrawnOrder(q.options, random) }
    case 'hear-and-choose':
      return { ...question, options: inDrawnOrder(q.options, random) }
    case 'matching': {
      const right = inDrawnOrder(q.right, random)
      // Moved on by one, an order of different partners is another order.
      return { ...question, right: sameList(q.answer, right) ? [...right.slice(1), ...right.slice(0, 1)] : right }
    }
    default:
      return question
  }
}

/** A task as one attempt asks it: its texts and its items as written, each item as `asAsked` asks it. */
export function taskAsAsked(task: ItemTask, random: Random): ItemTask {
  return { ...task, items: task.items.map((item) => asAsked(item, random)) }
}

/**
 * The pass mark of 90%: the smallest whole number that is at least 90% of
 * `attemptSize`. A practice task of an exam part is passed at it, counted
 * over the items of the task, so a task of up to nine items is passed only
 * with every item right; a score typed in is held to it too (`scorePasses`).
 * The test of a node with a pool has no pass mark: it is a round
 * (`startRound`), which ends when every question has been answered right.
 */
export function passMark(attemptSize: number): number {
  // Whole numbers only: 0.9 * 30 is a hair above 27 in floating point and would round up to 28.
  return Math.ceil((attemptSize * 9) / 10)
}

/**
 * What a learner gave for one question: the chosen option for multiple choice
 * and gap fill, true or false for a true/false question and for a
 * Richtig/Falsch or a Ja/Nein item of an exam task, the id of the chosen text
 * or speaker for an item that chooses among them, the typed text for a typed answer and
 * a typed gap fill, the German of the chosen meaning for a heard sentence and
 * the word of the chosen meaning for a heard word, the place of the picked
 * word for find the error, the
 * pieces placed so far (in their order) for word ordering, the partner chosen
 * for each item (null where none is chosen yet) for matching, the learner's
 * own mark (`SelfMark`) for "say it in German". A question type
 * with another kind of answer adds it here and gets a case in `checkAnswer`,
 * `rightAnswer` and `isAnswered`.
 */
export type Answer = string | boolean | number | Array<string | null>

export interface AnswerCheck {
  correct: boolean
  /** Why a right answer counts although it is not written exactly. Empty for an exact answer and for a wrong one. */
  notes: AnswerNote[]
  /** For a typed answer that is right: the accepted answer it stands for, written exactly. */
  accepted?: string
  /**
   * For a wrong answer to a vocabulary question that asks for the word: how
   * it is nearly the word. A round gives a second try for it. Absent for a
   * right answer, for a plain miss and for every other question.
   */
  nearMiss?: NearMiss
  /**
   * For a wrong answer to a "hear and type" question: the sentence that was
   * heard, word by word as it is written, each with whether what was typed
   * differs from it there. Absent for a right answer and for every other
   * question.
   */
  words?: ComparedWord[]
}

/** One word of a heard sentence, as it is written (with the comma or the mark that stands at it), compared with what was typed. */
export interface ComparedWord {
  text: string
  /** The learner did not type this word here: it is missing, or another word stands in its place. */
  differs: boolean
}

const wrong = (): AnswerCheck => ({ correct: false, notes: [] })

/** Is this answer right for this question? No answer is a wrong answer. */
export function checkAnswer(question: Question, answer: Answer | undefined): AnswerCheck {
  switch (question.type) {
    case 'multiple-choice':
    case 'gap-fill':
    case 'true-false':
    case 'richtig-falsch':
    case 'ja-nein':
    case 'which-text':
    case 'who-says':
    case 'find-error':
    case 'meaning-of-word':
    case 'hear-and-choose':
    case 'hear-a-word':
      return { correct: answer === question.answer, notes: [] }
    case 'typed-answer':
    case 'typed-gap-fill':
      return typeof answer === 'string' ? checkTyped(answer, question.answers) : wrong()
    case 'word-for-meaning':
      return typeof answer === 'string' ? checkWord(question, answer) : wrong()
    case 'hear-and-type':
      return typeof answer === 'string' ? checkHeardSentence(answer, question.prompt) : wrong()
    case 'say-it-in-german':
      // The learner's own mark is the check: the app reads no German here.
      return { correct: answer === ('had-it' satisfies SelfMark), notes: [] }
    case 'word-order':
      return { correct: question.answers.some((order) => sameList(order, answer)), notes: [] }
    case 'matching':
      return { correct: sameList(question.answer, answer), notes: [] }
  }
}

/**
 * The right answer to a question, as a result shows it. Where a question
 * accepts several answers, it is the first one listed.
 */
export function rightAnswer(question: Question): Answer {
  switch (question.type) {
    case 'multiple-choice':
    case 'gap-fill':
    case 'true-false':
    case 'richtig-falsch':
    case 'ja-nein':
    case 'which-text':
    case 'who-says':
    case 'find-error':
    case 'matching':
    case 'meaning-of-word':
    case 'hear-and-choose':
    case 'hear-a-word':
      return question.answer
    case 'hear-and-type':
    case 'say-it-in-german':
      // The German sentence itself.
      return question.prompt
    case 'typed-answer':
    case 'typed-gap-fill':
    case 'word-for-meaning':
      // The content model guarantees at least one accepted answer.
      return question.answers[0] ?? ''
    case 'word-order':
      return question.answers[0] ?? []
  }
}

/** How many meanings a `meaning-of-word` question offers, the right one among them, where the node has that many. */
const MEANINGS_OFFERED = 4

/**
 * The pool of a vocabulary node, made from its words: every word is asked in
 * both directions. The same words always give the same pool, so the pool that
 * was reviewed is the pool a learner is asked.
 *
 * From German (`meaning-of-word`) the learner reads the word as it is learned
 * and chooses its meaning among the meanings of other words of the node:
 * words of the same class before others, never a word that either of the
 * two names in `tooCloseTo`, and never a meaning that reads, in any language,
 * like one already offered (the case and the spaces aside).
 *
 * Into German (`word-for-meaning`) the learner reads the meaning and types
 * the word as it is learned: a noun with its article, a noun that takes none
 * ("Deutschland") bare. The accepted answers are that form and what the word
 * lists under `alsoAccepted`, so a noun without its article, with another
 * one, or with one it does not take, is a wrong answer.
 *
 * A question into German also says what a near miss of its word is
 * (`NearMiss`): it holds the word's class, its sibling words and the other
 * words of the node that one letter turns it into.
 *
 * The reason of both questions is the word with its meaning and its example
 * sentence. Both carry the recording of the word, where the word has one,
 * so that the feedback can play it (`germanToPlay`).
 *
 * The meanings stand in an order fixed by the words, with the right one
 * mostly last. No one sees that order: a test draws one for each attempt
 * (`asAsked`) and the review sheet mixes them by themselves alone. It stays
 * because the review records of the published nodes are of the pool in it.
 */
export function vocabularyPool(words: ReadonlyArray<VocabularyWord & { audio?: Spoken }>): Question[] {
  const ids = questionIds(words)
  return words.flatMap((word, index): Question[] => {
    const id = ids[index] ?? ''
    const heard = word.audio ? { audio: word.audio } : {}
    const meaning: Localised = { ...word.meaning, de: word.definition }
    const learned = asLearned(word)
    const explanation: Localised<RichText> = {
      en: [{ de: learned }, `: ${word.meaning.en}. `, { de: word.example.de }],
      fa: [{ de: learned }, `: ${word.meaning.fa}. `, { de: word.example.de }],
      de: [{ de: `${learned}: ${word.definition}. ${word.example.de}` }],
    }
    return [
      {
        id: `${id}-meaning`,
        type: 'meaning-of-word',
        word: word.word,
        prompt: learned,
        options: mixed([word, ...wrongOptions(word, words)], word.word).map((option) => ({
          word: option.word,
          meaning: { ...option.meaning, de: option.definition },
        })),
        answer: word.word,
        explanation,
        ...heard,
      },
      {
        id: `${id}-word`,
        type: 'word-for-meaning',
        word: word.word,
        prompt: meaning,
        answers: answersTo(word),
        explanation,
        ...heard,
        class: word.class,
        siblings: words
          .filter((other) => other.word !== word.word && tooClose(word, other))
          .map((sibling) => ({ class: sibling.class, answers: answersTo(sibling) })),
        lookalikes: words
          .filter((other) => other.word !== word.word)
          .flatMap(answersTo)
          .filter((other) => answersTo(word).some((answer) => looksLike(other, answer))),
      },
    ]
  })
}

/** What is right when a word is asked for: the word as it is learned, then what it also accepts. */
function answersTo(word: VocabularyWord): string[] {
  return [asLearned(word), ...word.alsoAccepted]
}

/** Whether two words of a node are too close, whichever of the two says so: they are sibling words. */
function tooClose(word: VocabularyWord, other: VocabularyWord): boolean {
  return word.tooCloseTo.includes(other.word) || other.tooCloseTo.includes(word.word)
}

/** The words whose meanings are offered beside the meaning of `word`: the same every time. */
function wrongOptions(word: VocabularyWord, words: readonly VocabularyWord[]): VocabularyWord[] {
  const others = mixed(
    words.filter((other) => other.word !== word.word && !tooClose(word, other)),
    word.word,
  )
  const sameClass = others.filter((other) => other.class === word.class)
  const otherClass = others.filter((other) => other.class !== word.class)
  return offeredBeside(word, [...sameClass, ...otherClass], shownMeanings)
}

/**
 * The wrong options offered beside the right one: the first of `others`, in
 * their order, whose meanings read like none already offered, in any
 * language. `reads` gives how the meaning of an option reads in each
 * language (`asRead`). Fewer than three when `others` has no more.
 */
function offeredBeside<T>(right: T, others: readonly T[], reads: (option: T) => string[]): T[] {
  const shown = new Set(reads(right))
  const offered: T[] = []
  for (const other of others) {
    if (offered.length === MEANINGS_OFFERED - 1) break
    const meanings = reads(other)
    if (meanings.some((meaning) => shown.has(meaning))) continue
    for (const meaning of meanings) shown.add(meaning)
    offered.push(other)
  }
  return offered
}

/** How the meaning of a word reads as an option in each language, the case and the spaces aside. */
function shownMeanings(word: VocabularyWord): string[] {
  return asRead([word.meaning.en, word.meaning.fa, word.definition])
}

/** How texts read, one per language, the case and the spaces aside. Two that read alike are never offered together. */
function asRead(texts: readonly string[]): string[] {
  return texts.map((text, language) => `${language}:${text.trim().replace(/\s+/g, ' ').toLowerCase()}`)
}

/**
 * The words in an order that looks random and is always the same for the
 * same `seed`. Adding a word to a node moves no other word in it.
 */
function mixed(words: readonly VocabularyWord[], seed: string): VocabularyWord[] {
  return mixedBy(words, seed, (word) => word.word)
}

/** `mixed` for anything with a name: an order that follows from the seed and the names alone. */
function mixedBy<T>(items: readonly T[], seed: string, nameOf: (item: T) => string): T[] {
  const rank = (item: T) => fingerprint(`${seed}\u0000${nameOf(item)}`)
  return [...items].sort((a, b) => rank(a) - rank(b) || (nameOf(a) < nameOf(b) ? -1 : 1))
}

/** A number that depends on every letter of the text (FNV-1a, with a last stir so that near texts land far apart). */
function fingerprint(text: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193)
  }
  hash ^= hash >>> 15
  hash = Math.imul(hash, 0x2c1b3c6d)
  return (hash ^ (hash >>> 12)) >>> 0
}

/**
 * The start of the question ids of each word: a short code made from the
 * word, the same every time and for every place of the word in its node. It
 * is a code and not the word because an id is shown: in the address of the
 * "report a problem" link of a question that asks for the word, and on the
 * sheet of the reviewer who answers the pool without its key.
 */
function questionIds(words: readonly VocabularyWord[]): string[] {
  const code = (text: string) => `w${fingerprint(text).toString(36).padStart(7, '0')}`
  const taken = new Set<string>()
  return words.map((word) => {
    let id = code(word.word)
    for (let again = 1; taken.has(id); again += 1) id = code(`${word.word}\u0000${again}`)
    taken.add(id)
    return id
  })
}

// ---------------------------------------------------------------------------
// Made questions: listening questions made from the examples and words of a node
// ---------------------------------------------------------------------------

/**
 * The "hear and choose the meaning" questions of a node, made from its
 * examples: one for each example that has three other meanings to stand
 * beside its own. The learner hears the example and chooses its meaning
 * among those four.
 *
 * The other three are examples of the same node, the same every time. Two
 * meanings that read alike in a language (the case and the spaces aside) are
 * never offered together: the rule that the pool of a vocabulary node has
 * for the meanings of words. So a question always has one right answer, and
 * an example without three such other meanings gets no question. A sentence
 * that stands twice among the examples is one sentence.
 *
 * Nothing is recorded for them: each plays the recording of its example. The
 * same examples always give the same questions.
 */
export function hearAndChooseQuestions(examples: readonly HeardExample[]): HearAndChooseQuestion[] {
  const sentences = differentSentences(examples)
  return sentences.flatMap((example): HearAndChooseQuestion[] => {
    const others = offeredBeside(
      example,
      mixedBy(
        sentences.filter((other) => other !== example),
        example.de,
        (other) => other.de,
      ),
      (option) => asRead([option.en, option.fa]),
    )
    if (others.length < MEANINGS_OFFERED - 1) return []
    const sentence = sentenceCode(example.de)
    return [
      {
        id: `${sentence}-heard`,
        type: 'hear-and-choose',
        sentence,
        prompt: example.de,
        audio: example.audio,
        options: mixedBy([example, ...others], example.de, (option) => option.de).map(
          ({ de, en, fa }): Example => ({ de, en, fa }),
        ),
        answer: example.de,
        // A result quotes it; the feedback says both already.
        explanation: sentenceWithMeaning(example),
      },
    ]
  })
}

/** The examples that are different German sentences: a sentence that stands twice among them is one sentence. */
function differentSentences<E extends Example>(examples: readonly E[]): E[] {
  return examples.filter((example, index) => examples.findIndex((other) => sameSentence(other, example)) === index)
}

/** The reason of a question made from an example: the sentence with its meaning, as search shows an example. Simple German has the sentence alone. */
function sentenceWithMeaning(example: Example): Localised<RichText> {
  return {
    en: [{ de: example.de }, ` – ${example.en}`],
    fa: [{ de: example.de }, ` – ${example.fa}`],
    de: [{ de: example.de }],
  }
}

/** A heard sentence of more words than this is too long to keep in mind and type. */
const WORDS_TO_HEAR_AND_TYPE = 8

/**
 * The "hear and type" questions of a node, made from its examples: one for
 * each example of eight words at most. The learner hears the example and
 * types it (`checkAnswer` says what counts as the same sentence). A longer
 * sentence gets none: it is too much to keep in mind while typing. Neither
 * does a sentence with a number written in digits ("2 Euro", "um 18.30
 * Uhr"): the number is heard as a word, and nobody can tell how the
 * sentence writes it. A sentence that stands twice among the examples is
 * one sentence.
 *
 * Nothing is recorded for them: each plays the recording of its example.
 */
export function hearAndTypeQuestions(examples: readonly HeardExample[]): HearAndTypeQuestion[] {
  return differentSentences(examples)
    .filter((example) => heardWords(example.de).filter((word) => word !== '').length <= WORDS_TO_HEAR_AND_TYPE)
    .filter((example) => !/\p{N}/u.test(example.de))
    .map((example): HearAndTypeQuestion => {
      const sentence = sentenceCode(example.de)
      return {
        id: `${sentence}-typed`,
        type: 'hear-and-type',
        sentence,
        prompt: example.de,
        audio: example.audio,
        explanation: sentenceWithMeaning(example),
      }
    })
}

/**
 * The "say it in German" questions of a node, made from its examples: one
 * for each. The learner reads the translation of the example, says or types
 * the German, opens the German sentence and marks how close they were. The
 * translation is there in English and in Persian; simple German has none,
 * and a learner who reads in German is not asked (`askable`).
 */
export function sayItInGermanQuestions(examples: readonly HeardExample[]): SayItInGermanQuestion[] {
  return differentSentences(examples).map(
    (example): SayItInGermanQuestion => ({
      id: `${sentenceCode(example.de)}-said`,
      type: 'say-it-in-german',
      prompt: example.de,
      meaning: { en: example.en, fa: example.fa },
      audio: example.audio,
      explanation: sentenceWithMeaning(example),
    }),
  )
}

/**
 * The made questions of a conversation, made from its lines as those of a
 * grammar node are made from its examples (spec #248): one "hear and
 * choose" per line, whose four meanings are those of this line and of three
 * other lines of the conversation, never two that read alike; one "hear and
 * type" per line of eight words at most; and one "say it in German" per
 * line. `lines` are the lines in their order, each with its recording.
 *
 * Each question names its line (`line`, from 0), and plays the recording of
 * that line: a line is said in its speaker's voice only, so the question is
 * heard in that voice whatever voice the learner chose. A line that stands
 * twice in the conversation is one sentence, asked as the first of the two.
 *
 * No round asks them: they are for the node check of the conversation
 * (`SessionSource.conversation`).
 */
export function conversationQuestions(lines: readonly HeardExample[]): MadeQuestion[] {
  const made: MadeQuestion[] = [
    ...hearAndChooseQuestions(lines),
    ...hearAndTypeQuestions(lines),
    ...sayItInGermanQuestions(lines),
  ]
  // A question's prompt is the German of the line it was made from, as the line writes it.
  return made.map((question) => ({ ...question, line: lines.findIndex((line) => line.de === question.prompt) }))
}

/** Whether the learner marks the answer to this question themselves, so that there is nothing for the app to check. */
export function isMarkedByLearner(question: Question): question is SayItInGermanQuestion {
  return question.type === 'say-it-in-german'
}

/** Whether two examples are the same German sentence, the case and the spaces aside. */
function sameSentence(one: Example, other: Example): boolean {
  return asRead([one.de])[0] === asRead([other.de])[0]
}

/**
 * The name of a sentence in the count of sentences understood by ear: a
 * short code made from the German sentence, the same wherever it stands.
 */
function sentenceCode(sentence: string): string {
  return `s${fingerprint(asRead([sentence])[0] ?? sentence)
    .toString(36)
    .padStart(7, '0')}`
}

/**
 * The "hear a word" questions of a vocabulary node, made from its words: one
 * for each word. The learner hears the word as it is learned, a noun with
 * its article, and chooses its meaning. Each is the question of the node's
 * pool that asks what the word means (`vocabularyPool`), heard and not read:
 * the same meanings to choose from, so the same choice of wrong options, and
 * the German definitions for a learner who reads in German. It plays the
 * recording of the word.
 */
export function hearAWordQuestions(words: readonly HeardWord[]): HearAWordQuestion[] {
  return vocabularyPool(words).flatMap((question): HearAWordQuestion[] => {
    if (question.type !== 'meaning-of-word' || !question.audio) return []
    const { audio } = question
    return [{ ...question, id: question.id.replace(/-meaning$/, '-heard'), type: 'hear-a-word', audio }]
  })
}

/**
 * Whether a question is a made one: of a node's practice file, and of no
 * pool. Its type says so, and `MADE_QUESTIONS` says what else there is to
 * know about each made type: the functions below read it.
 */
export function isMade(question: Question): question is MadeQuestion {
  return question.type in MADE_QUESTIONS
}

/**
 * Whether a question plays a recording and shows no German until it is
 * answered: a listening question. With listening switched off, none of them
 * is asked.
 */
export function isHeardQuestion(question: Question): boolean {
  return isMade(question) && MADE_QUESTIONS[question.type].heard
}

/** Whether a made question was made from an example of its node, and so has the sentence and its meaning for a reason. */
export function isMadeFromExample(question: Question): boolean {
  return isMade(question) && MADE_QUESTIONS[question.type].madeFrom === 'example'
}

/** Whether the right answer to a question is the German sentence it was made from, typed or said. */
export function isAnsweredByTheSentence(question: Question): boolean {
  return isMade(question) && MADE_QUESTIONS[question.type].answerIs === 'sentence'
}

/** Whether a question has the learner hear a sentence: right at the first try, that sentence is understood by ear. */
function isHeardSentence(question: Question): question is HeardSentenceQuestion {
  return isMade(question) && MADE_QUESTIONS[question.type].sentenceByEar
}

/**
 * Whether a question is about one word of a vocabulary node, read or heard:
 * an answer to it counts for that word, and a round asks about a word once.
 */
export function isAboutAWord(question: Question): question is WordQuestion {
  return question.type === 'meaning-of-word' || question.type === 'word-for-meaning' || question.type === 'hear-a-word'
}

/**
 * What the feedback to a question can play: the German the question is
 * about, with its recording. For a made question that is the sentence or
 * the word that was heard or opened; for a written question about a word,
 * the word as it is learned. Undefined for a question with no recording: a
 * written question of a grammar or phrases node, an item of an exam task,
 * and a word that has none.
 */
export function germanToPlay(question: Question): { audio: Spoken; german: string } | undefined {
  switch (question.type) {
    case 'hear-and-choose':
    case 'hear-a-word':
    case 'hear-and-type':
    case 'say-it-in-german':
      return { audio: question.audio, german: question.prompt }
    case 'meaning-of-word':
      return question.audio && { audio: question.audio, german: question.prompt }
    case 'word-for-meaning':
      return question.audio && { audio: question.audio, german: question.answers[0] ?? '' }
    case 'multiple-choice':
    case 'gap-fill':
    case 'true-false':
    case 'richtig-falsch':
    case 'ja-nein':
    case 'which-text':
    case 'who-says':
    case 'find-error':
    case 'typed-answer':
    case 'typed-gap-fill':
    case 'word-order':
    case 'matching':
      return undefined
  }
}

/**
 * The made questions among `made` that a round of a node asks: a sentence or
 * a word to hear and choose the meaning of. The others (hear and type, say
 * it in German) are for the checks of the node. A round with none of these
 * asks nothing by ear, and has no use for the switch.
 */
export function askedInARound(made: readonly MadeQuestion[]): MadeQuestion[] {
  return made.filter((question) => MADE_QUESTIONS[question.type].askedIn === 'round')
}

/** How a learner can be asked at the moment. */
export interface Asking {
  /** The listening questions are switched on: the learner has sound, and a place to hear it. */
  listening: boolean
  /** The language of the page. */
  language: Language
}

/**
 * The questions among `questions` that can be asked as things stand: with
 * listening switched off, none that plays a recording; in simple German,
 * none that needs a translation. A written question can always be asked.
 * Give a round or a session the made questions that this lets through.
 */
export function askable<Q extends Question>(questions: readonly Q[], asking: Asking): Q[] {
  return questions.filter((question) => !isMade(question) || canBeAskedNow(question.type, asking))
}

/**
 * Whether a made question of this type can be asked as things stand: the
 * rule of `askable`, for a type. A type that plays a recording is not asked
 * with listening switched off. A type that shows the translation of a
 * sentence is not asked in simple German, which has none. (A word is asked:
 * its meaning in German is its definition. And a sentence can be heard and
 * typed: that needs no translation.)
 */
function canBeAskedNow(type: MadeQuestion['type'], asking: Asking): boolean {
  const { heard, translated } = MADE_QUESTIONS[type]
  return (asking.listening || !heard) && (asking.language !== 'de' || !translated)
}

/**
 * Has the learner given a whole answer, so that the test may move on? An
 * answer that is built in steps is not whole until its last step.
 */
export function isAnswered(question: Question, answer: Answer | undefined): boolean {
  switch (question.type) {
    case 'multiple-choice':
    case 'gap-fill':
    case 'true-false':
    case 'richtig-falsch':
    case 'ja-nein':
    case 'which-text':
    case 'who-says':
    case 'find-error':
    case 'typed-answer':
    case 'typed-gap-fill':
    case 'meaning-of-word':
    case 'word-for-meaning':
    case 'hear-and-choose':
    case 'hear-a-word':
    case 'hear-and-type':
      return answer !== undefined
    case 'say-it-in-german':
      // What the learner said or typed is no answer: their mark is.
      return (SELF_MARKS as readonly unknown[]).includes(answer)
    case 'word-order':
      return Array.isArray(answer) && answer.length === question.pieces.length
    case 'matching':
      return Array.isArray(answer) && question.left.every((_, index) => typeof answer[index] === 'string')
  }
}

/** Is `answer` a list with exactly the items of `list`, in the same order? */
function sameList(list: readonly unknown[], answer: Answer | undefined): boolean {
  return Array.isArray(answer) && answer.length === list.length && list.every((item, index) => item === answer[index])
}

/**
 * A slip in a typed answer that is accepted, and said to the learner:
 * "umlaut-substitute" for ae, oe, ue or ss written in place of ä, ö, ü or ß,
 * "capitalisation" for a capital or a small letter in the wrong place.
 */
export type AnswerNote = 'umlaut-substitute' | 'capitalisation'

/**
 * Compares typed text with the accepted answers of a question. Any question
 * whose answer is typed uses this, whatever it asks for.
 *
 * Spaces at the ends and doubled spaces are ignored, and so are the marks
 * that end a sentence (. ! ?) after the last word, and "…" is the same as
 * three full stops. An answer that then
 * differs from an accepted one only by the slips of `AnswerNote` is right,
 * and `notes` names those slips. Nothing else is forgiven: a missing word
 * (an article, say) or a missing letter is a wrong answer.
 *
 * Among several accepted answers, the one that needs the fewest notes counts.
 */
export function checkTyped(typed: string, accepted: readonly string[]): AnswerCheck {
  const given = spaced(typed)
  if (given === '') return wrong()
  for (const slips of SLIPS) {
    const found = accepted.find((answer) => sameBut(slips, given, spaced(answer)))
    if (found !== undefined) return { correct: true, notes: [...slips], accepted: found }
  }
  return wrong()
}

/** The slips an answer may be accepted with, from none to all. */
const SLIPS: AnswerNote[][] = [[], ['umlaut-substitute'], ['capitalisation'], ['umlaut-substitute', 'capitalisation']]

/** Whether `typed` is `exact` once the given slips are set aside. */
function sameBut(slips: AnswerNote[], typed: string, exact: string): boolean {
  if (slips.includes('capitalisation')) return sameBut(without(slips, 'capitalisation'), small(typed), small(exact))
  return slips.includes('umlaut-substitute') ? standsFor(typed, exact) : typed === exact
}

function without(slips: AnswerNote[], slip: AnswerNote): AnswerNote[] {
  return slips.filter((other) => other !== slip)
}

function small(text: string): string {
  return text.toLocaleLowerCase('de')
}

/** What may be typed in place of a letter that many keyboards lack. */
const SUBSTITUTES: Record<string, string[] | undefined> = {
  ä: ['ae'],
  ö: ['oe'],
  ü: ['ue'],
  ß: ['ss'],
  Ä: ['Ae', 'AE'],
  Ö: ['Oe', 'OE'],
  Ü: ['Ue', 'UE'],
  ẞ: ['SS'],
}

/**
 * Whether `typed` is `exact` with a substitute at some or all of the places
 * where `exact` has ä, ö, ü or ß. Only that way round: an umlaut typed where
 * the answer has "ae" is a wrong answer.
 */
function standsFor(typed: string, exact: string): boolean {
  let place = 0
  for (const letter of exact) {
    const written = [letter, ...(SUBSTITUTES[letter] ?? [])].find((spelling) => typed.startsWith(spelling, place))
    if (written === undefined) return false
    place += written.length
  }
  return place === typed.length
}

/**
 * Text without spaces at its ends, with one space wherever it has several,
 * and without the full stops, exclamation marks and question marks after its
 * last word. Never worth a note. A question mark goes too: the words and
 * their order are what a typed answer tests, and they show a question
 * without it. A mark inside the text (a comma, a full stop between words)
 * stays and must be typed. The ellipsis character "…" counts as three full
 * stops, since few keyboards have it.
 */
function spaced(text: string): string {
  return text
    .normalize('NFC')
    .replaceAll('…', '...')
    .replace(/[\s.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Compares what was typed with the sentence that was heard ("hear and
 * type"). What counts is the words in their order. Capitals are not
 * required, and neither are the marks around a word: a comma, the mark that
 * ends the sentence, quotation marks, a dash that stands alone. A mark
 * inside a word (an apostrophe, a hyphen) is part of the word. An umlaut or
 * ß written with its substitute is accepted with the note of every typed
 * answer. Nothing else is forgiven: a wrong letter is a different word.
 *
 * A wrong answer gets `words`: the sentence word by word, each with whether
 * the learner typed it where it belongs. The words that were typed are laid
 * along the sentence so that as many as possible fit, so a word left out, or
 * one too many, does not mark every word after it.
 */
function checkHeardSentence(typed: string, sentence: string): AnswerCheck {
  const written = sentence.normalize('NFC').trim().split(/\s+/)
  const heard = heardWords(sentence)
  const given = heardWords(typed).filter((word) => word !== '')
  if (given.length === 0) return wrong()
  const said = heard.flatMap((word, place) => (word === '' ? [] : [{ word, place }]))
  const same = (i: number, j: number) => sameHeardWord(given[j] ?? '', said[i]?.word ?? '')

  // fits[i][j]: how many of the sentence's words from i on are found, in their order, in what was typed from j on.
  const fits = Array.from({ length: said.length + 1 }, () => new Array<number>(given.length + 1).fill(0))
  const fitsFrom = (i: number, j: number) => fits[i]?.[j] ?? 0
  for (let i = said.length - 1; i >= 0; i -= 1) {
    const row = fits[i] ?? []
    for (let j = given.length - 1; j >= 0; j -= 1) {
      row[j] = same(i, j) ? fitsFrom(i + 1, j + 1) + 1 : Math.max(fitsFrom(i + 1, j), fitsFrom(i, j + 1))
    }
  }
  const found = new Set<number>()
  let substituted = false
  for (let i = 0, j = 0; i < said.length && j < given.length; ) {
    if (same(i, j)) {
      found.add(said[i]?.place ?? -1)
      substituted ||= given[j] !== said[i]?.word
      i += 1
      j += 1
    } else if (fitsFrom(i + 1, j) >= fitsFrom(i, j + 1)) i += 1
    else j += 1
  }

  if (found.size === said.length && given.length === said.length) {
    return substituted
      ? { correct: true, notes: ['umlaut-substitute'], accepted: sentence }
      : { correct: true, notes: [] }
  }
  return {
    correct: false,
    notes: [],
    words: written.map((text, place) => ({ text, differs: heard[place] !== '' && !found.has(place) })),
  }
}

/**
 * The words of a sentence as they are heard: each in small letters, without
 * the marks before and after it. A mark that stands alone is the empty word
 * `''`, so that the places stay those of the written sentence.
 */
function heardWords(sentence: string): string[] {
  const text = sentence.normalize('NFC').trim()
  if (text === '') return []
  return text
    .split(/\s+/)
    .map((word) => small(word.replaceAll('’', "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')))
}

/** Whether a typed word is this word of the sentence, written out or with a substitute for ä, ö, ü or ß. */
function sameHeardWord(typed: string, heard: string): boolean {
  return typed === heard || standsFor(typed, heard)
}

// ---------------------------------------------------------------------------
// Near misses: a typed word that is the right word with a small fault
// ---------------------------------------------------------------------------

/**
 * How a wrong answer to a vocabulary question that asks for the word is
 * nearly that word. Each kind has its hint:
 *   - "article": the word, with another article or with none ("check the article");
 *   - "letter": one letter added, missing or changed, or two neighbouring letters swapped;
 *   - "sibling": a sibling word was typed. `word` is that sibling, written
 *     exactly as it is accepted, and `class` its kind, so that the hint can
 *     name what was typed and what is asked.
 * Only such a question has near misses: in a grammar or phrases question one
 * letter is often the whole point (*den* or *dem*).
 */
export type NearMiss = { kind: 'article' } | { kind: 'letter' } | { kind: 'sibling'; word: string; class: WordClass }

/** One wrong letter is a typing slip only in a word of this many letters or more. */
const LETTERS_FOR_A_SLIP = 5

/**
 * Checks what was typed for a word that a vocabulary question asks for. It
 * is right as any typed answer is (`checkTyped`, with its notes). When it is
 * wrong, the check says whether it is a near miss, and of which kind.
 */
function checkWord(question: WordForMeaningQuestion, typed: string): AnswerCheck {
  const check = checkTyped(typed, question.answers)
  const nearMiss = check.correct ? undefined : nearMissOf(question, spaced(typed))
  return nearMiss ? { ...check, nearMiss } : check
}

/**
 * The near miss that `given` is of the word asked for, if it is one. The
 * word itself with a wrong article comes first (*die See* typed for *der
 * See* is the article, also where the two are siblings), then a sibling
 * word, then a slip of one letter.
 */
function nearMissOf(question: WordForMeaningQuestion, given: string): NearMiss | undefined {
  if (given === '') return undefined
  if (question.class === 'noun' && question.answers.some((answer) => sameWord(given, answer))) {
    return { kind: 'article' }
  }
  for (const sibling of question.siblings) {
    const typed = sibling.answers.find((answer) => sameWord(given, answer))
    if (typed !== undefined) return { kind: 'sibling', word: typed, class: sibling.class }
  }
  const typed = folded(given)
  const isAnotherWord = question.lookalikes.some((other) => bare(folded(other)) === bare(typed))
  const isSlip = question.answers.some(
    (answer) => lettersIn(bare(answer)) >= LETTERS_FOR_A_SLIP && withinOneLetter(typed, folded(answer)),
  )
  return isSlip && !isAnotherWord ? { kind: 'letter' } : undefined
}

/**
 * Whether `typed` is the word of `answer`, whatever stands before each of
 * them: another article, or none. The slips of any typed answer are set
 * aside as `checkTyped` sets them aside.
 */
function sameWord(typed: string, answer: string): boolean {
  return checkTyped(bare(typed), [bare(answer)]).correct
}

/** What may stand before a word and is not the word: an article in any of its forms, or what a reflexive verb is learned with. */
const BEFORE_THE_WORD = /^(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|sich etwas|sich) /i

/** A word as it is learned without what stands before it: "Tisch" for "der Tisch", "freuen" for "sich freuen". */
function bare(learned: string): string {
  return learned.replace(BEFORE_THE_WORD, '')
}

/** Text with the slips of a typed answer taken out of it: in small letters, with ae, oe, ue and ss for ä, ö, ü and ß. */
function folded(text: string): string {
  return small(spaced(text)).replace(/[äöüß]/g, (letter) => SUBSTITUTES[letter]?.[0] ?? letter)
}

function lettersIn(text: string): number {
  return text.match(/\p{L}/gu)?.length ?? 0
}

/**
 * Whether one of two words of a node could be typed for the other by a slip
 * of one letter, with or without what stands before each.
 */
function looksLike(other: string, answer: string): boolean {
  const forms = (text: string) => [folded(text), bare(folded(text))]
  return forms(other).some((one) => forms(answer).some((two) => withinOneLetter(one, two)))
}

/**
 * Whether `typed` is `exact` with at most one letter added, missing or
 * changed, or with two neighbouring letters swapped.
 */
function withinOneLetter(typed: string, exact: string): boolean {
  let same = 0
  while (same < typed.length && same < exact.length && typed[same] === exact[same]) same += 1
  const swapped = typed[same] === exact[same + 1] && typed[same + 1] === exact[same]
  return (
    typed.slice(same) === exact.slice(same) ||
    typed.slice(same + 1) === exact.slice(same + 1) ||
    typed.slice(same + 1) === exact.slice(same) ||
    typed.slice(same) === exact.slice(same + 1) ||
    (swapped && typed.slice(same + 2) === exact.slice(same + 2))
  )
}

export interface AttemptResult {
  /** How many questions the attempt had. */
  total: number
  /** How many were answered right. */
  correct: number
  /** How many had to be right to pass. */
  passMark: number
  passed: boolean
  /** Every question of the attempt, in order, with what was answered and how it was checked. */
  questions: AnsweredQuestion[]
}

/** One question of a finished attempt. An answer accepted with a note is `correct` and has `notes`. */
export interface AnsweredQuestion extends AnswerCheck {
  question: Question
  answer: Answer | undefined
}

/**
 * Scores a set of questions answered as a whole and checked at the end: the
 * practice task of an exam part, `scoreAttempt(task.items, answers)`, which
 * gives the result per item. `answers` runs parallel to `questions`: the
 * answer to the third question is the third answer. A missing answer is a
 * wrong one. A mock exam adds up `correct` over its parts and leaves
 * `passMark` and `passed`, which are the rule of an exam-part node, aside.
 * (The test of a node with a pool is not scored like this: it is a `Round`.)
 */
export function scoreAttempt(questions: readonly Question[], answers: readonly (Answer | undefined)[]): AttemptResult {
  const checked = questions.map((question, index) => {
    const answer = answers[index]
    return { question, answer, ...checkAnswer(question, answer) }
  })
  const correct = checked.filter((item) => item.correct).length
  const mark = passMark(questions.length)
  const passed = questions.length > 0 && correct >= mark
  return { total: questions.length, correct, passMark: mark, passed, questions: checked }
}

/** What a learner has done with one node. */
export interface NodeProgress {
  /**
   * A round of the node ended, or its practice task or an entered score
   * passed. Nothing but un-marking clears it: a failed task or a low score
   * leaves a done node done.
   */
  done: boolean
  /**
   * How many tests of this node were finished: rounds that ended, practice
   * tasks checked (passed or not), and scores entered.
   */
  attempts: number
  /**
   * The scores out of 100 that the learner typed in for this node, oldest
   * first. Only a node scored outside the app has them (a writing or speaking
   * exam part, graded by an AI assistant). Absent means: no score yet.
   */
  scores?: number[]
}

/**
 * Everything a learner has done, by node identifier. A node that was never
 * tested has no entry. The progress store saves this; the functions below are
 * the only place that decides how it changes.
 */
export interface Progress {
  nodes: Record<string, NodeProgress>
  /**
   * The module scores the learner recorded for official mock exams, by exam
   * identifier. An exam with nothing recorded has no entry.
   */
  officialExams: Record<string, ModuleScores>
  /**
   * Every module of an original mock exam that the learner finished, oldest
   * first. A result is never changed or replaced: this is the history.
   */
  mockExams: MockModuleResult[]
  /**
   * The voice the learner chose for everything one person says (examples,
   * words, phrases, mistakes). A dialogue keeps its speakers' voices. It is
   * kept with the progress so that an export carries it to another device.
   */
  voice: ChoosableVoice
  /**
   * What the learner has in review, by node identifier: the saved misses,
   * the words of the done vocabulary nodes and the node checks of the done
   * grammar and phrases nodes. A node with nothing in review has no entry.
   * See `NodeReview`.
   */
  review: Record<string, NodeReview>
  /**
   * The sentences the learner has understood by ear: each sentence that was
   * heard and answered right at the first try, by its code
   * (`HearAndChooseQuestion.sentence`), once, in the order in which they
   * were first understood. `sentencesUnderstoodByEar` is their number.
   */
  heard: string[]
  /**
   * The last day on which nodes done before review existed entered review,
   * and how many did that day: a few enter a day (`olderNodesEntering`).
   * Absent until the first one has entered. It is a count for the schedule,
   * not something the learner did.
   */
  olderNodes?: { day: Day; entered: number }
  /**
   * What the learner did on each of the last days (`DAYS_KEPT`), oldest
   * first: the questions answered and the nodes made done. A day on which
   * nothing was done has no entry. `lastDays` reads it for the progress
   * page. It is a record of work, never a streak or a goal.
   */
  days: DayWork[]
}

/** What the learner did on one day. */
export interface DayWork {
  day: Day
  /**
   * The questions answered: those of every round that ended, every answer
   * of a session of today's practice and of practice of the weak points,
   * and the items of a practice task and of a Lesen or Hören module of a
   * mock exam. A question that came back counts once.
   */
  questions: number
  /** The nodes that became done on the day. */
  nodes: number
}

/** For how many days the day counts are kept (spec #233). */
export const DAYS_KEPT = 60

export function emptyProgress(): Progress {
  return { nodes: {}, officialExams: {}, mockExams: [], voice: STARTING_VOICE, review: {}, heard: [], days: [] }
}

/**
 * The progress with `work` added to what was done on `day`. Only the last
 * `DAYS_KEPT` days are kept, counted back from the latest day there is: a
 * day before them is dropped. Work of nothing changes nothing.
 */
function countedOn(progress: Progress, day: Day, work: Partial<Omit<DayWork, 'day'>>): Progress {
  const { questions = 0, nodes = 0 } = work
  if (questions === 0 && nodes === 0) return progress
  const before = progress.days.find((entry) => entry.day === day) ?? { day, questions: 0, nodes: 0 }
  const days = [
    ...progress.days.filter((entry) => entry.day !== day),
    { day, questions: before.questions + questions, nodes: before.nodes + nodes },
  ].sort((one, other) => one.day - other.day)
  const latest = days.at(-1)?.day ?? day
  return { ...progress, days: days.filter((entry) => entry.day > latest - DAYS_KEPT) }
}

/**
 * The last days on which the learner did something, the newest first, as
 * the progress page lists them: of the `DAYS_KEPT` days up to `day`. A day
 * without work is not there, so nothing reads as a day that was missed.
 */
export function lastDays(progress: Progress, day: Day): DayWork[] {
  return progress.days.filter((entry) => entry.day <= day && entry.day > day - DAYS_KEPT).toReversed()
}

/** The progress with another voice for everything one person says. Nothing else changes. */
export function chooseVoice(progress: Progress, voice: ChoosableVoice): Progress {
  return { ...progress, voice }
}

export function nodeProgress(progress: Progress, nodeId: string): NodeProgress {
  return progress.nodes[nodeId] ?? { done: false, attempts: 0 }
}

export function isDone(progress: Progress, nodeId: string): boolean {
  return nodeProgress(progress, nodeId).done
}

/**
 * The progress after a finished test of a node that can be passed or
 * failed: the practice task of an exam part, or an entered score. Passing
 * marks the node done; failing never changes a done node. Returns new
 * progress and leaves the given one untouched. A round goes through
 * `applyRound`, which records its end as a pass here. (A checkpoint changes
 * no node.)
 *
 * `day` is the day of the test: its items (`result.total`, for a practice
 * task) and the node, when this made it done, are counted for that day
 * (`lastDays`). The app always passes it; without it nothing is counted.
 */
export function applyAttempt(
  progress: Progress,
  nodeId: string,
  result: Pick<AttemptResult, 'passed'> & Partial<Pick<AttemptResult, 'total'>>,
  day?: Day,
): Progress {
  const before = nodeProgress(progress, nodeId)
  const after = {
    ...progress,
    nodes: {
      ...progress.nodes,
      [nodeId]: { ...before, done: before.done || result.passed, attempts: before.attempts + 1 },
    },
  }
  if (day === undefined) return after
  return countedOn(after, day, { questions: result.total ?? 0, nodes: !before.done && result.passed ? 1 : 0 })
}

/**
 * A point at which a learner has done enough that losing it would hurt: the
 * app then suggests exporting progress to a file, once per milestone.
 */
export type Milestone =
  /** Every topic of the level that can be taken is done. */
  | { id: string; kind: 'level'; level: string }
  /** This many topics are done, counted in steps of TOPICS_PER_MILESTONE. */
  | { id: string; kind: 'topics'; count: number }

const TOPICS_PER_MILESTONE = 10

/**
 * The milestones this progress has reached: first the finished levels, in
 * the order of `nodes` (the content index, in curriculum order), then the
 * latest step of done topics.
 *
 * A level is finished when all its published topics are done and it has at
 * least one; a topic that is coming soon cannot hold a level open. Once more
 * of the level is published and done, it is finished again: a new milestone. Done
 * topics are counted from the progress alone, so a topic the content no
 * longer has still counts.
 */
export function milestonesReached(
  nodes: ReadonlyArray<Pick<NodeSummary, 'id' | 'level' | 'status'>>,
  progress: Progress,
): Milestone[] {
  const reached: Milestone[] = []

  const published = nodes.filter((node) => node.status === 'published')
  for (const level of new Set(published.map((node) => node.level))) {
    const ofLevel = published.filter((node) => node.level === level)
    if (ofLevel.every((node) => isDone(progress, node.id))) {
      // The identifier holds how many topics the level has so far, so a level finished again
      // after more of it was published is a milestone of its own.
      reached.push({ id: `level:${level}:${ofLevel.length}`, kind: 'level', level })
    }
  }

  const done = doneCount(progress)
  const count = done - (done % TOPICS_PER_MILESTONE)
  if (count > 0) reached.push({ id: `topics:${count}`, kind: 'topics', count })

  return reached
}

/**
 * The one milestone worth telling the learner about, if any: the latest
 * finished level whose identifier is not in `acknowledged`, or else the
 * count of done topics.
 */
export function milestoneToMention(
  reached: readonly Milestone[],
  acknowledged: readonly string[],
): Milestone | undefined {
  const fresh = reached.filter((milestone) => !acknowledged.includes(milestone.id))
  return fresh.findLast((milestone) => milestone.kind === 'level') ?? fresh[0]
}

/** How many topics are done. */
export function doneCount(progress: Progress): number {
  return Object.values(progress.nodes).filter((node) => node.done).length
}

/** The exam results kept in the progress: finished modules of mock exams, and official exams with a score. */
export function examResultCounts(progress: Progress): { mockModules: number; officialExams: number } {
  return { mockModules: progress.mockExams.length, officialExams: Object.keys(progress.officialExams).length }
}

/**
 * Whether anything at all has been recorded, so that replacing the progress
 * would lose something. Every field of `Progress` but the voice is a list or
 * a record that starts empty; a new field of another kind needs its own line
 * here. The chosen voice is a setting, not something done, so it does not
 * count, and neither does the count of the older nodes that entered review.
 */
export function hasProgress({ voice: _voice, olderNodes: _olderNodes, ...done }: Progress): boolean {
  return Object.values(done).some((field) => Object.keys(field).length > 0)
}

// ---------------------------------------------------------------------------
// Official mock exams and readiness
// ---------------------------------------------------------------------------

/** The four modules of the Goethe B1 exam, in the order of the exam. */
export const EXAM_MODULES = ['reading', 'listening', 'writing', 'speaking'] as const
export type ExamModule = (typeof EXAM_MODULES)[number]

/**
 * The module of an exam-part node as the engine names modules. A node file
 * says `module: lesen`, with the exam's own word, because its id does
 * ("exam-lesen-1"); scores are kept under the names above.
 */
export function examModuleOf(module: NonNullable<NodeSummary['module']>): ExamModule {
  return ({ lesen: 'reading', hoeren: 'listening', schreiben: 'writing', sprechen: 'speaking' } as const)[module]
}

/**
 * The scores of one mock exam: points out of 100 for each module. A module
 * with no score was not recorded yet. The learner types these in, and they
 * are trusted.
 */
export type ModuleScores = Partial<Record<ExamModule, number>>

/** Readiness: this score or more in every module… */
export const READINESS_SCORE = 90
/** …on this many official mock exams. */
export const READINESS_EXAMS = 2

/** What the learner recorded for one official mock exam. Empty when nothing was. */
export function officialExamScores(progress: Progress, examId: string): ModuleScores {
  return progress.officialExams[examId] ?? {}
}

/**
 * The progress after the learner recorded the scores of one official mock
 * exam. The scores given replace what was recorded for that exam before; a
 * module left out is "not recorded". Returns new progress.
 */
export function recordOfficialExamScores(progress: Progress, examId: string, scores: ModuleScores): Progress {
  const kept: ModuleScores = {}
  for (const module of EXAM_MODULES) {
    const score = scores[module]
    if (score !== undefined) kept[module] = score
  }
  const { [examId]: _before, ...others } = progress.officialExams
  return { ...progress, officialExams: Object.keys(kept).length > 0 ? { ...others, [examId]: kept } : others }
}

/** A module is scored in whole points from 0 to this. */
export const MAXIMUM_SCORE = 100

/** Is this a module score: a whole number from 0 to 100? */
export function isScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAXIMUM_SCORE
}

/**
 * Lesen and Hören: right items brought to a score out of 100, in whole
 * points. Every item counts the same, so 27 of 30 is 90.
 */
export function examScore(correct: number, total: number): number {
  return total === 0 ? 0 : Math.round((correct / total) * MAXIMUM_SCORE)
}

/** The right answer to one item of an answer sheet, as a book's answer key gives it. */
export interface KeyedAnswer {
  /** The item's number as printed, for example 7. */
  item: number
  answer: string
}

/** One item of a checked answer sheet. */
export interface SheetItemResult {
  item: number
  /** What the learner marked; undefined for an item left empty. */
  given: string | undefined
  right: string
  correct: boolean
}

export interface SheetResult {
  total: number
  correct: number
  /** Out of 100. */
  score: number
  /** In the order of the key. */
  items: SheetItemResult[]
}

/**
 * Checks an answer sheet (a private pack's part) against the book's answer
 * key. `given` holds the learner's choice by item number; an empty item is
 * wrong. A choice is right when it is the key's, spelled the same.
 */
export function scoreAnswerSheet(
  key: readonly KeyedAnswer[],
  given: Readonly<Partial<Record<number, string>>>,
): SheetResult {
  const items = key.map(({ item, answer }) => ({
    item,
    given: given[item],
    right: answer,
    correct: given[item] === answer,
  }))
  const correct = items.filter((item) => item.correct).length
  return { total: items.length, correct, score: examScore(correct, items.length), items }
}

/** A module over the results of its parts: right items (or points) of all parts, and the score out of 100. */
export function scoreModule(parts: ReadonlyArray<{ total: number; correct: number }>): {
  total: number
  correct: number
  score: number
} {
  const total = parts.reduce((sum, part) => sum + part.total, 0)
  const correct = parts.reduce((sum, part) => sum + part.correct, 0)
  return { total, correct, score: examScore(correct, total) }
}

// ---------------------------------------------------------------------------
// Original mock exams: a finished module, its score and the history
// ---------------------------------------------------------------------------

/** A module of the exam is passed with this score or more. */
export const PASS_SCORE = 60

/**
 * One part of a finished mock exam module. For Lesen and Hören: the items of
 * the part and how many were right. A module whose parts are graded in
 * points (Schreiben, Sprechen) gives the points reached as `correct` and the
 * points the part is worth as `total`, so its score is reached the same way.
 */
export interface MockPartResult {
  /** The part's number in its module: Teil 1 is 1. */
  part: number
  correct: number
  total: number
}

/** A module of an original mock exam, finished: what the history keeps. */
export interface MockModuleResult {
  /** The id of the mock exam. */
  exam: string
  module: ExamModule
  /** When the module was finished, as an ISO date and time. */
  finished: string
  /** Whether it was taken with the time limit of the exam. */
  timed: boolean
  /** Out of 100, over all the parts. */
  score: number
  /** Every part, in the order of the module. */
  parts: MockPartResult[]
}

/** The result of a finished module, scored out of 100 over all its parts (27 of 30 is 90). */
export function mockModuleResult(finished: Omit<MockModuleResult, 'score'>): MockModuleResult {
  const { exam, module, finished: at, timed, parts } = finished
  return { exam, module, finished: at, timed, score: scoreModule(parts).score, parts }
}

/** Where a module score stands: under the pass mark of 60, passed, or at the target of 90 or more. */
export function scoreStanding(score: number): 'not-passed' | 'passed' | 'at-target' {
  if (score >= READINESS_SCORE) return 'at-target'
  return score >= PASS_SCORE ? 'passed' : 'not-passed'
}

/** The modules of the exam whose parts are items, each answered right or wrong; the others are graded in points. */
const MODULES_OF_ITEMS: readonly ExamModule[] = ['reading', 'listening']

/**
 * The progress with one more finished module in the history. Returns new
 * progress. The items of a Lesen or Hören module are questions answered on
 * `day`, the day it was finished (`lastDays`); the app always passes it.
 */
export function recordMockExamResult(progress: Progress, result: MockModuleResult, day?: Day): Progress {
  const recorded = { ...progress, mockExams: [...progress.mockExams, result] }
  if (day === undefined || !MODULES_OF_ITEMS.includes(result.module)) return recorded
  return countedOn(recorded, day, { questions: result.parts.reduce((sum, part) => sum + part.total, 0) })
}

/** The finished modules of mock exams, the latest first; of one exam only when `examId` is given. */
export function mockExamHistory(progress: Progress, examId?: string): MockModuleResult[] {
  return progress.mockExams
    .filter((result) => examId === undefined || result.exam === examId)
    .toSorted((a, b) => (a.finished < b.finished ? 1 : a.finished > b.finished ? -1 : 0))
}

/**
 * The seconds left of a time limit of `minutes` that began at `startedAt`
 * (milliseconds, like Date.now()), at the moment `now`. The last second
 * counts until it is over; 0 when time is up.
 */
export function timeLeft(minutes: number, startedAt: number, now: number): number {
  return Math.max(0, Math.ceil((minutes * 60_000 - (now - startedAt)) / 1000))
}

/**
 * What the learner typed into a score field: the score, 'none' for an empty
 * field (the module is not recorded), or 'invalid' for anything that is not
 * a whole number from 0 to 100. Persian and Arabic digits are read too.
 */
export function readScore(typed: string): number | 'none' | 'invalid' {
  const text = typed.trim()
  if (text === '') return 'none'
  const latin = text
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
  if (!/^\d{1,4}$/.test(latin)) return 'invalid'
  const score = Number(latin)
  return isScore(score) ? score : 'invalid'
}

/** How one official mock exam stands against the readiness rule. */
export interface ExamReadiness {
  id: string
  /** At least one module score is recorded. */
  started: boolean
  /** Every module is recorded at the readiness score or more. */
  met: boolean
  /** The modules recorded under the readiness score, in exam order. */
  below: Array<{ module: ExamModule; score: number }>
  /** The modules with no score recorded, in exam order. */
  notRecorded: ExamModule[]
}

export interface Readiness {
  /** The learner has reached the target and can book the exam. */
  ready: boolean
  /** How many official mock exams must meet the target. */
  needed: number
  /** How many do. */
  met: number
  /** How many more are needed. 0 when ready. */
  missing: number
  /** Every official mock exam, in the order given. */
  exams: ExamReadiness[]
}

/**
 * The readiness rule over the official mock exams as the content lists them:
 * only those whose entry says `countsTowardReadiness` are held to it.
 */
export function readinessOf(
  progress: Progress,
  exams: ReadonlyArray<{ id: string; countsTowardReadiness: boolean }>,
): Readiness {
  return readiness(
    progress,
    exams.filter((exam) => exam.countsTowardReadiness).map((exam) => exam.id),
  )
}

/** How one official mock exam stands, from what the learner recorded for it. */
export function examStanding(progress: Progress, examId: string): ExamReadiness {
  const scores = officialExamScores(progress, examId)
  const below: ExamReadiness['below'] = []
  const notRecorded: ExamModule[] = []
  for (const module of EXAM_MODULES) {
    const score = scores[module]
    if (score === undefined) notRecorded.push(module)
    else if (score < READINESS_SCORE) below.push({ module, score })
  }
  return {
    id: examId,
    started: notRecorded.length < EXAM_MODULES.length,
    met: below.length === 0 && notRecorded.length === 0,
    below,
    notRecorded,
  }
}

/**
 * The readiness rule: 90 or more in every module on two official mock exams,
 * as recorded by the learner. `officialExamIds` are the exams that count, in
 * the order the content lists them; a score recorded for any other exam is
 * ignored.
 */
export function readiness(progress: Progress, officialExamIds: readonly string[]): Readiness {
  const exams = officialExamIds.map((id) => examStanding(progress, id))
  const met = exams.filter((exam) => exam.met).length
  return {
    ready: met >= READINESS_EXAMS,
    needed: READINESS_EXAMS,
    met,
    missing: Math.max(0, READINESS_EXAMS - met),
    exams,
  }
}

/** The most questions one checkpoint asks. */
const CHECKPOINT_SIZE = 30

/** The most questions one node gives to a checkpoint. */
const CHECKPOINT_MOST_PER_NODE = 5

/** What a published node brings to the checkpoint of its level: its pool. */
export interface CheckpointSource {
  nodeId: string
  questions: readonly Question[]
}

/**
 * Whether a node gives questions to the checkpoint of its level: a published
 * node with a pool. An exam part gives none: what it asks is a whole task,
 * and an item of a task cannot be asked without the text it is about. A
 * conversation gives none for the same reason: an item cannot be asked
 * without its talk. The content pipeline writes the pools of exactly these
 * nodes into the level's checkpoint file (`checkpoint-data.ts`).
 */
export function givesToCheckpoint(node: Pick<NodeSummary, 'kind' | 'hasTest'>): boolean {
  return node.hasTest && node.kind !== 'exam-part' && node.kind !== 'conversation'
}

/** One question of a checkpoint, with the node it came from. */
export interface CheckpointQuestion {
  nodeId: string
  question: Question
}

export interface Checkpoint {
  /** In the order they are asked. */
  questions: CheckpointQuestion[]
  /** The nodes that gave a question, in the order the nodes were given: the curriculum order. */
  nodeIds: string[]
}

/**
 * The checkpoint of a level, drawn across the pools of its published nodes,
 * which are given in curriculum order. A node without questions gives none.
 *
 * Questions are dealt in rounds. A round gives one question to every node
 * that has one left; when fewer questions remain to be dealt than that, the
 * nodes that get one are drawn at random. Dealing stops at `CHECKPOINT_SIZE`
 * questions or after `CHECKPOINT_MOST_PER_NODE` rounds. So:
 *   - up to 6 nodes: 5 questions of each (1 node: 5 questions, 2 nodes: 10);
 *   - 7 to 29 nodes: 30 questions, every node in, no node more than one ahead of another;
 *   - 30 nodes or more: 30 nodes drawn at random, each with the same chance, one question of each.
 * Each question is asked as `asAsked` asks it, as in a test (`drawQuestions`).
 */
export function drawCheckpoint(sources: readonly CheckpointSource[], random: Random): Checkpoint {
  const hands = sources.map(({ nodeId, questions }) => ({
    nodeId,
    questions: drawQuestions(questions, CHECKPOINT_MOST_PER_NODE, random),
  }))

  const dealt: CheckpointQuestion[] = []
  for (let round = 0; round < CHECKPOINT_MOST_PER_NODE && dealt.length < CHECKPOINT_SIZE; round += 1) {
    const stillIn = hands.filter((hand) => hand.questions.length > round)
    for (const { nodeId, questions } of drawAttempt(stillIn, CHECKPOINT_SIZE - dealt.length, random)) {
      const question = questions[round]
      if (question) dealt.push({ nodeId, question })
    }
  }
  const asked = new Set(dealt.map(({ nodeId }) => nodeId))
  return { questions: dealt, nodeIds: sources.map(({ nodeId }) => nodeId).filter((nodeId) => asked.has(nodeId)) }
}

/** What a finished checkpoint says. It has no pass mark: a checkpoint is advice. */
export interface CheckpointResult {
  /** How many questions the checkpoint had. */
  total: number
  /** How many were answered right. */
  correct: number
  /**
   * Every question of the checkpoint, in order, with its node, what was answered and how it was
   * checked: a typed answer accepted with a note has its `notes` and `accepted`, as in a test.
   */
  questions: Array<CheckpointQuestion & { answer: Answer | undefined } & AnswerCheck>
  /** The nodes with a wrong answer, in curriculum order. */
  nodesToRevisit: Array<{ nodeId: string; asked: number; wrong: number }>
}

/**
 * Scores a checkpoint and reports the nodes with wrong answers. `answers`
 * runs parallel to the checkpoint's questions; a missing answer is a wrong
 * one. It takes no progress and gives none back: a checkpoint changes no
 * node, whatever the score.
 */
export function scoreCheckpoint(checkpoint: Checkpoint, answers: readonly (Answer | undefined)[]): CheckpointResult {
  const questions = checkpoint.questions.map((asked, index) => {
    const answer = answers[index]
    return { ...asked, answer, ...checkAnswer(asked.question, answer) }
  })
  const nodesToRevisit = checkpoint.nodeIds
    .map((nodeId) => {
      const ofNode = questions.filter((item) => item.nodeId === nodeId)
      return { nodeId, asked: ofNode.length, wrong: ofNode.filter((item) => !item.correct).length }
    })
    .filter((node) => node.wrong > 0)
  return {
    total: questions.length,
    correct: questions.filter((item) => item.correct).length,
    questions,
    nodesToRevisit,
  }
}

// ---------------------------------------------------------------------------
// A round: each answer checked at once, a miss asked again until it is right
// ---------------------------------------------------------------------------

/**
 * One run of questions in which every answer is checked as it is given.
 *
 * The round of a node (`startRound`) asks a missed question again until it
 * is answered right, and so ends when every question has been answered
 * right; ending it marks the node done (`applyRound`). The round of a
 * checkpoint (`checkpointRound`) asks each question once and changes no
 * progress. Practice of what is in review (`practiceOfWeakPoints`, and a
 * session of today's practice, `startSession`) asks a missed question once
 * more, and no third time.
 *
 * A round is plain data, so a caller can keep it. Only the functions below
 * change it, each by giving back a new round.
 */
export interface Round {
  /** What the round is of. It decides whether a miss comes back, and how often, and whether the end marks a node done. */
  of: 'node' | 'checkpoint' | 'practice'
  /**
   * The questions of the round in the order of the draw, each as it is asked
   * (`asAsked`). A question is named by its place in this list, from 0.
   */
  questions: Question[]
  /** The places of the questions still to be asked, the next one first. Empty once the round has ended. */
  queue: number[]
  /** Every answer given so far, in the order given. The last one is the answer just checked. */
  answered: RoundAnswer[]
}

/**
 * One answer given in a round, with its check. An answer with a `nearMiss`
 * got a second try: the answer after it is that try, marked `secondTry`.
 */
export interface RoundAnswer extends AnswerCheck {
  /** The place of the question in the round's `questions`, from 0. */
  place: number
  answer: Answer | undefined
  /**
   * The answer is the second try after a near miss. It is right or it is a
   * miss: a near miss at the second try is a miss, and has no `nearMiss`.
   */
  secondTry?: true
  /**
   * The answer decided a first-try miss that its caller saves as it is made
   * (`answerNodeRound`, `applyRoundAnswer`). The end of the round then
   * leaves that miss as it stands by then (`applyRound`).
   */
  saved?: true
}

/**
 * A missed question of a node's round, or of practice, comes back after
 * this many other questions, or last when fewer are left.
 */
const MISS_COMES_BACK_AFTER = 3

/** A round that asks `questions` in their order. */
function roundOf(of: Round['of'], questions: Question[]): Round {
  return { of, questions, queue: questions.map((_, place) => place), answered: [] }
}

/**
 * How many listening questions a round of a node asks: `sentences` "hear and
 * choose" questions are added to the draw of a grammar or phrases node, and
 * `words` of the words that a round of a vocabulary node asks are asked by
 * ear.
 */
export const LISTENING_IN_A_ROUND = { sentences: 2, words: 3 } as const

/**
 * A new round of a node: its questions drawn from the pool as `drawQuestions`
 * draws them, in the same sizes. Every call draws afresh.
 *
 * `made` holds the made questions of the node that can be asked now
 * (`askable`); with none, the round is the draw and nothing else. Two heard
 * sentences are added to the draw, anywhere in it. Three of the words of a
 * vocabulary round are asked by ear: the heard question takes the place of
 * the written one that asks what the word means, so the round keeps its
 * size, asks about a word once, and asks for as many words in German as
 * before. A node with fewer listening questions gives what it has.
 */
export function startRound(
  pool: readonly Question[],
  size: number,
  random: Random,
  made: readonly MadeQuestion[] = [],
): Round {
  const drawn = drawQuestions(pool, size, random)
  const { wordsByEar, sentences } = listeningFor(
    drawn,
    drawn.map((_, place) => place),
    made,
    random,
  )
  const questions = drawn.map((question, place) => wordsByEar.get(place) ?? question)
  for (const sentence of sentences) questions.splice(Math.floor(random() * (questions.length + 1)), 0, sentence)
  return roundOf('node', questions)
}

/**
 * The listening questions that a round with these `questions` still takes
 * from `made`, each as it is asked (`asAsked`): the heard words, by the
 * place of the written question whose place each takes, chosen among the
 * places still `open`; and the heard sentences to add. What the round holds
 * already counts, so a round never gets more than `LISTENING_IN_A_ROUND`.
 */
function listeningFor(
  questions: readonly Question[],
  open: readonly number[],
  made: readonly MadeQuestion[],
  random: Random,
): { wordsByEar: Map<number, Question>; sentences: Question[] } {
  const inRound = (type: Question['type']) => questions.filter((question) => question.type === type).length

  const byEar = new Map(
    made.flatMap((question) => (question.type === 'hear-a-word' ? [[question.word, question] as const] : [])),
  )
  const read = open.filter((place) => {
    const question = questions[place]
    return question?.type === 'meaning-of-word' && byEar.has(question.word)
  })
  const wordsByEar = new Map<number, Question>()
  for (const place of drawAttempt(read, LISTENING_IN_A_ROUND.words - inRound('hear-a-word'), random)) {
    const question = questions[place]
    const heard = question?.type === 'meaning-of-word' ? byEar.get(question.word) : undefined
    if (heard) wordsByEar.set(place, asAsked(heard, random))
  }

  const asked = new Set(questions.map((question) => question.id))
  const notAsked = made.filter((question) => question.type === 'hear-and-choose' && !asked.has(question.id))
  const sentences = drawAttempt(notAsked, LISTENING_IN_A_ROUND.sentences - inRound('hear-and-choose'), random).map(
    (question) => asAsked(question, random),
  )
  return { wordsByEar, sentences }
}

/**
 * A round of a node that goes on, brought in line with what can be asked
 * now: the learner switched the listening questions off or on, or changed
 * the language. `pool` is the pool of the node and `made` its made questions
 * that can be asked now (`askable`).
 *
 * A made question that is still to be asked and cannot be asked any more is
 * taken out: a heard word is asked in writing in its place, with the same
 * meanings in the same order, and the answers already given to it stay with
 * the word; a heard sentence leaves the round with its answers. A listening
 * question that was answered right stays: it happened. Then the round gets
 * the listening questions it lacks, as `startRound` gives them: words still
 * to be asked what they mean are asked by ear, and heard sentences are added
 * at its end. A miss that waits to come back keeps its distance through all
 * of this: three other questions from its miss, or last when fewer are left
 * (`missesSpaced`).
 *
 * A round with nothing to change comes back as it is (the same object), and
 * so does a round that has ended, a checkpoint and practice. Taking out the
 * last open question ends the round.
 */
export function roundAsking(
  round: Round,
  pool: readonly Question[],
  made: readonly MadeQuestion[],
  random: Random,
): Round {
  if (round.of !== 'node' || roundEnded(round)) return round
  const allowed = new Set(made.map((question) => question.id))
  const open = new Set(round.queue)
  const out = (question: Question, place: number) => isMade(question) && open.has(place) && !allowed.has(question.id)

  // A heard word that cannot be asked is read in its place; what is then still to take out leaves the round.
  const written = round.questions.map((question, place): Question => {
    if (question.type !== 'hear-a-word' || !out(question, place)) return question
    const twin = pool.find((other) => other.type === 'meaning-of-word' && other.word === question.word)
    return twin?.type === 'meaning-of-word' ? { ...twin, options: question.options } : question
  })
  const stays = written.map((question, place) => !out(question, place))
  const placeNow = stays.map((_, place) => stays.slice(0, place).filter(Boolean).length)
  const moved = (place: number) => placeNow[place] ?? 0
  const questions = written.filter((_, place) => stays[place])
  const queue = round.queue.filter((place) => stays[place]).map(moved)
  const answered = round.answered
    .filter((given) => stays[given.place])
    .map((given) => ({ ...given, place: moved(given.place) }))

  const { wordsByEar, sentences } = listeningFor(questions, queue, made, random)
  const changed =
    questions.length !== round.questions.length ||
    questions.some((question, place) => question !== round.questions[place]) ||
    wordsByEar.size > 0 ||
    sentences.length > 0
  if (!changed) return round
  return {
    ...round,
    questions: [...questions.map((question, place) => wordsByEar.get(place) ?? question), ...sentences],
    queue: missesSpaced([...queue, ...sentences.map((_, index) => questions.length + index)], answered),
    answered,
  }
}

/**
 * The queue of a round with every miss that waits in it at least as far
 * back as `answerRound` put it: after `MISS_COMES_BACK_AFTER` other
 * questions, counted from its miss, or last when fewer are left. Taking
 * questions out of a queue (`roundAsking`) moves a miss forward; this moves
 * it back. Everything else keeps its order. `answered` is what the round
 * has answered so far.
 */
function missesSpaced(queue: readonly number[], answered: readonly RoundAnswer[]): number[] {
  // How many other questions must still be asked before the question at `place`: none for one that is not a miss.
  const wait = (place: number) => {
    const last = answered.findLastIndex((given) => given.place === place)
    // Not asked yet, or asked now for its second try: it stands where it is.
    if (last < 0 || answered[last]?.nearMiss) return 0
    const askedSince = answered.slice(last + 1).filter((given) => !given.nearMiss).length
    return Math.max(0, MISS_COMES_BACK_AFTER - askedSince)
  }
  const left = [...queue]
  const spaced: number[] = []
  while (left.length > 0) {
    // The first that may be asked now; when every one still has to wait, the first of them.
    const next = Math.max(
      0,
      left.findIndex((place) => wait(place) <= spaced.length),
    )
    spaced.push(...left.splice(next, 1))
  }
  return spaced
}

/** The round of a drawn checkpoint: its questions in their order, each asked once. */
export function checkpointRound(checkpoint: Checkpoint): Round {
  return roundOf(
    'checkpoint',
    checkpoint.questions.map(({ question }) => question),
  )
}

/** The question a round asks now. */
export interface RoundQuestion {
  /** The place of the question in the round's `questions`, from 0. */
  place: number
  question: Question
  /** The round asked it before and it was missed: it has come back. Not set by a second try, which is the same asking. */
  again: boolean
  /**
   * Set when the last answer was a near miss of this question: it is asked
   * once more at once, as a second try, and this is the fault to hint at.
   */
  secondTry?: NearMiss
}

/**
 * The question the round asks now, with its place, whether the round has
 * asked it before (`again`), and whether this is the second try after a near
 * miss. Undefined once the round has ended.
 */
export function roundQuestion(round: Round): RoundQuestion | undefined {
  const place = round.queue[0]
  const question = place === undefined ? undefined : round.questions[place]
  if (place === undefined || question === undefined) return undefined
  // Only the first try of an asking keeps its near miss, and the question then stays at the head of the queue.
  const nearMiss = round.answered.at(-1)?.nearMiss
  // The asking that waits for its second try is this one, not an earlier one.
  const before = timesAsked(round, place) - (nearMiss ? 1 : 0)
  return { place, question, again: before > 0, ...(nearMiss ? { secondTry: nearMiss } : {}) }
}

/**
 * How often the round has asked the question at `place` so far: every time
 * it got an answer to it. A second try is the same asking as the near miss
 * before it, so the two answers count once.
 */
export function timesAsked(round: Round, place: number): number {
  return round.answered.filter((given) => given.place === place && !given.secondTry).length
}

/**
 * The question that the last answer of the round was given to, as
 * `roundQuestion` named it while it was asked: its place, and whether the
 * round had asked it before (`again`). The feedback to that answer is about
 * this question. Undefined before the first answer.
 */
export function questionAnswered(round: Round): Omit<RoundQuestion, 'secondTry'> | undefined {
  const place = round.answered.at(-1)?.place
  const question = place === undefined ? undefined : round.questions[place]
  if (place === undefined || question === undefined) return undefined
  return { place, question, again: timesAsked(round, place) > 1 }
}

/**
 * The round after an answer to the question it asks now. The check of that
 * answer is the last of `answered`. No answer is a wrong answer.
 *
 * A near miss (`NearMiss`: only a typed vocabulary word has one) gives one
 * second try: the question stays where it is and is asked once more at once.
 * Right at the second try, the round goes on as after a right answer; wrong
 * again, however nearly, it is a miss.
 *
 * In the round of a node, a missed question goes back into the queue, as
 * often as it is missed. In practice it goes back once: missed again, it is
 * not asked a third time. A round that has ended is given back as it is.
 */
export function answerRound(round: Round, answer: Answer | undefined): Round {
  const now = roundQuestion(round)
  if (!now) return round
  const { nearMiss, ...check } = checkAnswer(now.question, answer)
  if (nearMiss && !now.secondTry) {
    return { ...round, answered: [...round.answered, { place: now.place, answer, ...check, nearMiss }] }
  }
  const left = round.queue.slice(1)
  const comesBack = !check.correct && (round.of === 'node' || (round.of === 'practice' && !now.again))
  return {
    ...round,
    queue: comesBack ? left.toSpliced(MISS_COMES_BACK_AFTER, 0, now.place) : left,
    answered: [
      ...round.answered,
      { place: now.place, answer, ...check, ...(now.secondTry ? { secondTry: true } : {}) },
    ],
  }
}

/**
 * `answerRound` for the round of a node whose caller saves every miss as it
 * is made: the answer that decides a first-try miss (also the second try
 * that was right) is marked `saved`. Give the round to `applyRoundAnswer`
 * at once, which saves that miss; the end of the round (`applyRound`) then
 * knows that it was saved, and when. Any other answer is as `answerRound`
 * gives it, and so is every answer of a checkpoint or of practice.
 */
export function answerNodeRound(round: Round, answer: Answer | undefined): Round {
  const after = answerRound(round, answer)
  const given = after.of === 'node' && after !== round ? answerForReview(after) : undefined
  const last = after.answered.at(-1)
  if (!given || !last || given.result !== 'miss' || timesAsked(after, given.place) > 1) return after
  return { ...after, answered: [...after.answered.slice(0, -1), { ...last, saved: true }] }
}

/**
 * A round has ended when nothing is left to ask: in the round of a node,
 * every question has been answered right.
 */
export function roundEnded(round: Round): boolean {
  return round.queue.length === 0
}

/**
 * The answer that counts for each question of the round, in the order of its
 * questions: the first one given to it, or the second try where the first was
 * a near miss. Undefined for a question not answered yet, or still waiting
 * for its second try. For a checkpoint these decide its score:
 * `scoreCheckpoint(checkpoint, countedAnswers(round))`.
 */
export function countedAnswers(round: Round): Array<Answer | undefined> {
  return round.questions.map((_, place) => {
    const asking = firstAsking(round, place)
    return asking?.first.nearMiss ? asking.second?.answer : asking?.first.answer
  })
}

/**
 * The first time the round asked the question at `place`: the first answer
 * given to it and, where that was a near miss, the second try after it.
 */
function firstAsking(round: Round, place: number): { first: RoundAnswer; second?: RoundAnswer } | undefined {
  const index = round.answered.findIndex((given) => given.place === place)
  const first = round.answered[index]
  const next = round.answered[index + 1]
  if (!first) return undefined
  return first.nearMiss && next?.secondTry ? { first, second: next } : { first }
}

/**
 * The progress after a round that the learner took, which ended on `day`.
 * The ended round of a node marks the node done and is kept as a passed
 * test is (`applyAttempt`), and what it showed about each question is saved
 * (`applyAnswer`): a question that was not right at the first try, also one
 * right at the second try, is a saved miss, due the next day; a sentence that
 * was heard and answered right at the first try is counted
 * (`understoodByEar`). Then the node
 * enters review (`enterReview`): `pool` is the pool of the node, and with it
 * every word of a vocabulary node is in review from that day on, also the
 * words the round did not ask, and a grammar or phrases node has its node
 * check. Without `pool` only the misses are saved.
 *
 * A miss that was saved when it was made (`RoundAnswer.saved`:
 * `answerNodeRound`, `applyRoundAnswer`) is not saved a second time. The
 * round may have been left and ended days later, and the miss stands by
 * then as review left it: with its own due day, with a right answer given
 * in today's practice since, or out of review after two right days. The
 * end keeps all of that, and only takes the mark of an open round off it
 * (`Review.inRound`). So the end saves the misses of a round that was not
 * saved answer by answer, and decides the rest: the node is done, what is
 * not in review enters it, and the day of the round is kept.
 *
 * The round also counts for what review knows of the node (`afterRound`):
 * its questions count as asked, and the node needs no other look.
 *
 * A round that has not ended changes nothing, and neither does the round of
 * a checkpoint, which is advice, nor practice (of the weak points, or a
 * session of today's practice), which saves each answer as it is given: for
 * those the given progress comes back as it is.
 */
export function applyRound(
  progress: Progress,
  nodeId: string,
  round: Round,
  day: Day,
  pool?: readonly Question[],
  settings: ReviewSettings = REVIEW_SETTINGS,
): Progress {
  // A round without questions has nothing left to ask, and has taught nothing.
  if (round.of !== 'node' || !roundEnded(round) || round.questions.length === 0) return progress
  const savedAsMade = new Set(round.answered.flatMap((given) => (given.saved ? [given.place] : [])))
  // Every question of a round that has ended was answered, so the results stand in the order of the places.
  const saved = roundResult(round).questions.reduce(
    (now, item, place) => {
      if (item.correct)
        return applyAnswer(understoodByEar(now, item.question), nodeId, item.question, 'right', day, settings)
      if (savedAsMade.has(place)) return withoutMarkOfARound(now, nodeId, item.question)
      return applyAnswer(now, nodeId, item.question, 'miss', day, settings)
    },
    // The round's questions count for the day, each once, however often it came back, and the node when this made it done.
    applyAttempt(progress, nodeId, { passed: true, total: round.questions.length }, day),
  )
  return afterRound(pool ? enterReview(saved, nodeId, pool, day, settings) : saved, nodeId, round, day, pool)
}

/**
 * The progress with the mark of an open round (`Review.inRound`) taken off
 * what review holds for a question: its round has ended. Everything else of
 * the record stays, and a question that is not in review stays out of it.
 */
function withoutMarkOfARound(progress: Progress, nodeId: string, question: Question): Progress {
  const kept = reviewedAs(question)
  const review = kept && progress.review[nodeId]?.[kept.slot]?.[kept.key]
  if (!kept || !review?.inRound) return progress
  const { inRound: _mark, ...settled } = review
  return putInReview(progress, nodeId, kept.slot, kept.key, settled)
}

/**
 * The progress after the answer just given in a round of a node, on `day`:
 * `round` is the round after that answer, as `answerNodeRound` gives it, and
 * `pool` the pool of the node. Every miss is saved, also the miss of a round
 * that never ends: a question that was not right at the first try, also one
 * right at the second try, is saved when its first asking is decided
 * (`applyAnswer`): a weak point, due the next day. The miss to save is the
 * one that `answerNodeRound` marked (`RoundAnswer.saved`).
 *
 * That is all an answer does. The node becomes done, its other words and
 * its node check enter review, and the day's work is counted when the round
 * ends (`applyRound`). A right answer changes nothing before that, and
 * neither does a miss when the question comes back, nor a missed sentence,
 * which is saved nowhere. A checkpoint and practice save nothing here.
 *
 * Two rules of review stay as they are. A miss saved here says that it is
 * of a round (`Review.inRound`) until it is answered again, so "needs
 * another look", which a round never causes, does not count it. And a node
 * that was done before review existed, and still waits to enter it, enters
 * with this miss, as it would at the end of the round: with a word of its
 * own in review it would never be let in (`olderNodesEntering`).
 */
export function applyRoundAnswer(
  progress: Progress,
  nodeId: string,
  round: Round,
  day: Day,
  pool: readonly Question[],
  settings: ReviewSettings = REVIEW_SETTINGS,
): Progress {
  const last = round.of === 'node' ? round.answered.at(-1) : undefined
  const question = last?.saved ? round.questions[last.place] : undefined
  const kept = question && reviewedAs(question)
  if (!question || !kept) return progress
  const saved = applyAnswer(enterReview(progress, nodeId, pool, day, settings), nodeId, question, 'miss', day, settings)
  const review = saved.review[nodeId]?.[kept.slot]?.[kept.key]
  return review ? putInReview(saved, nodeId, kept.slot, kept.key, { ...review, inRound: true }) : saved
}

/**
 * What the ended round of a node leaves in the review of the node, beside
 * its misses. The questions it asked count as asked for the node check, so
 * that a check prefers the others. And the learner has just gone through the
 * node again, so the mark "needs another look" goes (`needsAnotherLook`):
 * the count of checks with a miss starts again, and the day of the round is
 * kept for a node with words, whose earlier misses do not count from then on.
 */
function afterRound(
  progress: Progress,
  nodeId: string,
  round: Round,
  day: Day,
  pool: readonly Question[] | undefined,
): Progress {
  const { check, ...ofNode } = progress.review[nodeId] ?? {}
  if (!check && !ofNode.words) return progress
  // A question that the round made for itself is in no pool, and no check can draw it.
  const written = pool && new Set(pool.map((question) => question.id))
  const asked = round.questions.map((question) => question.id).filter((id) => written?.has(id) ?? true)
  const node: NodeReview = {
    ...ofNode,
    ...(check ? { check: { ...check, asked: [...new Set([...check.asked, ...asked])], missed: 0 } } : {}),
    ...(ofNode.words ? { roundOn: day } : {}),
  }
  return { ...progress, review: { ...progress.review, [nodeId]: node } }
}

/**
 * The progress after a question was answered right at the first try. Where
 * the question had the learner hear a sentence (and choose its meaning, or
 * type it), that sentence is now one of the sentences understood by ear;
 * each sentence counts once, however often, in whatever node and by
 * whichever of the two questions it is heard. Any other question changes
 * nothing: a heard word is no sentence, and a sentence said in German was
 * not heard.
 */
export function understoodByEar(progress: Progress, question: Question): Progress {
  if (!isHeardSentence(question) || progress.heard.includes(question.sentence)) return progress
  return { ...progress, heard: [...progress.heard, question.sentence] }
}

/** How many different sentences the learner has heard and answered right at the first try. */
export function sentencesUnderstoodByEar(progress: Progress): number {
  return progress.heard.length
}

/**
 * The progress after a done node entered review on `day`: `pool` is the pool
 * of the node.
 *
 * Every word of a vocabulary node that is not in review yet is put in, first
 * due after the gap of a word that was not missed (3 days). A word that is in
 * review already stays where it stands: a word that the round has just
 * missed was saved as a miss (`applyAnswer`), due the next day, and a word
 * from an earlier round keeps its step. So this can be called again for a
 * node whose words are only partly in review.
 *
 * A grammar or phrases node, whose pool asks for no word, gets its node
 * check, first due after the same gap. A check that the node has already
 * stays where it stands.
 *
 * A node that is not done, or that has no pool (an exam part), is left as it
 * is: it is not in review.
 */
export function enterReview(
  progress: Progress,
  nodeId: string,
  pool: readonly Question[],
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Progress {
  return enterReviewAs(progress, nodeId, pool, nodeCheckEnteringReview(day, settings))
}

/**
 * `enterReview`, with the `Review` that each thing of the node enters with:
 * a word that was not missed and a node check enter alike.
 */
function enterReviewAs(progress: Progress, nodeId: string, pool: readonly Question[], first: Review): Progress {
  if (!isDone(progress, nodeId) || pool.length === 0) return progress
  const ofNode = progress.review[nodeId] ?? {}
  const words = [...new Set(pool.flatMap((question) => (isAboutAWord(question) ? [question.word] : [])))]
  if (words.length === 0) return withNodeCheck(progress, nodeId, first)
  const entering = Object.fromEntries(
    words.filter((word) => ofNode.words?.[word] === undefined).map((word) => [word, first]),
  )
  if (Object.keys(entering).length === 0) return progress
  const node: NodeReview = { ...ofNode, words: { ...ofNode.words, ...entering } }
  return { ...progress, review: { ...progress.review, [nodeId]: node } }
}

/**
 * A round that was kept while it was in progress, read back so that it can go
 * on: `saved` is what was kept, as it comes out of storage, and `pool` the
 * pool of its node as it is now. It goes on at the same question, with the
 * same answers and the same order of what each question offers.
 *
 * Undefined when there is nothing to go on with: `saved` is not a round, the
 * round has ended, or one of its questions is not in the pool any more as
 * the round asks it (the content changed since). The caller then starts a new
 * round.
 */
export function keptRound(saved: unknown, pool: readonly Question[]): Round | undefined {
  // Only the round of a node is kept: a checkpoint and practice are not.
  if (!isRecord(saved) || saved.of !== 'node') return undefined
  const { questions, queue, answered } = saved
  if (!Array.isArray(questions) || !Array.isArray(queue) || !Array.isArray(answered)) return undefined

  const isPlace = (place: unknown) =>
    Number.isInteger(place) && (place as number) >= 0 && (place as number) < questions.length
  const written = new Map(pool.map((question) => [question.id, question]))
  const fits =
    queue.length > 0 &&
    queue.every(isPlace) &&
    new Set(queue).size === queue.length &&
    answered.every(
      (given) =>
        isRecord(given) && isPlace(given.place) && typeof given.correct === 'boolean' && Array.isArray(given.notes),
    ) &&
    questions.every((asked) => isRecord(asked) && sameQuestion(asked, written.get(asked.id as string)))
  return fits ? { of: 'node', questions, queue, answered } : undefined
}

/**
 * Whether a question as a round asks it (`asAsked`) is this question of the
 * pool: the same in everything but the order of what it offers.
 */
function sameQuestion(asked: unknown, written: Question | undefined): boolean {
  const offered = new Set(['options', 'right'])
  const comparable = (question: unknown) =>
    JSON.stringify(question, (key, value: unknown) =>
      offered.has(key) && Array.isArray(value) ? value.map((item) => JSON.stringify(item)).sort() : value,
    )
  return written !== undefined && comparable(asked) === comparable(written)
}

/** What a round says about itself: how well the learner knew its questions before the round taught them. */
export interface RoundResult {
  /** How many questions the round has. */
  total: number
  /** How many were answered right at the first try. An answer accepted with a note is right. */
  rightAtFirstTry: number
  /** How many were a near miss at the first try and right at the second. They are not among `rightAtFirstTry`. */
  rightAtSecondTry: number
  /**
   * Every question answered so far, in the order of the draw, with the first
   * answer given to it and the check of that answer. So `correct` says "right
   * at the first try". A question that is not `correct` was not known: review
   * counts it as a miss, also where the second try was right.
   */
  questions: RoundQuestionResult[]
}

/** One question of a round's result: the first answer given to it, and the second try where it had one. */
export interface RoundQuestionResult extends AnsweredQuestion {
  /**
   * Set when the first answer was a near miss (`nearMiss` names it) and the
   * learner has given the second try: that answer and its check. Where it is
   * `correct`, the question was right at the second try: it did not come
   * back, and the round's result lists it apart from the misses.
   */
  secondTry?: { answer: Answer | undefined } & AnswerCheck
}

/** Whether a question of a round's result was a near miss at the first try and right at the second. */
export function isRightAtSecondTry(item: RoundQuestionResult): boolean {
  return item.secondTry?.correct === true
}

/** The result of a round: its first-try score and, question by question, the first answer and the second try. */
export function roundResult(round: Round): RoundResult {
  const questions = round.questions.flatMap((question, place): RoundQuestionResult[] => {
    const asking = firstAsking(round, place)
    if (!asking) return []
    const { place: _place, secondTry: _never, saved: _saved, ...first } = asking.first
    if (!asking.second) return [{ question, ...first }]
    const { place: _samePlace, secondTry: _is, saved: _savedToo, ...second } = asking.second
    return [{ question, ...first, secondTry: second }]
  })
  return {
    total: round.questions.length,
    rightAtFirstTry: questions.filter((item) => item.correct).length,
    rightAtSecondTry: questions.filter(isRightAtSecondTry).length,
    questions,
  }
}

// ---------------------------------------------------------------------------
// The end of a conversation
// ---------------------------------------------------------------------------

/**
 * The progress after the learner went through the items of a conversation
 * (`conversation.ts`), which ended on `day`: the conversation is done, as
 * the end of a round marks a node done, and its items count for the day,
 * each once, however often it came back, with the conversation when this
 * made it done (`lastDays`).
 *
 * A done conversation is in review as a node check, like a done grammar
 * node: it enters here, first due after the gap of a thing that was not
 * missed (3 days). Its check asks three questions made from its lines
 * (`SessionSource.conversation`). A check that the conversation has already
 * stays where it stands; but the learner has just gone through the talk
 * again, so the mark "needs another look" goes, as it goes at the end of a
 * new round of a node (`needsAnotherLook`).
 *
 * An item cannot be asked without its talk, so a missed item is saved
 * nowhere: it is no missed question and no weak point. Un-marking works as
 * for any node (`unmarkDone`), and takes the check out of review.
 *
 * A run that has not ended changes nothing, and neither does one without
 * items, which has taught nothing.
 */
export function applyConversation(
  progress: Progress,
  nodeId: string,
  run: ConversationRun,
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Progress {
  if (!conversationEnded(run) || run.items.length === 0) return progress
  const done = applyAttempt(progress, nodeId, { passed: true, total: run.items.length }, day)
  const ofNode = done.review[nodeId]
  if (!ofNode?.check) return withNodeCheck(done, nodeId, nodeCheckEnteringReview(day, settings))
  if (ofNode.check.missed === 0) return done
  // The count of checks with a miss starts again.
  return { ...done, review: { ...done.review, [nodeId]: { ...ofNode, check: { ...ofNode.check, missed: 0 } } } }
}

/**
 * The progress with the node check of a done node in review, entering as
 * `first` says. A check that the node has already stays where it stands,
 * and a node that is not done gets none.
 */
function withNodeCheck(progress: Progress, nodeId: string, first: Review): Progress {
  const ofNode = progress.review[nodeId] ?? {}
  if (!isDone(progress, nodeId) || ofNode.check) return progress
  const withCheck: NodeReview = { ...ofNode, check: { review: first, asked: [], missed: 0 } }
  return { ...progress, review: { ...progress.review, [nodeId]: withCheck } }
}

// ---------------------------------------------------------------------------
// Saved misses and the weak points
// ---------------------------------------------------------------------------

/**
 * What one node has in review: each thing with its `Review` (its step, the
 * day it is due, and how and when it was last answered).
 *
 * A question of a grammar or phrases node that was missed is in `questions`
 * until it stops being a weak point (`isWeakPoint`), and is then removed.
 * Every word of a done vocabulary node is in `words` (`enterReview`), and
 * stays there: a word that was missed is a weak point for a while, and is
 * then still in review, at the step it has reached. A done grammar or
 * phrases node has its `check`.
 */
export interface NodeReview {
  /** The missed questions of a grammar or phrases node, by question id. Every one of them is a weak point. */
  questions?: Record<string, Review>
  /** The words of a done vocabulary node, all in review, by word (the headword, as a question names it). */
  words?: Record<string, Review>
  /** The node check of a done grammar or phrases node. */
  check?: NodeCheck
  /**
   * The day the last round of a node with words ended. A word missed on that
   * day or before it does not count for "needs another look"
   * (`needsAnotherLook`): the learner has gone through the node since.
   */
  roundOn?: Day
}

/**
 * The node check of a done grammar or phrases node: three questions of the
 * node, asked together in today's practice when the check is due. All three
 * right at the first try moves it one step on; any miss moves it back to the
 * first step.
 */
export interface NodeCheck {
  review: Review
  /**
   * The ids of the questions of the node's pool that the learner has been
   * asked: by a round of the node, or by a check. A check draws the others
   * first, so that the whole pool is used over time.
   */
  asked: string[]
  /**
   * How many checks in a row had a miss, up to the last one. A check with all
   * three right, and a new round of the node, start the count again.
   */
  missed: number
}

/** The two kinds of thing that a node has many of in review, as `NodeReview` and the saved progress name them. */
export const REVIEW_SLOTS = ['questions', 'words'] as const satisfies ReadonlyArray<keyof NodeReview>
type Slot = (typeof REVIEW_SLOTS)[number]

/**
 * Where a question is kept in the review of its node: a question about a
 * word, read or heard, under its word, and any other question of the pool
 * under its id. A made question about a sentence is kept nowhere: it is in
 * no pool to be asked from again, so a miss of it comes back in its round
 * or its session and is not a missed question of the node.
 */
function reviewedAs(question: Question): { slot: Slot; key: string } | undefined {
  if (isAboutAWord(question)) return { slot: 'words', key: question.word }
  return isMade(question) ? undefined : { slot: 'questions', key: question.id }
}

/**
 * The progress after one answer to a question of a node, given on `day`
 * outside the schedule: in a round, or in practice of the weak points.
 * `result` is `'right'` only for an answer right at the first try; right at
 * the second try is a miss.
 *
 * A miss is saved: the question, or for a vocabulary question its word, is a
 * weak point, due the next day. A weak point answered right on a later day
 * than its last answer is one right day on; after two such days it is no weak
 * point any more (`answeredOutOfTurn`). Anything else changes nothing.
 */
export function applyAnswer(
  progress: Progress,
  nodeId: string,
  question: Question,
  result: ReviewResult,
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Progress {
  const kept = reviewedAs(question)
  if (!kept) return progress
  const { slot, key } = kept
  const ofNode = progress.review[nodeId] ?? {}
  const before = ofNode[slot]?.[key]
  const after = answeredOutOfTurn(before, result, day, settings)
  if (after === before) return progress

  // A missed question is in review only while it is a weak point. A word stays in review.
  return putInReview(progress, nodeId, slot, key, after && (slot === 'words' || isWeakPoint(after)) ? after : undefined)
}

/**
 * The progress with one thing of a node in review as `review` says, or out
 * of review when there is none. What stays keeps its place, so a list of
 * weak points does not change its order with every answer.
 */
function putInReview(
  progress: Progress,
  nodeId: string,
  slot: Slot,
  key: string,
  review: Review | undefined,
): Progress {
  const ofNode = progress.review[nodeId] ?? {}
  const { [key]: _before, ...others } = ofNode[slot] ?? {}
  const things = review ? { ...ofNode[slot], [key]: review } : others
  const { [slot]: _slot, ...otherSlots } = ofNode
  return withReviewOf(progress, nodeId, Object.keys(things).length > 0 ? { ...ofNode, [slot]: things } : otherSlots)
}

/** The progress with this as what a node has in review. A node left with nothing in review has no entry. */
function withReviewOf(progress: Progress, nodeId: string, node: NodeReview): Progress {
  const { [nodeId]: _node, ...otherNodes } = progress.review
  const inReview = node.questions !== undefined || node.words !== undefined || node.check !== undefined
  return { ...progress, review: inReview ? { ...progress.review, [nodeId]: node } : otherNodes }
}

/**
 * One thing a learner has in review, with the node it belongs to: a word of
 * a done vocabulary node, a missed question, or the node check of a done
 * grammar or phrases node. It fits the schedule's functions (`dueOn`,
 * `questionsDue`, `drawSession`) as it is.
 */
export interface ThingInReview {
  nodeId: string
  kind: ReviewKind
  /** What it is: the id of the question, or the word. A node check, of which a node has one, is `NODE_CHECK_KEY`. */
  key: string
  review: Review
  /**
   * Only a node check has it: what the draw of its questions goes by. The
   * ids of the node's missed questions, which it asks first, and of the
   * questions the learner has been asked, which it asks last.
   */
  draws?: { missed: string[]; asked: string[] }
}

/** The key of a node check among the things in review: a node has one check, so it needs no name of its own. */
export const NODE_CHECK_KEY = 'check'

/**
 * Everything the learner has in review, node by node in the order the nodes
 * got their first thing in review; of a node its missed questions, then its
 * words, then its node check.
 */
export function thingsInReview(progress: Progress): ThingInReview[] {
  return Object.entries(progress.review).flatMap(([nodeId, { questions = {}, words = {}, check }]) => {
    const ofKind = (kind: ThingInReview['kind'], reviews: Record<string, Review>): ThingInReview[] =>
      Object.entries(reviews).map(([key, review]) => ({ nodeId, kind, key, review }))
    const ofCheck: ThingInReview[] = check
      ? [
          {
            nodeId,
            kind: 'node-check',
            key: NODE_CHECK_KEY,
            review: check.review,
            draws: { missed: Object.keys(questions), asked: check.asked },
          },
        ]
      : []
    return [...ofKind('missed-question', questions), ...ofKind('word', words), ...ofCheck]
  })
}

/**
 * A weak point: a question or a word in review that the learner missed and
 * has not yet answered right on two different later days (`isWeakPoint`).
 */
export type WeakPoint = ThingInReview

/** On how many later days a weak point has been answered right since it was last missed: none yet, or one. */
export function rightDaysOf(point: WeakPoint): number {
  // A miss is at the first step, and each right day is one step on.
  return point.review.step
}

/**
 * Every weak point of the learner, node by node in the order the nodes got
 * their first miss. A node check is never one: what it missed are questions,
 * and those are.
 */
export function weakPoints(progress: Progress): WeakPoint[] {
  return thingsInReview(progress).filter((thing) => thing.kind !== 'node-check' && isWeakPoint(thing.review))
}

/**
 * The weak points node by node, for the page that lists them: the published
 * nodes of the curriculum that have weak points, in curriculum order, each
 * with its own. A weak point of a node that the curriculum does not have (any
 * more), or has not published, is not listed; it stays saved.
 */
export function weakPointsByNode<Node extends CurriculumNode>(
  nodes: readonly Node[],
  progress: Progress,
): Array<{ node: Node; points: WeakPoint[] }> {
  const points = Map.groupBy(weakPoints(progress), (point) => point.nodeId)
  return nodes.flatMap((node) => {
    const ofNode = node.status === 'published' ? points.get(node.id) : undefined
    return ofNode ? [{ node, points: ofNode }] : []
  })
}

/**
 * The questions of a node's pool that ask a weak point: the missed question
 * itself, or for a word the questions about it (from German and into German).
 * None when the pool does not have it any more.
 */
export function questionsOfWeakPoint(point: WeakPoint, pool: readonly Question[]): Question[] {
  const slot = slotOf(point)
  if (!slot) return []
  return pool.filter((question) => {
    const kept = reviewedAs(question)
    return kept?.slot === slot && kept.key === point.key
  })
}

/** Practice of the weak points while it runs. Plain data, like the round it holds. */
export interface WeakPointsPractice {
  /** The weak point that each question of the round asks, in the order of the round's questions. */
  asked: WeakPoint[]
  /** The questions as a round (`of: 'practice'`): each answer is checked at once, and a miss is asked once more. */
  round: Round
}

/**
 * Practice of weak points, which a learner may start on any day: one question
 * for each of `points`, those due first before the others, as many as a
 * session holds at most. A word is asked by one of its questions, drawn each
 * time, and never into German where its node is recognise-only. `sources`
 * holds, by node id, what practice needs of each node; a weak point whose
 * node is not among them, or whose question is not in its pool (any more),
 * is not asked.
 *
 * Give every answer with `answerRound` on its `round`, and save it at once
 * with `applyPracticeAnswer`: a practice that is left keeps what was answered.
 */
export function practiceOfWeakPoints(
  points: readonly WeakPoint[],
  sources: Readonly<Record<string, PracticeSource>>,
  random: Random,
  settings: ReviewSettings = REVIEW_SETTINGS,
): WeakPointsPractice {
  const asked: WeakPoint[] = []
  const questions: Question[] = []
  for (const point of points.toSorted((one, other) => one.review.due - other.review.due)) {
    if (asked.length === settings.sessionSize) break
    const source = sources[point.nodeId]
    const candidates = source ? questionsOfWeakPoint(point, source.pool).filter((way) => canBeAsked(way, source)) : []
    const question = candidates[Math.floor(random() * candidates.length)]
    if (!question) continue
    asked.push(point)
    questions.push(asAsked(question, random))
  }
  return { asked, round: roundOf('practice', questions) }
}

/**
 * What the answer just given in a round means for review, and to which of
 * the round's questions: `'right'` only when it was right at the first try of
 * this asking. Undefined before the first answer, and while a near miss
 * waits for its second try: that asking is not decided yet.
 */
export function answerForReview(round: Round): { place: number; result: ReviewResult } | undefined {
  const last = round.answered.at(-1)
  if (!last || last.nearMiss) return undefined
  return { place: last.place, result: last.correct && !last.secondTry ? 'right' : 'miss' }
}

/**
 * The progress after the answer just given in practice of the weak points,
 * on `day`: `practice` is the practice after that answer. Each answer is
 * saved by itself (`applyAnswer`), so the practice need not be finished. The
 * right answer to a question that practice asks once more is given on the
 * day of its miss, and so does not count.
 */
export function applyPracticeAnswer(
  progress: Progress,
  practice: WeakPointsPractice,
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Progress {
  const given = answerForReview(practice.round)
  const point = given && practice.asked[given.place]
  const question = given && practice.round.questions[given.place]
  if (!given || !point || !question) return progress
  // The first answer to a question is a question answered on that day; a miss that is asked once more is the same one.
  const first = timesAsked(practice.round, given.place) === 1
  const counted = first ? countedOn(progress, day, { questions: 1 }) : progress
  return applyAnswer(counted, point.nodeId, question, given.result, day, settings)
}

// ---------------------------------------------------------------------------
// Today's practice: one short session of what is due
// ---------------------------------------------------------------------------

/**
 * What today's practice asks of: everything the learner has in review of the
 * published nodes of the curriculum. A thing of a node that the curriculum
 * does not have (any more), or has not published, cannot be asked; it stays
 * saved. With `asking`, how the learner can be asked at the moment,
 * `questionsDue(reviewable(nodes, progress, asking), day)` is the number
 * that the tree shows, and `drawSession(reviewable(nodes, progress, asking),
 * day, random)` the things of one session: both give the same `asking`, so
 * the number is of what a session asks.
 *
 * With `asking`, it leaves out what cannot be asked at all as things stand:
 * the node check of a conversation of whose lines nothing can be asked that
 * way (`waysOfConversationCheck`). So it is in simple German with listening
 * switched off, and in simple German for a conversation with no line short
 * enough to type. Such a check is neither counted as due nor drawn, so no
 * session is made of things it cannot ask. It stays in review, and is
 * counted and drawn again as soon as the way of asking allows a question.
 * Everything else can be asked one way or another.
 *
 * Without `asking`, this is everything in review, whatever can be asked:
 * the words a learner knows are counted from that.
 *
 * A conversation among `nodes` says by `lineToType` whether one of its
 * lines can be typed; one that does not say is taken to have such a line.
 * Every line can be chosen by its meaning and said in German.
 */
export function reviewable<Node extends CurriculumNode & Partial<Pick<NodeSummary, 'kind' | 'lineToType'>>>(
  nodes: readonly Node[],
  progress: Progress,
  asking?: Asking,
): ThingInReview[] {
  const published = new Map(nodes.filter((node) => node.status === 'published').map((node) => [node.id, node]))
  const cannotBeAsked = (node: Node): boolean => {
    if (asking === undefined || node.kind !== 'conversation') return false
    const isMade = (way: (typeof WAYS_OF_A_LINE)[number]) => way !== 'hear-and-type' || node.lineToType !== false
    return waysOfConversationCheck((way) => isMade(way) && canBeAskedNow(way, asking)).length === 0
  }
  return thingsInReview(progress).filter((thing) => {
    const node = published.get(thing.nodeId)
    return node !== undefined && !(thing.kind === 'node-check' && cannotBeAsked(node))
  })
}

/** What practice of the weak points needs of a node to ask about its things in review. */
export interface PracticeSource {
  /** The pool of the node as it is now. */
  pool: readonly Question[]
  /** The node is recognise-only: its words are never asked into German. */
  recogniseOnly: boolean
}

/** What a session needs of a node to ask about its things in review. */
export interface SessionSource extends PracticeSource {
  /**
   * The made questions of the node that can be asked now (`askable`): with
   * them a word is also asked by ear, and a node check asks one of them
   * from its second check on. Left out or empty, the session asks what is
   * written only.
   */
  made?: readonly MadeQuestion[]
  /**
   * The node is a conversation (spec #248): it has no pool, and its node
   * check asks three of the questions made from its lines, among `made`
   * (`questionsOfConversationCheck`).
   */
  conversation?: boolean
}

/**
 * What a session needs of a conversation to ask its node check: `made` is
 * the questions made from its lines that can be asked now (`askable`). A
 * conversation has no pool, and its lines are asked to be produced.
 */
export function conversationSource(made: readonly MadeQuestion[]): SessionSource {
  return { pool: [], recogniseOnly: false, conversation: true, made }
}

/** One session of today's practice while it runs. Plain data, like the round it holds. */
export interface Session {
  /** The thing in review that each question of the round asks about, in the order of the round's questions. */
  asked: ThingInReview[]
  /** The questions as a round (`of: 'practice'`): each answer is checked at once, and a miss is asked once more. */
  round: Round
  /**
   * The things the session was given that their node does not have any
   * more: a question taken out of its pool, a word taken out of its node.
   * They can never be asked, and would be due for ever: take them out of
   * review (`takeOutOfReview`).
   */
  gone: ThingInReview[]
}

/**
 * The ways a word is asked in review, as the types of its questions, in the
 * order in which they take turns: by its meaning (read the word, choose its
 * meaning), by ear (hear the word, choose its meaning), then into German
 * (read the meaning, type the word with its article).
 */
const WAYS_OF_A_WORD = ['meaning-of-word', 'hear-a-word', 'word-for-meaning'] as const satisfies ReadonlyArray<
  Question['type']
>

/** The ways that ask the learner to produce the word. A recognise-only node is never asked so. */
const WAYS_THAT_PRODUCE: ReadonlyArray<Question['type']> = ['word-for-meaning']

/** Whether review may ask this question of a node: a recognise-only node is never asked to produce a word. */
function canBeAsked(question: Question, { recogniseOnly }: Pick<PracticeSource, 'recogniseOnly'>): boolean {
  return !(recogniseOnly && WAYS_THAT_PRODUCE.includes(question.type))
}

/**
 * The question that review asks about a thing now, from the pool of its
 * node. A missed question is asked as it was. A word is asked in the way
 * whose turn it is, and the step of the word says whose: every right answer
 * is one step on, and so one way on. The count is laid so that a word at the
 * first step, which is where a miss puts it, is asked into German: a word
 * missed, also by ear, or right only at the second try, comes back the next
 * day with its article and its spelling asked for. Undefined when the node
 * does not have the thing any more.
 *
 * The ways that take turns are the ways the word can be asked now. By ear is
 * one of them when the source has the made question of the word; with
 * listening switched off the other two take turns, as do by meaning and by
 * ear in a recognise-only node, which is never asked into German.
 */
function questionInReview(
  thing: ThingInReview,
  { pool, recogniseOnly, made = [] }: SessionSource,
): Question | undefined {
  const written = questionsOfWeakPoint(thing, pool)
  if (thing.kind !== 'word') return written[0]
  // A word that its node does not have any more is not asked by ear either.
  const heard =
    written.length > 0 ? made.filter((question) => isAboutAWord(question) && question.word === thing.key) : []
  const candidates = [...written, ...heard].filter((question) => canBeAsked(question, { recogniseOnly }))
  const ways = WAYS_OF_A_WORD.filter((way) => candidates.some((question) => question.type === way))
  const turn = ways[(thing.review.step + ways.length - 1) % ways.length]
  return candidates.find((question) => question.type === turn)
}

/**
 * The questions that a node check asks now, from the pool of its node: three
 * of them, or the whole pool when it is smaller. Its missed questions come
 * first (the ones the node has in review), then the questions the learner
 * was never asked, then any other; within each of the three the dice decide.
 * A question that the session asks by itself (`alone`: a missed question
 * that is due) is taken only when nothing else is left, so a session does
 * not ask it twice.
 *
 * From the second check of a node on, the last of the three is a made
 * question of the node (`madeQuestionOfCheck`), where one can be asked.
 */
/** Which questions of its pool a node check takes first, in this order: see `questionsOfCheck`. */
const TURNS_IN_A_CHECK = ['missed', 'never asked', 'asked', 'asked alone'] as const

function questionsOfCheck(
  check: ThingInReview,
  source: SessionSource,
  alone: ReadonlySet<string>,
  random: Random,
  { questionsPerCheck }: ReviewSettings,
): Question[] {
  const { pool } = source
  const missed = new Set(check.draws?.missed)
  const asked = new Set(check.draws?.asked)
  const turnOf = (question: Question): (typeof TURNS_IN_A_CHECK)[number] => {
    if (alone.has(question.id)) return 'asked alone'
    if (missed.has(question.id)) return 'missed'
    return asked.has(question.id) ? 'asked' : 'never asked'
  }
  const written = TURNS_IN_A_CHECK.flatMap((turn) =>
    inDrawnOrder(
      pool.filter((question) => turnOf(question) === turn),
      random,
    ),
  )
  // A node without written questions is not checked, whatever was made of its examples.
  const made = written.length > 0 ? madeQuestionOfCheck(check, source, random) : undefined
  return made ? [...written.slice(0, questionsPerCheck - 1), made] : written.slice(0, questionsPerCheck)
}

/**
 * The made questions that ask the learner to produce a sentence, in the
 * order in which they take turns in the checks of a node: type what is
 * heard, then say what is read in the learner's language.
 */
const SENTENCES_TO_PRODUCE = MADE_QUESTION_TYPES.filter((type) => MADE_QUESTIONS[type].askedIn === 'check')

/**
 * The made question of a node check, from the made questions of its node
 * that can be asked now (`SessionSource.made`). The first check of a node
 * has none: only a check that was decided before (passed or missed) asks
 * one, as the last of its three questions.
 *
 * "Hear and type" and "say it in German" take turns, and the step of the
 * check says whose turn it is, so nothing more is saved for it: a check
 * that was just missed hears and types, and each passed check is one step
 * and one way on. Where only one of the two can be asked (listening is
 * switched off, or the learner reads in simple German), it has every turn.
 * The sentence is drawn anew each time.
 *
 * A recognise-only node is never asked to produce: its check hears a
 * sentence and chooses its meaning, where it can. With nothing to ask, the
 * check asks written questions only.
 */
function madeQuestionOfCheck(check: ThingInReview, source: SessionSource, random: Random): Question | undefined {
  if (check.review.last === undefined) return undefined
  const made = source.made ?? []
  const ofType = (type: Question['type']) => made.filter((question) => question.type === type)
  const ways = source.recogniseOnly ? [] : SENTENCES_TO_PRODUCE.filter((way) => ofType(way).length > 0)
  const candidates = ofType(ways[check.review.step % ways.length] ?? 'hear-and-choose')
  return candidates[Math.floor(random() * candidates.length)]
}

/**
 * The ways the node check of a conversation asks a line, in the order in
 * which the check asks them: by ear for its meaning, by ear to type it, and
 * from its translation into German.
 */
const WAYS_OF_A_LINE = ['hear-and-choose', 'hear-and-type', 'say-it-in-german'] as const satisfies ReadonlyArray<
  MadeQuestion['type']
>

/** The way that a check asks a second time when the conversation has no line short enough to type. */
const WAY_WITHOUT_A_SHORT_LINE: (typeof WAYS_OF_A_LINE)[number] = 'hear-and-choose'

/**
 * The ways in which the node check of a conversation asks its lines, in
 * their order, where `canAsk` says which ways there are to ask: those that
 * have a question made from a line and can be asked as things stand.
 *
 * It is the three ways of a line. A check with no line to type asks a
 * second "hear and choose" in that place. A way that cannot be asked is
 * left out, and nothing takes its place. None at all: the check cannot be
 * asked as things stand, and `reviewable` leaves it out.
 */
function waysOfConversationCheck(
  canAsk: (way: (typeof WAYS_OF_A_LINE)[number]) => boolean,
): Array<(typeof WAYS_OF_A_LINE)[number]> {
  return WAYS_OF_A_LINE.map((way) => (way === 'hear-and-type' && !canAsk(way) ? WAY_WITHOUT_A_SHORT_LINE : way)).filter(
    canAsk,
  )
}

/** The line of its conversation that a made question was made from. Undefined for a question made from an example or a word. */
function lineOf(question: MadeQuestion): number | undefined {
  return 'line' in question ? question.line : undefined
}

/**
 * The questions that the node check of a conversation asks now, from the
 * made questions of the conversation that can be asked now
 * (`SessionSource.made`): three of them, made from three different lines,
 * one in each way (`WAYS_OF_A_LINE`). The dice choose the lines, anew for
 * every check; the first check asks them like every later one, since a
 * conversation has no written question to ask first.
 *
 * A conversation without a line of eight words at most has nothing to type:
 * its check asks a second "hear and choose" in that place.
 *
 * A way that cannot be asked as things stand is left out, and nothing takes
 * its place (`waysOfConversationCheck`): with listening switched off the
 * check asks only the line to say in German, which needs no sound; in
 * simple German, which has no translation, only the line to type. With
 * both at once, or in simple German with no line to type, there is nothing
 * to ask: `reviewable` leaves such a check out, so no session is given it.
 * A session that is given it all the same asks nothing of it, and nothing
 * of it is gone (`Session.gone`).
 */
function questionsOfConversationCheck(
  source: SessionSource,
  random: Random,
  { questionsPerCheck }: ReviewSettings,
): Question[] {
  const made = source.made ?? []
  const inWay = (way: MadeQuestion['type']) => made.filter((question) => question.type === way)
  const places = waysOfConversationCheck((way) => inWay(way).length > 0).map((way, place) => ({
    place,
    candidates: inWay(way),
  }))
  // The way with the fewest lines to choose from takes its line first, so that the others still find one.
  const taken = new Set<number | undefined>()
  const drawn = new Map<number, Question>()
  for (const { place, candidates } of [...places].sort(
    (one, other) => one.candidates.length - other.candidates.length,
  )) {
    const free = candidates.filter((question) => !taken.has(lineOf(question)))
    const question = free[Math.floor(random() * free.length)]
    if (!question) continue
    taken.add(lineOf(question))
    drawn.set(place, question)
  }
  return places.flatMap(({ place }) => drawn.get(place) ?? []).slice(0, questionsPerCheck)
}

/** The questions that review asks about a thing now: one, or for a node check its three. None when the node does not have the thing any more. */
function questionsInReview(
  thing: ThingInReview,
  source: SessionSource,
  things: readonly ThingInReview[],
  random: Random,
  settings: ReviewSettings,
): Question[] {
  if (thing.kind !== 'node-check') return [questionInReview(thing, source)].flatMap((question) => question ?? [])
  if (source.conversation) return questionsOfConversationCheck(source, random, settings)
  const alone = things.filter((other) => other.nodeId === thing.nodeId && other.kind === 'missed-question')
  return questionsOfCheck(thing, source, new Set(alone.map((other) => other.key)), random, settings)
}

/**
 * A session of today's practice: one question for each of `things`, in their
 * order, and for a node check its three, one after the other. `things` is
 * what `drawSession` gave: what is due, the most overdue first, 30 questions
 * at most. `sources` holds, by node id, what the session needs of each node;
 * a thing whose node is not among them is not asked.
 *
 * Give every answer with `answerRound` on its `round`, and save it at once
 * with `applySessionAnswer`: a session that is left keeps what was answered.
 * A near miss gets its second try as in any round.
 */
export function startSession(
  things: readonly ThingInReview[],
  sources: Readonly<Record<string, SessionSource>>,
  random: Random,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Session {
  const asked: ThingInReview[] = []
  const questions: Question[] = []
  const gone: ThingInReview[] = []
  for (const thing of things) {
    const source = sources[thing.nodeId]
    if (!source) continue
    const ofThing = questionsInReview(thing, source, things, random, settings)
    // The check of a conversation that asks nothing now can be asked another way later: it is not gone.
    if (ofThing.length === 0 && !(source.conversation && thing.kind === 'node-check')) gone.push(thing)
    for (const question of ofThing) {
      asked.push(thing)
      questions.push(asAsked(question, random))
    }
  }
  return { asked, round: roundOf('practice', questions), gone }
}

/**
 * Whether a session of these things asks by ear: whether one of its
 * questions plays a recording. Give it the sources with the made questions
 * that can be asked while listening is switched on. Only such a session has
 * a use for the switch: a first node check, a missed question, and a check
 * whose turn it is to say a sentence in German play nothing.
 */
export function sessionAsksByEar(
  things: readonly ThingInReview[],
  sources: Readonly<Record<string, SessionSource>>,
  settings: ReviewSettings = REVIEW_SETTINGS,
): boolean {
  // Which question each thing gets does not depend on the dice: they only choose among questions of one kind.
  const { round } = startSession(things, sources, () => 0, settings)
  return round.questions.some(isHeardQuestion)
}

/**
 * Whether a session can go on as things stand now (the learner changed the
 * language in the middle of it): whether every question that it still has
 * to ask can be asked (`askable`). In simple German a sentence to say in
 * German, or to hear and choose the meaning of, cannot. A session that
 * cannot go on is drawn again from what is still due: every answer was
 * saved as it was given. What has been answered is done with, so a session
 * with nothing of the kind left to ask goes on.
 */
export function sessionCanGoOn(session: Pick<Session, 'round'>, asking: Asking): boolean {
  const open = session.round.queue.flatMap((place) => session.round.questions[place] ?? [])
  return askable(open, asking).length === open.length
}

/**
 * The progress after the answer just given in a session, on `day`: `session`
 * is the session after that answer. The thing it asked about is reviewed
 * (`reviewed`): right at the first try, it is one step on and due after the
 * gap of that step, counted from `day`, however late the answer comes; a
 * miss, also a word right only at the second try, is back at the first step
 * and due the next day. A word stays in review at its step. A missed
 * question leaves review when it stops being a weak point: after the right
 * answers of two days. A node check is reviewed by its three answers
 * together (`afterCheckAnswer`).
 *
 * Nothing changes while a near miss waits for its second try, and nothing
 * when the session asks a miss once more: the miss was saved when it was
 * made, and the answer after it, given on the same day, does not undo it.
 */
export function applySessionAnswer(
  progress: Progress,
  session: Session,
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Progress {
  const given = answerForReview(session.round)
  const thing = given && session.asked[given.place]
  if (!given || !thing) return progress
  if (timesAsked(session.round, given.place) > 1) return progress
  // It is one question answered on that day, whatever it does to review.
  const counted = countedOn(progress, day, { questions: 1 })
  const slot = slotOf(thing)
  if (!slot) return afterCheckAnswer(counted, session, thing, given, day, settings)
  const now = counted.review[thing.nodeId]?.[slot]?.[thing.key]
  // It left review since the session began (its node was un-marked): there is nothing to count the answer for.
  if (!now) return counted
  const after = reviewed(now, given.result, day, settings)
  return putInReview(counted, thing.nodeId, slot, thing.key, slot === 'words' || isWeakPoint(after) ? after : undefined)
}

/**
 * The progress after the answer just given to a question of a node check,
 * the first time the session asks it.
 *
 * The question counts as asked, and the answer counts for the question as
 * an answer of a round does (`applyAnswer`): a miss is saved, so the
 * question is a weak point, in review by itself and due the next day; a
 * right answer is one right day for a question that was one.
 *
 * The made question of a check is in no pool: it does not count as asked,
 * and a miss of it is no missed question of the node. It counts for the
 * check like the others, and a sentence heard and answered right is one of
 * the sentences understood by ear (`understoodByEar`).
 *
 * The check itself is reviewed once: back to the first step at its first
 * miss, or one step on when the last of its answers is in and all were
 * right. Until then it stays due, so a session that is left before then
 * leaves the check to the next one.
 */
function afterCheckAnswer(
  progress: Progress,
  session: Session,
  check: ThingInReview,
  given: { place: number; result: ReviewResult },
  day: Day,
  settings: ReviewSettings,
): Progress {
  const question = session.round.questions[given.place]
  // It left review since the session began (its node was un-marked): there is nothing to count the answer for.
  if (!question || !progress.review[check.nodeId]?.check) return progress
  const answered = applyAnswer(progress, check.nodeId, question, given.result, day, settings)
  const saved = given.result === 'right' ? understoodByEar(answered, question) : answered
  const ofNode = saved.review[check.nodeId] ?? {}
  const now = ofNode.check
  if (!now) return saved

  // How the first asking of each question of this check went, as far as they are answered.
  const results = session.asked.flatMap((asked, place) => {
    if (asked.nodeId !== check.nodeId || asked.kind !== 'node-check') return []
    const first = session.round.answered.find((answer) => answer.place === place && !answer.nearMiss)
    return [first && (first.correct && !first.secondTry ? 'right' : 'miss')]
  })
  const firstMiss = given.result === 'miss' && results.filter((result) => result === 'miss').length === 1
  const passed = results.every((result) => result === 'right')
  const after: NodeCheck = {
    review: firstMiss || passed ? reviewed(now.review, passed ? 'right' : 'miss', day, settings) : now.review,
    // "Asked" names questions of the pool, which a later check then draws last. A made question is in no pool.
    asked: isMade(question) || now.asked.includes(question.id) ? now.asked : [...now.asked, question.id],
    missed: firstMiss ? now.missed + 1 : passed ? 0 : now.missed,
  }
  return { ...saved, review: { ...saved.review, [check.nodeId]: { ...ofNode, check: after } } }
}

/** Where a thing in review is kept in the review of its node. A node check, of which a node has one, has no such place. */
function slotOf(thing: ThingInReview): Slot | undefined {
  if (thing.kind === 'node-check') return undefined
  return thing.kind === 'word' ? 'words' : 'questions'
}

/** The progress without these things in review. Everything else stays as it is. */
export function takeOutOfReview(progress: Progress, things: readonly ThingInReview[]): Progress {
  return things.reduce((now, thing) => {
    const slot = slotOf(thing)
    if (slot) return putInReview(now, thing.nodeId, slot, thing.key, undefined)
    const { check: _check, ...ofNode } = now.review[thing.nodeId] ?? {}
    return withReviewOf(now, thing.nodeId, ofNode)
  }, progress)
}

/**
 * Whether a done node "needs another look": the learner keeps missing it in
 * review, so its page is worth reading again. The node stays done.
 *
 * A grammar or phrases node needs it when two node checks in a row had a
 * miss. Passing its next check takes the mark away, and so does finishing a
 * new round of the node.
 *
 * A vocabulary node needs it when a third or more of its words were missed
 * at their last review. A round is no review: the words it missed do not
 * count, whether it has ended or not (`Review.inRound`), and neither does
 * any miss up to the day of the node's last round.
 * So the mark goes when enough of the words are answered right again, and
 * when the learner finishes a new round.
 */
export function needsAnotherLook(progress: Progress, nodeId: string): boolean {
  if (!isDone(progress, nodeId)) return false
  const { check, words = {}, roundOn } = progress.review[nodeId] ?? {}
  if (check && check.missed >= CHECKS_MISSED_TO_LOOK_AGAIN) return true
  const all = Object.values(words)
  const missed = all.filter(
    (word) =>
      word.last === 'miss' &&
      !word.inRound &&
      (roundOn === undefined || word.lastOn === undefined || word.lastOn > roundOn),
  )
  return missed.length > 0 && missed.length * LOOK_AGAIN_AT_ONE_WORD_IN >= all.length
}

// ---------------------------------------------------------------------------
// Done nodes from before review existed
// ---------------------------------------------------------------------------

/** What the rules of the older nodes need to know about a node of the curriculum. A node summary of the content index fits. */
type NodeOfAKind = CurriculumNode & Pick<NodeSummary, 'kind'>

/** The kinds of node that are never among the done nodes from before review existed. */
const NEVER_WAITS_FOR_REVIEW: ReadonlyArray<NodeSummary['kind']> = ['exam-part']

/**
 * Whether a node waits to enter review: it is done and could be in review,
 * and has neither words nor a node check there. That is a node done before
 * review existed, since a round puts its node into review when it ends
 * (`applyRound`), or a conversation done before a done conversation entered
 * review (`applyConversation`). An exam part is never in review, and a node
 * that is not published cannot be asked.
 */
function waitsForReview(node: NodeOfAKind, progress: Progress): boolean {
  if (node.status !== 'published' || NEVER_WAITS_FOR_REVIEW.includes(node.kind) || !isDone(progress, node.id)) {
    return false
  }
  const { check, words } = progress.review[node.id] ?? {}
  return check === undefined && words === undefined
}

/**
 * The done nodes from before review existed that may enter review on `day`,
 * in curriculum order: five a day (`olderNodesPerDay`), less those that
 * entered on that day already. `nodes` is every node in curriculum order.
 * So a learner with a long list of done nodes is not buried on the first
 * day. The days count as the learner comes: a day without the app lets no
 * node in.
 */
export function olderNodesEntering<Node extends NodeOfAKind>(
  nodes: readonly Node[],
  progress: Progress,
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Node[] {
  const { olderNodes } = progress
  const room = settings.olderNodesPerDay - (olderNodes?.day === day ? olderNodes.entered : 0)
  return nodes.filter((node) => waitsForReview(node, progress)).slice(0, Math.max(room, 0))
}

/**
 * The progress after the older nodes of `day` entered review
 * (`olderNodesEntering`). `pools` holds the pool of each of them by its id.
 * A node enters as on the day it is done (`enterReview`), but due at once:
 * a vocabulary node with every word, a grammar or phrases node with its
 * node check. What it has in review already, its saved misses, stays.
 *
 * A node whose pool is not among `pools` waits, and takes none of the day's
 * places: it is the first to enter when its pool is at hand. A conversation
 * has no pool and needs none: it enters with its node check. When no node
 * enters, the given progress comes back as it is.
 */
export function enterOlderNodes<Node extends NodeOfAKind>(
  progress: Progress,
  nodes: readonly Node[],
  pools: Readonly<Record<string, readonly Question[]>>,
  day: Day,
  settings: ReviewSettings = REVIEW_SETTINGS,
): Progress {
  let now = progress
  let entered = progress.olderNodes?.day === day ? progress.olderNodes.entered : 0
  for (const node of olderNodesEntering(nodes, progress, day, settings)) {
    const first = olderNodeEnteringReview(day, settings)
    const after =
      node.kind === 'conversation'
        ? withNodeCheck(now, node.id, first)
        : enterReviewAs(now, node.id, pools[node.id] ?? [], first)
    if (after !== now) entered += 1
    now = after
  }
  return now === progress ? progress : { ...now, olderNodes: { day, entered } }
}

// ---------------------------------------------------------------------------
// Finding the way: a node's state, the next recommended node, counts
// ---------------------------------------------------------------------------

/** Where a learner stands with one node. "Coming soon" is not a state: it is the node's status in the content. */
export type NodeState = 'not-started' | 'in-progress' | 'done'

/**
 * A node is in progress when a result is recorded for it and it is not
 * done: a practice task not passed, a score entered under the pass mark, or
 * a done node un-marked. A round is recorded only when it ends, and then
 * the node is done. Reading a page starts nothing: only a result does.
 */
export function nodeState(progress: Progress, nodeId: string): NodeState {
  const { done, attempts } = nodeProgress(progress, nodeId)
  if (done) return 'done'
  return attempts > 0 ? 'in-progress' : 'not-started'
}

/**
 * The progress after the learner un-marked a done node, to come back to a
 * topic they have forgotten. The node is not done any more, and it leaves
 * review: its saved misses are removed, since review follows what the
 * learner counts as learned. Everything else recorded for it stays, so it
 * reads as in progress. A node that is not done is left as it is. Returns
 * new progress and leaves the given one untouched.
 */
export function unmarkDone(progress: Progress, nodeId: string): Progress {
  const before = nodeProgress(progress, nodeId)
  if (!before.done) return progress
  const { [nodeId]: _review, ...review } = progress.review
  return { ...progress, nodes: { ...progress.nodes, [nodeId]: { ...before, done: false } }, review }
}

/** What the rules below need to know about a node of the curriculum. A node summary of the content index fits. */
export interface CurriculumNode {
  id: string
  status: NodeStatus
}

/**
 * The next recommended node: the earliest node in the curriculum order that
 * is published and not done, whatever its kind or level. `curriculum` is
 * every node in curriculum order, as the content index lists them. Undefined
 * when every published node is done, or when nothing is published.
 *
 * It only recommends. Nothing is ever locked: any published node can be
 * opened and tested at any time.
 */
export function nextRecommended<Node extends CurriculumNode>(
  curriculum: readonly Node[],
  progress: Progress,
): Node | undefined {
  return curriculum.find((node) => node.status === 'published' && !isDone(progress, node.id))
}

/**
 * Where the learner is on the way through the curriculum: at the next
 * recommended node, or, when every published node is done, at the first node
 * that is still to be written. Undefined when every node is done: the learner
 * is past the last node, at the exam.
 */
export function youAreHere<Node extends CurriculumNode>(
  curriculum: readonly Node[],
  progress: Progress,
): Node | undefined {
  return nextRecommended(curriculum, progress) ?? curriculum.find((node) => !isDone(progress, node.id))
}

/**
 * The vocabulary nodes the learner has started, in curriculum order: the
 * published ones that are done or in progress (`nodeState`). These are the
 * nodes whose words go into one Anki file. Opening a page starts nothing.
 */
export function startedVocabulary<Node extends CurriculumNode & Pick<NodeSummary, 'kind'>>(
  curriculum: readonly Node[],
  progress: Progress,
): Node[] {
  return curriculum.filter(
    (node) =>
      node.kind === 'vocabulary' && node.status === 'published' && nodeState(progress, node.id) !== 'not-started',
  )
}

export interface NodeCounts {
  /** Every node counted, written or not. */
  total: number
  done: number
  /** Every node that is not done. `done + remaining` is `total`. */
  remaining: number
  /** How many of the remaining nodes are not written yet, so cannot be done today. */
  comingSoon: number
}

/**
 * Done and remaining nodes among `nodes`: pass the nodes of one level, of one
 * kind or of one chapter to count that part of the tree.
 *
 * A "coming soon" node counts as remaining. The counts measure the way to the
 * exam, so one done node out of 212 is "1 done, 211 left" even while only that
 * one is written; `comingSoon` says how many of the 211 have to wait. A
 * conversation counts like any node here; whether a chapter is finished is
 * `finishedChapters`, which leaves the chapter's conversation aside.
 */
export function countNodes(nodes: readonly CurriculumNode[], progress: Progress): NodeCounts {
  const done = nodes.filter((node) => isDone(progress, node.id)).length
  const comingSoon = nodes.filter((node) => node.status === 'coming-soon' && !isDone(progress, node.id)).length
  return { total: nodes.length, done, remaining: nodes.length - done, comingSoon }
}

/** What the rules of the chapters need to know about a node. A node summary of the content index fits. */
type NodeOfAChapter = CurriculumNode & Pick<NodeSummary, 'chapter'> & { kind?: NodeSummary['kind'] }

/**
 * Whether a node decides if its chapter is finished: every node but a
 * conversation. A conversation ends a chapter of another kind and may be
 * published long after it, so it never takes a finished chapter away.
 */
function decidesItsChapter(node: NodeOfAChapter): boolean {
  return node.kind !== 'conversation'
}

/**
 * The chapters the learner has finished, by id, in curriculum order: a
 * chapter is finished when every one of its nodes is done, its conversation
 * aside. `nodes` is every node in curriculum order, as the content index
 * lists them. A chapter with a node that is coming soon is not finished, as
 * `countNodes` counts such a node as remaining: there is more of the chapter
 * to learn. A conversation is the one exception: coming soon, published or
 * done, it changes nothing here, and it finishes no chapter by itself. The
 * progress page shows the "you can now" lines of these chapters.
 */
export function finishedChapters<Node extends NodeOfAChapter>(nodes: readonly Node[], progress: Progress): string[] {
  const finished = new Map<string, boolean>()
  for (const node of nodes.filter(decidesItsChapter)) {
    finished.set(node.chapter, (finished.get(node.chapter) ?? true) && isDone(progress, node.id))
  }
  return [...finished].filter(([, allDone]) => allDone).map(([chapter]) => chapter)
}

/**
 * The chapter that a test of `nodeId` has just finished, by id: `progress`
 * is the progress after the test, and `wasDone` says whether the node was
 * done before it. Undefined when the test finished no chapter: the node was
 * done already, so its chapter was finished before or is still not; the
 * test did not make the node done; the chapter has another node to do; or
 * the node is a conversation, which finishes no chapter.
 * A test's result shows the "you can now" line of this chapter.
 */
export function chapterFinishedWith<Node extends NodeOfAChapter>(
  nodes: readonly Node[],
  progress: Progress,
  nodeId: string,
  wasDone: boolean,
): string | undefined {
  const node = nodes.find((candidate) => candidate.id === nodeId)
  if (wasDone || node === undefined || !decidesItsChapter(node)) return undefined
  return finishedChapters(nodes, progress).includes(node.chapter) ? node.chapter : undefined
}

/**
 * The conversation that a chapter offers the learner: the chapter's
 * conversation, when it is published and not done. `nodes` is every node, as
 * the content index lists them. Undefined when the chapter has no
 * conversation, when that is coming soon, and when the learner has done it.
 * Where the "you can now" line of a finished chapter is shown, the learner
 * is offered this conversation, to do at once what the line says.
 */
export function conversationToOffer<Node extends NodeOfAChapter>(
  nodes: readonly Node[],
  progress: Progress,
  chapter: string,
): Node | undefined {
  return nodes.find(
    (node) =>
      node.chapter === chapter &&
      node.kind === 'conversation' &&
      node.status === 'published' &&
      !isDone(progress, node.id),
  )
}

// ---------------------------------------------------------------------------
// Scores that the learner types in (writing and speaking)
// ---------------------------------------------------------------------------

/** An entered score passes at 90%, the pass mark of an exam part. */
export function scorePasses(score: number): boolean {
  return score >= passMark(MAXIMUM_SCORE)
}

/** The scores entered for a node, oldest first. Empty when there is none yet. */
export function enteredScores(progress: Progress, nodeId: string): number[] {
  return nodeProgress(progress, nodeId).scores ?? []
}

/**
 * The progress after the learner entered a score out of 100 for a node. The
 * score is kept; 90 or more marks the node done; a lower score never changes
 * a done node. Returns new progress and leaves the given one untouched. The
 * node counts for `day` when this made it done (`applyAttempt`).
 */
export function applyEnteredScore(progress: Progress, nodeId: string, score: number, day?: Day): Progress {
  const after = applyAttempt(progress, nodeId, { passed: scorePasses(score) }, day)
  const node = nodeProgress(after, nodeId)
  return { ...after, nodes: { ...after.nodes, [nodeId]: { ...node, scores: [...(node.scores ?? []), score] } } }
}
