import type { ChoosableVoice } from '../content-model/audio.ts'
import type {
  ExamAudience,
  ExamLinkKind,
  NodeKind,
  PatternRole,
  Question,
  RichText,
  SelfMark,
  WordClass,
} from '../content-model/index.ts'
import type { BookProblem } from '../content-model/pack.ts'
import type { AnswerNote, ExamModule } from '../learning-engine/index.ts'

/** The word classes, as a word list names the class of each word. */
const wordClasses = {
  noun: 'noun',
  verb: 'verb',
  adjective: 'adjective',
  adverb: 'adverb',
  pronoun: 'pronoun',
  article: 'article',
  preposition: 'preposition',
  conjunction: 'conjunction',
  numeral: 'number',
  particle: 'particle',
  interjection: 'interjection',
  phrase: 'phrase',
  abbreviation: 'abbreviation',
  affix: 'word part',
} satisfies Record<WordClass, string>

/** "on 2 later days": on how many later days something has to be answered right. */
const laterDays = (days: number) => (days === 1 ? '1 later day' : `${days} later days`)

/**
 * Every word the interface shows. Components never hold their own wording;
 * they read it from here through `useLanguage()`.
 *
 * To add a string: add it here in English, then to `strings.fa.ts` (Persian)
 * and `strings.de.ts` (simple German, about A2 level). `pnpm check` fails
 * until all three have it. A string that holds a number is a function, so
 * that Persian can write the number in Persian digits.
 */
export const en = {
  appName: 'deutsch-tree',
  /** The page's description, for search engines and link previews. */
  appDescription:
    'Everything from zero to the Goethe B1 exam as a tree of small topics, each with an explanation and a test.',
  // The bar at the top of a browser tab that recommends installing the app, with the steps for the
  // browser it is open in. "Not now" is notNow below.
  installBar: 'Install Deutsch Tree',
  installWhy:
    'Installing Deutsch Tree is recommended: it opens like an app, works offline and keeps your progress safe.',
  installStepsIos: 'Tap Share, then Add to Home Screen.',
  installStepsMac: 'In the menu bar, choose File, then Add to Dock.',
  install: 'Install',
  language: 'Language',
  /** A whole number as this language writes it. Use it for every number shown on its own. */
  number: (value: number) => String(value),
  loading: 'Loading…',
  loadFailed: 'This page could not be loaded. Check your connection and try again.',
  tryAgain: 'Try again',

  treeTitle: 'German from zero to B1',
  treeIntro:
    'Everything you need for the Goethe B1 exam, as one tree of small topics. Each topic has a short explanation and a test.',
  levels: 'Levels',
  routeStart: 'Start',
  routeExam: 'Exam',
  levelNames: { A1: 'Beginner', A2: 'Elementary', B1: 'Intermediate' } as Record<string, string | undefined>,
  topicCount: (count: number) => (count === 1 ? '1 topic' : `${count} topics`),
  kinds: {
    grammar: 'Grammar',
    vocabulary: 'Vocabulary',
    phrases: 'Phrases',
    'exam-part': 'Exam parts',
    conversation: 'Conversations',
  } satisfies Record<NodeKind, string>,
  start: 'Start',
  comingSoon: 'Coming soon',
  /** A topic that the exam only asks the learner to understand, never to use. */
  recogniseOnly: 'Recognise only',
  recogniseOnlyNote: 'You only need to understand this when you read or hear it. You do not need to use it yourself.',
  recogniseOnlyTest: 'This test only asks whether you understand the form. You never have to write it yourself.',
  done: 'Done',
  /** The mark of a done topic that the learner keeps missing in review, in its row on the tree: its page is worth reading again. */
  needsAnotherLook: 'Needs another look',
  /** The state word of a topic that is in progress, as the tree writes it. */
  continueTopic: 'Continue',

  // Finding the way in the tree: the first visit, the next topic, the filter and the counts.
  howItWorks: 'How it works',
  firstSteps: {
    pick: 'Pick a topic.',
    read: 'Read it, or go straight to the test.',
    finish: 'Answer every question of its test right and the topic is done. A question you miss comes back.',
  },
  gotIt: 'Got it',
  yourNextTopic: 'Your next topic',
  nothingNext: 'You have done every topic that is written so far. New topics appear in the tree when they are ready.',
  youAreHere: 'You are here',
  kindsOfTopic: 'Kinds of topic',
  allKinds: 'All kinds',
  doneCount: (done: number) => `${done} done`,
  /** Topics that are not done yet, written or not. */
  leftCount: (left: number) => `${left} left`,
  /** The counts of a level: done, left, and how many of those left are not written yet. */
  countsSummary: (done: number, left: number, comingSoon: number) =>
    comingSoon === 0 ? `${done} done · ${left} left` : `${done} done · ${left} left, ${comingSoon} of them coming soon`,
  doneOfTotal: (done: number, total: number) => `${done} of ${total} done`,
  comingSoonCount: (count: number) => `${count} coming soon`,
  noTopicsHere: 'This level has no topics of this kind.',

  // A topic's page: what it builds on, and un-marking.
  buildsOn: 'Builds on',
  buildsOnNote: 'Nothing is locked. These topics help if this one feels too hard.',
  unmark: 'Mark as not done',
  unmarkQuestion: 'Mark this topic as not done? It stays that way until you finish it again.',
  unmarkConfirm: 'Yes, mark as not done',
  keepDone: 'Keep it done',
  unmarked: 'This topic is not done any more.',

  allTopics: 'All topics',
  rule: 'Rule',
  /** The button of a term in the rule, which opens its explanation below; `term` is the term's name in the glossary. */
  termMeaning: (term: string) => `What ${term} means`,
  /**
   * The same button where the text shows the term in another form (`shown`,
   * such as "plurals" for the term "plural"). The name starts with what the
   * button shows, so that a learner who says it out loud finds it.
   */
  termMeaningShown: (shown: string, term: string) => `${shown}: what ${term} means`,
  /**
   * The name of the close button (an ×) of an opened term explanation: it
   * says what the button does and which term's explanation it closes.
   */
  closeTermExplanationOf: (term: string) => `Close the explanation of ${term}`,
  table: 'Table',
  diagram: 'Diagram',
  /** The panel of a grammar page that shows the shape of a sentence as a row of slots. */
  pattern: 'Sentence pattern',
  /** One line above the slots of the sentence patterns: what a slot's colour and label show. */
  patternKey: 'The colour and the word under each part show its job in the sentence.',
  /** The label under a slot of a sentence pattern, by its role: the same on every page, as its colour is. */
  patternRoles: {
    subject: 'subject',
    verb: 'conjugated verb',
    'verb-end': 'verb at the end',
    object: 'object',
    other: 'rest of the sentence',
  } satisfies Record<PatternRole, string>,
  examples: 'Examples',
  /** The play button of a piece of German, and the same button while it plays. */
  listen: 'Listen',
  stopListening: 'Stop',
  audioFailed: 'The audio could not be played.',
  /** The voice setting at the foot of every page: who says everything one person says. A dialogue keeps its speakers. */
  voice: 'Voice',
  voiceNames: { mia: 'Female (Mia)', thorsten: 'Male (Thorsten)' } satisfies Record<ChoosableVoice, string>,
  /** Which voices say the German, shown at the foot of every page: a credit, and a note that the voices are made by a machine. */
  voiceCredit: 'German audio: the voices Mia and Harper of Microsoft Azure, and the Piper voice Thorsten.',
  commonMistakes: 'Common mistakes',
  wrong: 'Wrong',
  right: 'Right',
  // A phrases page: what the phrases are for, then each phrase.
  phrasesPurpose: 'What these phrases are for',
  phraseList: 'Phrases',
  /** Above the example of one phrase. */
  phraseExample: 'Example',
  /** Above the exam tasks that one phrase serves. */
  phraseUsefulFor: 'Useful for',
  test: 'Test',
  takeTheTest: 'Take the test',
  comingSoonPage: 'This topic is not written yet. It will appear here when it is ready.',
  // The export of words to Anki, on a vocabulary page.
  ankiTitle: 'Flashcards for Anki',
  ankiText:
    'Save the words as a file for Anki, a flashcard app that shows you each word again just before you would forget it. In Anki, choose File, then Import, and open the file. If you import a newer file later, Anki updates the cards you already have instead of adding them again. You need Anki 2.1.54 or newer. Anki is free on a Mac or Windows computer but costs money on an iPhone. To study on the phone for free, import the file into Anki on the computer, sync it with a free AnkiWeb account, then open ankiweb.net in the phone’s browser and study there. On Android, the AnkiDroid app is free.',
  ankiThisTopic: 'Download this topic',
  ankiStartedTopics: 'Download all started topics',
  ankiStartedCount: (count: number) =>
    count === 1 ? '1 vocabulary topic started' : `${count} vocabulary topics started`,
  ankiNoneStarted:
    'You have not started a vocabulary topic yet. A topic counts as started once you have finished its test.',
  /** The name of the file follows on a line of its own. */
  ankiSavedAs: 'The cards are in this file:',
  ankiLoadFailed: 'The words could not be loaded. Check your connection and try again.',
  // A vocabulary topic: its words, each with article, plural, word class, level, meaning and example.
  words: 'Words',
  plural: 'Plural',
  /** In place of a plural, for a noun that has only one number. */
  pluralOnly: 'plural only',
  noPlural: 'no plural',
  wordClasses,
  /**
   * The kind of word a question asks for, beside the meaning it gives: the
   * word classes in words a learner without grammar knows. An interjection
   * (*danke*, *hallo*) is "what you say".
   */
  wordKinds: { ...wordClasses, interjection: 'what you say' } satisfies Record<WordClass, string>,
  notFoundTitle: 'Topic not found',
  notFoundText: 'There is no topic at this address.',

  // An exam-part page: what the part asks, how it is scored, how to approach it, and its practice task.
  examPartNumber: (part: number) => `Part ${part}`,
  examTask: 'What this part asks',
  examScoring: 'How it is scored',
  examApproach: 'How to approach it',
  practice: 'Practice task',
  startPractice: 'Start the practice task',

  // A practice task: the text, all its items on one page, then the result of every item.
  practiceTitle: (title: string) => `Practice: ${title}`,
  practiceText: 'Text',
  // A listening task: the recording while it is answered, then what is said, line by line.
  practiceRecording: 'Recording',
  playRecording: 'Play the recording',
  stopRecording: 'Stop the recording',
  recordingHidden: 'You read what is said after you check your answers.',
  transcript: 'What is said',
  questions: 'Questions',
  /** The words on the exam's answer sheet. They are German in every language. */
  examAnswers: { richtig: 'Richtig', falsch: 'Falsch', ja: 'Ja', nein: 'Nein' },
  answeredOf: (answered: number, total: number) => `${answered} of ${total} answered`,
  yourAnswers: 'Your answers',
  answerIsRight: 'Your answer is right',
  answerIsWrong: 'Your answer is wrong',
  practiceRetry: 'You can try as often as you like.',

  backToTopic: 'Back to the topic',
  testTitle: (title: string) => `Test: ${title}`,
  // A node's test is a round: one question per screen, each answer checked at once, then the result.
  questionOf: (place: number, total: number) => `Question ${place} of ${total}`,
  questionNumber: (place: number) => `Question ${place}`,
  /** Beside the number of a question that a round asks again, because it was answered wrong. */
  askedAgain: 'Once more',
  // A typed word that is nearly right gets one second try, with a hint that names the fault.
  almostRight: 'Almost',
  secondTryHints: {
    article: 'Check the article.',
    letter: 'One letter is wrong. Check the spelling.',
    /** A sibling word was typed: `word` is what was typed, `typedKind` its kind and `askedKind` the kind asked for. */
    sibling: (word: string, typedKind: string, askedKind: string): RichText => [
      'This is ',
      { de: word },
      ` (${typedKind}). The word asked for here is of another kind: ${askedKind}.`,
    ],
    /** The same, where both words are of one kind. */
    siblingOfSameKind: (word: string): RichText => [
      'This is ',
      { de: word },
      '. Another word with a close meaning is asked for here.',
    ],
  },
  tryOnceMore: 'Type it once more.',
  /** The verdict on a second try that was right, and the heading of those words in the result of a round. */
  rightAtSecondTry: 'Right at the second try',
  /** Above a round that was begun on an earlier visit and goes on. "New round" follows it. */
  continuedRound: 'You are going on with a round you began earlier.',
  instructions: {
    'multiple-choice': 'Choose the right answer.',
    'gap-fill': 'Choose the word that fits the gap.',
    'true-false': 'Is this sentence correct German?',
    'find-error': 'One word in this sentence is wrong. Choose it.',
    'word-order': 'Build the sentence: choose the words in the right order.',
    matching: 'Choose the partner that fits each word.',
    'typed-answer': 'Type the answer.',
    'typed-gap-fill': 'Type the word that fits the gap.',
    'meaning-of-word': 'What does this word mean?',
    'word-for-meaning':
      'Type the German word. A noun needs its article, if it takes one, and a reflexive verb its sich.',
    'richtig-falsch': 'Is this statement right or wrong? The text decides.',
    'ja-nein': 'Answer yes (Ja) or no (Nein). The text of this person decides.',
    'which-text': 'Which advertisement fits? Choose its letter, or 0 if none fits.',
    'who-says': 'Who says this?',
    'hear-and-choose': 'Listen. What does the sentence mean?',
    'hear-a-word': 'Listen. What does the word mean?',
    'hear-and-type': 'Listen and type the sentence. Capital letters and commas do not count.',
    'say-it-in-german': 'Say this in German, or type it. Then look at the German sentence.',
  } satisfies Record<Question['type'], string>,
  /** The switch above a round or a session that asks by ear. Off, the questions that play a recording are left out. */
  listeningQuestions: 'Listening questions',
  /** In the feedback to a listening question: names the German that was played, beside its play button. */
  youHeard: 'You heard',
  /** In the feedback to a sentence typed wrong by ear: read out before the words of the sentence that are marked as different. */
  wordsThatDiffer: 'Different from what you typed:',
  /** "Say it in German": the button that opens the German sentence, with its play button and the three marks. */
  showTheGerman: 'Show the German sentence',
  /** "Say it in German": above the three marks. The learner compares and marks their own answer; the app checks nothing. */
  howCloseWereYou: 'How close were you?',
  /** The three marks, as buttons, and the chosen one as the verdict of the feedback. Only the first counts as right. */
  selfMarks: {
    'had-it': 'I had it',
    almost: 'Almost',
    'not-yet': 'Not yet',
  } satisfies Record<SelfMark, string>,
  /** In the feedback to "say it in German": names the German sentence, beside its play button. */
  inGerman: 'In German',
  /** Read out in place of an empty gap. */
  gap: 'gap',
  /** Word ordering: names the line on which the sentence is built, and the words it is built from. */
  yourSentence: 'Your sentence',
  wordsToPlace: 'Words',
  /** Matching: stands in a list of partners until one is chosen. */
  choosePartner: 'Choose…',
  sentenceCorrect: 'Correct',
  sentenceNotCorrect: 'Not correct',
  /** The name of the buttons that write ä, ö, ü and ß into a typed answer. */
  germanLetters: 'German letters',
  /** The main button of a question: it checks the answer and shows the feedback. */
  check: 'Check',
  next: 'Next',
  /** The main button after the feedback to the last answer of a round or a checkpoint. */
  seeResult: 'See the result',
  checkAnswers: 'Check answers',
  reportProblem: 'Report a problem',

  passed: 'Passed',
  notPassed: 'Not passed yet',
  /** Follows the number of right answers, which is shown large: "9 of 10 right". */
  ofTotalRight: (total: number) => `of ${total} right`,
  neededToPass: (passMark: number, total: number) => `You need ${passMark} of ${total} right to pass.`,
  topicNowDone: 'This topic is now done.',
  topicStaysDone: 'This topic was already done. It stays done.',
  // The result of a round: every question was answered right in the end, so the score is that of the first try.
  roundFinished: 'Round finished',
  /** Follows the number of questions right at the first try, which is shown large: "8 of 10 right at the first try". */
  ofTotalRightAtFirstTry: (total: number) => `of ${total} right at the first try`,
  missedAtFirstTry: 'Missed at the first try',
  newRound: 'New round',
  // The weak points: the questions and words missed in a round, listed by topic, and practice of them.
  /** The link to the page, on every page. */
  weakPoints: 'Weak points',
  weakPointsTitle: 'Your weak points',
  /** `days` is on how many later days a weak point must be answered right to leave the list (`RIGHT_DAYS_TO_LEAVE`). */
  weakPointsIntro: (days: number) =>
    `The questions and words you missed in a round. One leaves this list when you have answered it right on ${laterDays(days)}.`,
  noWeakPoints: 'You have no weak points now.',
  practiseWeakPoints: 'Practise your weak points',
  /** Beside a weak point that was answered right on some later days already, and not yet on enough of them to leave the list. */
  rightOnDays: (days: number) => (days === 1 ? 'Right on 1 day so far' : `Right on ${days} days so far`),
  practiceFinished: 'Practice finished',
  practiceCounts: (days: number) =>
    `A weak point leaves the list when you have answered it right on ${laterDays(days)}. Two right answers on one day count once.`,
  backToWeakPoints: 'Back to your weak points',
  // Today's practice: one short session of what is due in review. The tree offers it in the panel of the next topic.
  todaysPractice: 'Today’s practice',
  /** How much is due today, beside the button that starts the session. */
  questionsDue: (count: number) => (count === 1 ? '1 question to repeat' : `${count} questions to repeat`),
  startTodaysPractice: 'Start today’s practice',
  todaysPracticeIntro:
    'What you have learned comes back here after some days: the words and some questions of the topics you have done, and the questions you missed.',
  nothingDue: 'There is nothing to repeat today.',
  /**
   * In place of that line, under the listening switch, while something is due that can only be asked by ear
   * and the listening questions are switched off: the check of a conversation, for a learner who reads German.
   */
  restNeedsListening:
    'The rest of today’s practice is asked by ear. Switch the listening questions on to go on with it.',
  sessionFinished: 'Session finished',
  /** `days` is after how many days a miss is due again: the first gap of the review settings. */
  sessionCounts: (days: number) =>
    `Each answer was saved when you gave it. What you got right comes back after a longer time. What you missed comes back ${days === 1 ? 'tomorrow' : `in ${days} days`}.`,
  /** After a session, when more is due than one session holds. */
  stillDue: (count: number) =>
    count === 1 ? '1 more question is there to repeat.' : `${count} more questions are there to repeat.`,
  anotherSession: 'Another session',
  // Progress as what the learner can do: the line of a finished chapter, and the progress page.
  /** Above the "you can now" line of the chapter that a test has just finished, in the test's result. */
  chapterFinished: 'Chapter finished',
  /** Under that line, before the title of the chapter's conversation, which is a link: the learner can take it now. */
  conversationOffer: 'Now hear it in a conversation:',
  // The page of a conversation (spec #248): its steps, and its items, which are answered like a round.
  /** Names the list of the steps of a conversation. */
  conversationStepsNav: 'Steps',
  /** The steps of a conversation, in their order. Each stands after its number. */
  conversationSteps: { listen: 'Listen', answer: 'Answer', read: 'Read', speak: 'Speak' },
  /** The switch above the steps. Switched off, the page shows the text where the recording was. */
  conversationListening: 'With sound',
  conversationTextHidden: 'The text is hidden. Listen as often as you like.',
  // The recording of a conversation: where it stands, and the way to another line (`RecordingByLines.tsx`).
  /** The name of the slider that has one step for each line. */
  recordingPlace: 'Place in the recording',
  /** The place in words, under the slider. */
  lineOf: (place: number, total: number) => `Line ${place} of ${total}`,
  lineBack: 'Back one line',
  lineForward: 'Forward one line',
  showText: 'Show the text',
  hideText: 'Hide the text',
  /** The main button of the listen step. */
  toTheQuestions: 'Go to the questions',
  /** What to do with an item of a conversation, by its type. */
  conversationInstructions: {
    'richtig-falsch': 'Is this right or wrong? The conversation decides.',
    'multiple-choice': 'Choose the right answer. The conversation decides.',
  },
  /** In the feedback to an item, above the line of the conversation that decides it. */
  conversationDecidingLine: 'The line with the answer',
  continuedConversation: 'You are going on with the questions you began earlier.',
  conversationStartAgain: 'Start again',
  /** The heading of the result of a conversation. */
  conversationFinished: 'Conversation finished',
  conversationAgain: 'Answer the questions again',
  /** Above the chapter's name in the result of a conversation whose chapter is not finished yet. */
  conversationChapter: 'Chapter',
  // The read step of a conversation: under each line, the button that opens and closes its translation.
  conversationShowTranslation: 'Show the translation',
  conversationHideTranslation: 'Hide the translation',
  /** The heading of the list of a conversation's new words, under its text. */
  conversationNewWords: 'New words',
  // The speak step of a conversation: the learner takes one role, in two passes. Nothing of it is saved.
  conversationSpeakIntro:
    'Take one of the two roles. After each line of the other person it is your turn, and you say your line aloud. Nothing here is saved or counted.',
  /** Names the two buttons with the speakers' names. */
  conversationChooseRole: 'Choose your role',
  /** Stands before the name of the speaker whose lines the learner says. */
  conversationYourRole: 'Your role:',
  conversationChangeRoles: 'Change roles',
  /** The two passes of the speak step: the small label beside the number of the learner's line. */
  conversationPasses: { aloud: 'Read aloud', memory: 'From memory' },
  conversationYourLineOf: (place: number, total: number) => `Your line ${place} of ${total}`,
  /** While the partner's line plays, where the learner's line will stand. */
  conversationPartnerSpeaks: 'Listen. Then it is your turn.',
  /** What to do with the learner's line: in the first pass, where it stands in German, and in the second, where only its translation stands. */
  conversationSayAloud: 'Say your line aloud. Then listen to it.',
  conversationSayFromMemory: 'Say your line in German. Then compare it with the German sentence.',
  /** The heading at the end of a pass. */
  conversationPassDone: {
    aloud: 'You have read all your lines aloud.',
    memory: 'You have said all your lines from memory.',
  },
  /** Under the count of the learner's marks at the end of the second pass. */
  conversationMarksNote: 'These marks are only for you. They are not saved.',
  /** Under the sentence that says what the speak step is, in a browser that can record. */
  conversationSpeakRecord:
    'You can record each of your lines and hear yourself after the voice. A recording stays on this device and is gone at the next line.',
  // "Record yourself": where the learner says German aloud, one button records it and one plays it (`OwnVoice.tsx`).
  recordYourself: 'Record yourself',
  stopRecordingYourself: 'Stop recording',
  /** Beside the button while the recording runs. */
  recordingNow: 'Recording. It stays on this device.',
  /** The play button of the learner's own recording. */
  hearYourself: 'Hear yourself',
  recordAgain: 'Record again',
  microphoneRefused:
    'The browser did not let the app use the microphone. You can allow it in the settings of the browser.',
  recordingFailed: 'The recording did not work.',
  /** The button that starts the second pass. */
  conversationFromMemoryNow: 'Now from memory',
  conversationSpeakAgain: 'Once more from the start',
  /** The switch beside "With sound": the recording and the play buttons of this page at three quarters of the speed. */
  conversationSlower: 'Slower',
  /** The link to the progress page, on every page. */
  progress: 'Progress',
  progressTitle: 'Your progress',
  wordsKnown: 'Words known',
  /** Follows the number of words known, which is shown large: "212 of 3271 words". */
  ofWordsInScope: (total: number) => `of ${total} words`,
  wordsKnownNote: (days: number) => `A word counts when you got it right in review after ${days} days or more.`,
  sentencesByEar: 'Sentences understood by ear',
  sentencesByEarNote: 'Different sentences that you heard and answered right at the first try.',
  lastDays: 'The last days',
  noDaysYet: 'The days on which you answer questions will be listed here.',
  /** What was done on one of the last days, beside its date. The topics done are `topicsDone`. */
  questionsAnswered: (count: number) => (count === 1 ? '1 question' : `${count} questions`),
  earlierDays: 'Show earlier days',
  whatYouCanDoNow: 'What you can do now',
  noChapterFinishedYet: 'When you have done every topic of a chapter, this page says what you can do with it.',
  wrongAnswers: 'Wrong answers',
  yourAnswer: 'Your answer',
  /** In place of an answer that was not given. */
  noAnswer: '–',
  rightAnswer: 'Right answer',

  // Backup: progress exported to a file and imported from one.
  backupLink: 'Back up progress',
  backupTitle: 'Back up your progress',
  backupWhy:
    'Your progress is kept only in this browser, on this device. If the browser’s data is cleared, it is gone. A file keeps it safe, and takes it to another device.',
  /** A day as this language writes it. Use it for every date shown. */
  date: (date: Date) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(date),
  topicsDone: (count: number) => (count === 1 ? '1 topic done' : `${count} topics done`),
  mockModulesFinished: (count: number) =>
    count === 1 ? '1 mock exam module finished' : `${count} mock exam modules finished`,
  officialExamsScored: (count: number) =>
    count === 1 ? 'Scores of 1 official mock exam' : `Scores of ${count} official mock exams`,
  onThisDevice: 'On this device',
  inTheFile: 'In the file',
  exportTitle: 'Export',
  exportText: 'Saves a file with your progress on this device. Nothing is uploaded.',
  exportProgress: 'Export progress',
  /** The name of the file follows on a line of its own. */
  exportedAs: 'Your progress is now in this file:',
  keepFileSafe: 'Keep the file somewhere safe.',
  /** The first line of an exported file, for whoever opens it. `button` is the name of the link to the backup page. */
  aboutProgressFile: (button: string) =>
    `A backup of your learning progress in deutsch-tree. To bring it back, open deutsch-tree, choose "${button}" and import this file. It holds which topics you have done and your scores, nothing else, and it is never sent anywhere.`,
  importTitle: 'Import',
  importText:
    'Brings back the progress from a file that you exported here or on another device. It takes the place of the progress on this device.',
  importFile: 'Import a progress file',
  importReplaceTitle: 'Replace the progress on this device?',
  importReplaceText:
    'The file takes the place of everything on this device: your topics, your mock exam results and the scores of official mock exams. This cannot be undone.',
  exportedOn: (date: string) => `exported on ${date}`,
  replaceProgress: 'Replace progress',
  cancel: 'Cancel',
  imported: 'Progress imported.',
  importNotProgress: 'This is not a deutsch-tree progress file, or the file is damaged. Nothing was changed.',
  importNewerVersion:
    'This file was saved by a newer version of deutsch-tree than the one open here. Reload this page to get the newest version, then import the file again. Nothing was changed.',
  savedByNewerVersion:
    'The progress in this browser was saved by a newer version of deutsch-tree. Reload the page to get that version. Until then your progress is not shown, and nothing you do here is saved.',
  /** On every page while the browser cannot keep the progress; the link to the backup page follows it. */
  progressNotSaved:
    'Your progress could not be saved in this browser: its storage is full or switched off. What you do now is kept only until you close this page. Export a progress file to keep it.',
  reload: 'Reload',
  // The line at the bottom of every page when a newer version of the app has been downloaded; Reload follows it.
  newVersionReady: 'A new version is ready',
  // Between the line and its Reload; screen readers skip it.
  newVersionThen: ' · ',
  // The same line while the app is downloaded for offline use, after the app's mark. The percentage follows it;
  // a screen reader announces these words when the line appears, and not each percent.
  savingForOffline: 'Saving for offline use',
  /** Follows it: how much of the app is kept by now, in whole percent. */
  savingForOfflinePercent: (percent: number) => `: ${percent}%`,
  // In its place when the first download on a device has ended. Said once.
  readyForOffline: 'Ready for offline use',
  // A milestone, said once on the tree, with the suggestion to back up.
  milestoneLevel: (level: string) => `You have done every ${level} topic there is so far.`,
  milestoneTopics: (count: number) => `You have done ${count} topics.`,
  suggestBackup: 'Your progress is kept only in this browser. A copy in a file keeps it safe.',
  notNow: 'Not now',

  // A level's checkpoint: a test across the topics of the level. It is advice and changes no topic.
  checkpoint: 'Checkpoint',
  checkpointTitle: (level: string) => `${level} checkpoint`,
  checkpointIntro:
    'A short test with questions from the topics of this level. It shows you what to look at again. It changes nothing in your topics.',
  startCheckpoint: 'Start the checkpoint',
  onToLevel: (level: string) => `On to ${level}`,
  checkpointNothingYet: 'No topic of this level has a test yet. The checkpoint comes with the first one.',
  checkpointSize: (questions: number, topics: number) =>
    `${questions === 1 ? '1 question' : `${questions} questions`} from ${topics === 1 ? '1 topic' : `${topics} topics`}`,
  checkpointResult: 'Checkpoint result',
  checkpointAllRight: 'Everything was right. There is nothing to look at again.',
  checkpointSomeWrong: 'Some answers were wrong. The topics below are worth another look.',
  checkpointChangesNothing: 'A checkpoint only shows where you stand. Your topics stay as they are.',
  topicsToRevisit: 'Topics to look at again',
  /** Beside a topic in that list: "2 of 5 wrong". */
  wrongOfAsked: (wrong: number, asked: number) => `${wrong} of ${asked} wrong`,

  // Typed answers that counted as right although they were not written exactly.
  acceptedWithNote: 'Accepted with a note',
  exactSpelling: 'Exact spelling',
  answerNotes: {
    'umlaut-substitute': 'Accepted. The exact spelling has ä, ö, ü or ß.',
    capitalisation: 'Accepted. Mind the capital and small letters.',
  } satisfies Record<AnswerNote, string>,

  // The readiness view: whether the learner can book the exam, and what is missing.
  readiness: 'Readiness',
  readinessTitle: 'Ready for the exam?',
  readinessRule: (score: number, exams: number) =>
    `You are ready when you have ${score} or more in every module on ${exams} official mock exams.`,
  ready: 'Ready',
  readyText: (score: number, exams: number) =>
    `You have ${score} or more in every module on ${exams} official mock exams. You can book the exam.`,
  notReady: 'Not ready yet',
  /** Follows the number of exams that reached the target, which is shown large: "1 of 2 official mock exams with…". */
  ofExamsAtTarget: (needed: number, score: number) =>
    `of ${needed} official mock exams with ${score} or more in every module`,
  whatIsMissing: 'What is missing',
  examsStillNeeded: (count: number, score: number) =>
    count === 1
      ? `1 more official mock exam with ${score} or more in every module`
      : `${count} more official mock exams with ${score} or more in every module`,
  /** One module of an exam that keeps it from counting. A whole sentence: several follow each other. */
  moduleBelow: (module: string, score: number, target: number) => `${module}: ${score}, needs ${target}.`,
  moduleNotRecorded: (module: string) => `${module}: not recorded.`,
  examModules: {
    reading: 'Reading',
    listening: 'Listening',
    writing: 'Writing',
    speaking: 'Speaking',
  } satisfies Record<ExamModule, string>,

  // The end of the tree.
  examStopTitle: 'The exam',
  examStopWarning: 'Keep the official mock exams unseen until your final check.',
  openReadiness: 'Readiness and official mock exams',

  // The warning. It must be hard to miss in every language.
  keepUnseenTitle: 'Keep these exams unseen',
  keepUnseenText:
    'Only a few official mock exams exist, and you need two of them. An exam tests you only the first time you see it. Do not open one, not even for a look, before you have finished the topics and the mock exams of this site.',
  keepUnseenThen: 'Then take each exam once, with a clock, like the real exam, and record your scores here.',

  officialMockExams: 'Official mock exams',
  officialMockExamsIntro:
    'These are the practice sets of the exam’s own institute. This site only links to them. Every link opens another website.',
  spareSets: 'Spare sets',
  spareSetsIntro:
    'Sets for young people. The format and the scoring are the same as for adults; the topics come from school life. Use one only when an adult set is used up.',
  examAudiences: { adults: 'Adults', youth: 'Young people' } satisfies Record<ExamAudience, string>,
  spareCounts: 'Counts toward readiness like an adult set.',
  doesNotCount: 'Scores on this set do not count toward readiness.',

  examNotRecorded: 'No scores recorded yet',
  examAtTarget: (score: number) => `Target reached: ${score} or more in every module`,
  examBelowTarget: 'Target not reached yet',
  /** In place of a module's score. */
  scoreNotRecorded: 'not recorded',
  recordScores: 'Record scores',
  changeScores: 'Change scores',
  scoreHint: (maximum: number) =>
    `Points out of ${maximum} for each module. Leave a field empty until you have done that module.`,
  scoreInvalid: (maximum: number) => `A score is a whole number from 0 to ${maximum}.`,
  saveScores: 'Save scores',

  showExamLinks: 'Show the links to this exam',
  hideExamLinks: 'Hide the links',
  finalCheckQuestion: 'Is this your final check?',
  finalCheckText:
    'You can see this exam for the first time only once. Open it only when you are ready to take it as your final check.',
  finalCheckYes: 'Yes, show the links',
  finalCheckNotYet: 'Not yet',
  examLinkKinds: {
    papers: 'Exam papers (PDF)',
    audio: 'Listening recordings',
    online: 'Online version',
  } satisfies Record<ExamLinkKind, string>,
  candidatePagesOnly: (first: number, last: number) =>
    `Use pages ${first} to ${last} only. The pages after them hold the answers, the texts of the recordings and sample answers.`,

  // Exam books: practice exams from a book the learner owns, added as a zip and kept in this browser.
  packsLink: 'Your exam books',
  packsTitle: 'Your exam books',
  packsIntro: 'Practice exams from a book you own, with its pages, its recordings and its answer key.',
  booksHowTo: [
    'A book comes as one zip file, for example on your flash disk.',
    'Press “Add a book” and choose that zip. The book is copied into this browser on this laptop; nothing is uploaded. The zip can stay where it is, so you can add it again on another laptop.',
  ],
  addBook: 'Add a book',
  addingBook: 'Adding the book',
  addingBookProgress: (percent: number) => `Adding the book… ${percent}%`,
  bookAdded: (name: string) => `“${name}” is added.`,
  bookNotAdded: 'This file could not be added as a book. Nothing was stored.',
  // Why, one sentence for each problem; a list of the files concerned follows where there are any.
  bookProblems: {
    'not-a-zip': 'This file is not a zip, or only part of it was copied. Choose the book’s zip, or copy it again.',
    'unsupported-zip':
      'This zip is packed in a way the app cannot read, for example with a password. Use the book’s zip as it was made.',
    'no-description': 'This zip holds no book: it has no description of a book (pack.json).',
    'description-unreadable': 'The description of the book in this zip (pack.json) is not in the form the app reads.',
    'no-answer-key': 'This zip has no answer key (answers.json).',
    'answer-key-unreadable': 'The answer key in this zip (answers.json) is not in the form the app reads.',
    'file-missing': 'Files of the book are missing from this zip. Copy the zip again from where it was made.',
    'answer-key-mismatch':
      'The answer key does not fit the book: its exams, parts or items are not the ones the description names.',
    damaged: 'This zip is damaged: a file in it is not what the zip says. Copy the zip again.',
    'no-room': 'There is not enough room on this laptop for the book. Free some space, then add it again.',
    'no-storage':
      'This browser does not keep files for this site, for example in a private window. Open the app in a normal window and add the book there.',
    'not-stored': 'The book could not be copied into this browser. Try again.',
  } satisfies Record<Exclude<BookProblem['kind'], 'already-added'>, string>,
  booksNone:
    'No book is added in this browser. If you added one before, the browser may have cleared what it kept: add the zip again.',
  bookAlreadyAdded: (name: string) => `“${name}” is already added. Replace it?`,
  bookReplaceText: 'The book in this browser is then the one in this zip.',
  replaceBook: 'Replace the book',
  keepBook: 'Keep the one I have',
  bookReplaced: (name: string) => `“${name}” is replaced.`,
  removeBook: 'Remove',
  removeBookQuestion: (name: string) => `Remove “${name}” from this browser?`,
  removeBookText: 'Its pages, recordings and answer key are deleted here. The zip stays where it is.',
  removeBookConfirm: 'Remove the book',
  keepIt: 'Keep it',
  bookRemoved: (name: string) => `“${name}” is removed.`,
  packUnreadable: (book: string) => `The book “${book}” in this browser cannot be read. Add its zip again.`,
  examCount: (count: number) => (count === 1 ? '1 exam' : `${count} exams`),
  packExam: (number: number) => `Exam ${number}`,
  moduleNotScored:
    'This module is not scored from the answer key. Do its tasks on these pages; the exam part’s page in the tree shows how to get a score.',
  parts: 'Parts',
  packPart: (number: number) => `Part ${number}`,
  bookPagesHeading: 'Pages of the book',
  bookPage: (page: number) => `Page ${page} of the book`,
  bookPagesFailed: 'The pages could not be shown. The book may be damaged; add its zip again.',
  recording: 'Recording',
  recordingOf: (place: number, count: number) => `Recording ${place} of ${count}`,
  answerSheet: 'Answer sheet',
  sheetItem: (number: number) => `Item ${number}`,
  partResult: (number: number) => `Result of part ${number}`,
  rightOfTotal: (correct: number, total: number) => `${correct} of ${total} right`,
  nextPart: 'Next part',
  answerAgain: 'Answer this part again',
  moduleResult: (module: string) => `${module}: your result`,
  partNotChecked: 'not checked yet',
  partRight: (correct: number, total: number) => `${correct} of ${total}`,
  moduleScoreLater: 'The score of the module out of 100 appears once every part is checked.',
  answerKeyUnreadable:
    'The answer key of this book cannot be read, so it cannot score this part. Add the book’s zip again.',

  // The two reference pages, and the links to them on every page.
  reference: 'Look up',
  search: 'Search',
  allGrammar: 'All grammar',
  searchTitle: 'Search all topics',
  searchHint: 'Type a word in English or in German. Without ä, ö, ü and ß on your keyboard, write ae, oe, ue and ss.',
  searchResults: (count: number) => (count === 1 ? '1 topic found' : `${count} topics found`),
  searchNothing: 'No topic found. Try another word, or fewer words.',
  searchStillLoading: 'Still looking through the text of the topics…',
  overviewTitle: 'All grammar at a glance',
  overviewIntro: 'Every grammar table on one page. The name above a table opens its topic.',
  overviewEmpty: 'No grammar table is written yet.',
  jumpToLevel: 'Jump to a level',

  // A writing or speaking node: the task, a prompt for an AI assistant, and the score typed back in.
  task: 'Task',
  getYourScore: 'How to get your score',
  writingSteps: [
    'Write your text for this task, as in the exam: without a dictionary and without a translator.',
    'Copy the prompt and paste it into an AI assistant, for example ChatGPT, Claude or Gemini. Put your text below it and send both.',
    'The assistant grades your text with the official criteria of the exam. Type its score into the box below.',
  ],
  speakingSteps: [
    'Copy the prompt and paste it into an AI assistant that can talk, for example ChatGPT, Claude or Gemini. Send it.',
    'Switch the assistant to voice mode and say “Hallo”. It speaks German with you, as in the exam. Speak; do not type.',
    'At the end the assistant grades you with the official criteria of the exam. Type its score into the box below.',
  ],
  copyPrompt: 'Copy the prompt',
  promptCopied: 'Copied. Now paste it into your AI assistant.',
  promptNotCopied: 'Your browser did not allow copying. Select the whole prompt below and copy it yourself.',
  readPrompt: 'Read the prompt',
  thePrompt: 'The prompt',
  /** Says which language the assistant answers in: the language of this very file. */
  promptNote:
    'The prompt is in English and German, because an assistant follows it best that way. It tells the assistant to grade strictly and to answer you in English. This app sends nothing anywhere; it only copies the text.',
  pronunciationNote:
    '16 of the 100 points are for pronunciation. An assistant can judge pronunciation only roughly, so take that part of the score as an estimate.',
  yourScore: 'Your score',
  noScoreYet: 'No score yet.',
  scoreLabel: 'Score from the assistant, from 0 to 100',
  saveScore: 'Save the score',
  scoreNotValid: 'Type a whole number from 0 to 100.',
  /** Follows a score, which is shown large: "93 of 100". */
  ofTotal: (total: number) => `of ${total}`,
  scoreNeeded: (needed: number, total: number) => `You need ${needed} of ${total} to finish this topic.`,
  scoreRetry: 'Do the task again and enter the new score. You can try as often as you like.',
  scoresSoFar: 'Your scores so far',

  // The original mock exams: the list with each exam's history, and one module as it is taken.
  mockExamsTitle: 'Mock exams',
  mockExamsIntro:
    'Whole exams in the format of the Goethe B1 exam, written for this app. Take each module on its own, with the time limit of the exam or without it. Every result is kept here, so you can see whether you are improving.',
  openMockExams: 'Mock exams for practice',
  allMockExams: 'All mock exams',
  /** What one module of a mock exam holds: "30 questions · 65 minutes". */
  moduleFacts: (questions: number, minutes: number) => `${questions} questions · ${minutes} minutes`,
  startModule: 'Start',
  takeAgain: 'Take it again',
  latestScore: (score: number) => `Last time: ${score} of 100`,
  useTimeLimit: (minutes: number) => `Use the time limit of the exam: ${minutes} minutes`,
  timeLimitNote: 'When the time is up, your answers so far are checked, as in the exam.',
  playsNote: 'The recordings play as often as in the exam: some once, some twice.',
  startTheModule: 'Start the module',
  timeLeft: 'Time left',
  /** The time left on the clock: minutes and seconds. */
  clock: (minutes: number, seconds: number) => `${minutes}:${String(seconds).padStart(2, '0')}`,
  switchTimerOff: 'Switch the timer off',
  noTimeLimit: 'No time limit',
  timeIsUp: 'The time is up. Your answers so far were checked.',
  finishModule: 'Finish and check',
  /** Under the score of a module, shown large: where it stands against the pass mark and the target. */
  scoreStandings: {
    'not-passed': (pass: number, target: number) => `Not passed. You pass with ${pass}, and your target is ${target}.`,
    passed: (pass: number, target: number) => `Passed: ${pass} is the pass mark. Your target is ${target}.`,
    'at-target': (_pass: number, target: number) => `At your target of ${target} or more.`,
  },
  partAnswers: (part: number) => `Part ${part}: your answers`,
  mockExamHistory: 'Your results',
  noResultsYet: 'No results yet.',
  withTimeLimit: 'with the time limit',
  withoutTimeLimit: 'without a time limit',
  /** How often a recording may still be played. */
  playsLeft: (count: number) => (count === 0 ? 'No plays left' : `Plays left: ${count}`),

  // Schreiben and Sprechen of a mock exam: each task graded by an AI assistant, its score typed in.
  /** What a module of tasks holds: "3 tasks · 60 minutes". */
  moduleTasks: (tasks: number, minutes: number) => `${tasks} tasks · ${minutes} minutes`,
  gradedTimeLimitNote:
    'When the time is up, stop writing or speaking, as in the exam. Then have your tasks graded and enter the scores.',
  gradedTimeIsUp: 'The time is up. Stop now, as in the exam. Have your tasks graded, enter the scores, then finish.',
  /** The score typed in for one task of a mock exam. */
  scoreEntered: (score: number) => `Score: ${score} of 100`,
  scoresEnteredOf: (entered: number, total: number) => `${entered} of ${total} scores entered`,
  enteredScores: 'The scores you entered',
}

/** The shape of `en` with the wording left open: every key, any text. */
type Wording<T> = T extends (...args: infer Args) => string
  ? (...args: Args) => string
  : // A string that is built around a piece of German gives its parts, so that the page can mark the German.
    T extends (...args: infer Args) => RichText
    ? (...args: Args) => RichText
    : T extends string
      ? string
      : { [Key in keyof T]: Wording<T[Key]> }

/** What every language must provide. A key missing in one language is a type error. */
export type Strings = Wording<typeof en>
