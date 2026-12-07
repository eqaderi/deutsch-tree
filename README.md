# deutsch-tree

A syllabus tree for learning German from zero to the Goethe B1 exam. A static
site with no backend, no accounts and no analytics.

- What it must do: [docs/spec.md](docs/spec.md)
- How every screen must look: [docs/design-direction.md](docs/design-direction.md)
- How to write a node: [content/README.md](content/README.md)

## Commands

Needs Node 24 or newer and pnpm. Run `pnpm install` first, and once per
machine `pnpm exec playwright install chromium` for the browser tests.

| Command | What it does |
|---|---|
| `pnpm check` | Everything below, in this order. Run it before every merge. |
| `pnpm typecheck` | TypeScript, whole project. |
| `pnpm lint` | Biome: formatting and lint rules. `pnpm lint:fix` repairs what it can. |
| `pnpm content:check` | The content pipeline on the real content in `content/`. Prints the report; fails on any error. Warnings are listed apart, counted, and fail nothing. |
| `pnpm review:pool <id>`, `pnpm review:record <id>` | The blind review that a node needs before it is published. The steps are in [content/README.md](content/README.md). |
| `pnpm test:unit` | All Vitest tests (`tests/**/*.test.ts`). `pnpm test:pipeline` runs only the content pipeline tests. |
| `pnpm test:browser` | Playwright journeys (`tests/browser/*.spec.ts`) against the built site with fixture content. |
| `pnpm simulate:review-load` | Simulates six months of a learner on the real tree, with the conversation that ends every chapter of grammar, vocabulary and phrases, and prints the questions that review brings per day: the average, the highest day, each month, and how much of it the conversations bring, with whether the average is under the bound, and under it the same for a learner who does the conversations beside the day’s topics. Options try other settings. See [Review: when a learned thing comes back](#review-when-a-learned-thing-comes-back). |
| `pnpm vocabulary:scope --lists <folder>` | Writes the vocabulary scope list from the extracted word lists, which are not in the repository. `pnpm vocabulary:approval` then rewrites the lists in `docs/approvals/vocabulary-themes.md`. See [content/README.md](content/README.md), "The vocabulary scope list". |
| `pnpm audio:generate` | Says every German example and word of the published nodes, in both voices a learner may choose (Azure's Mia, and Piper's Thorsten until Azure's Klaus replaces him), and stores it as `content/audio/<key>.mp3`. Says only what is new or changed; stops cleanly at Azure's free limit and goes on at the next run. Needs `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`, and Piper only for a Piper voice; nothing else does. See "Audio" below. |
| `pnpm pack:build` | Builds a book the learner owns into one zip, `private/<id>.zip`, which the learner adds in the app; `--folder <pack folder>` zips a pack that is already built. Options and format: [docs/private-packs.md](docs/private-packs.md). See [Running the app at home](#running-the-app-at-home). |
| `pnpm icons` | Draws the app's PNG icons in `public/icons/` from its one SVG source, `public/icons/icon.svg`, with the browser tests' Chromium. Run it after changing the SVG and commit the PNGs. See [The installable app](#the-installable-app). |
| `pnpm dev` | Dev server on the real content. Content files reload on save. |
| `pnpm build` | Compiles the content and builds the site into `dist/`. Fails on any content error. |

`CONTENT_DIR=<folder>` makes `dev`, `build`, `content:check` and the review commands use another
content folder, for example `tests/fixtures/content`.

## Layout

One folder per module of the spec. Relative imports carry the `.ts` or `.tsx`
ending, because the pipeline runs directly in Node.

| Folder | Module |
|---|---|
| `content/` | The real content: one YAML file per node under `content/nodes/`, the chapters that group them in `content/chapters.yaml`, the grammar terms that texts mark in `content/glossary.yaml` (once there is one), the original mock exams in `content/mock-exams/`, and the official mock exams the app links to in `content/official-mock-exams.yaml`. |
| `src/content-model/` | The schema of a node file and the types of the compiled bundle. Everything else depends on it. |
| `src/content-pipeline/` | Node files in, compiled bundle and report out. `cli.ts` is the command; `vite-plugin.ts` runs it inside the build and the dev server. `checks/` holds one file per rule that the schema cannot state; `persian-texts.ts` lists the Persian texts of a node and holds every Persian rule for one text (`persianProblem`). |
| `src/search/` | Search as pure functions: the node summaries and the search data of one language in, the nodes found for a query out. It decides how typed text meets content (umlauts, capitals, Persian letter forms). No interface, no loading. |
| `src/vocabulary-scope/` | Which words are in scope: the extracted word lists in, the scope list in `content/vocabulary/` out. `SCOPE_RULE` is the one setting that decides it. `approval.ts` writes the lists of the vocabulary approval document. |
| `src/learning-engine/` | The rules of learning as pure functions: draw a round, check each answer, bring a missed question back, make the listening questions of a node and say when they are asked, make the questions of the lines of a conversation, save what a round missed and say which misses are still weak points, put the words of a done vocabulary node and the check of a done grammar or phrases node or of a done conversation into review, draw a session of what is due, mark a node that needs another look, let older done nodes into review a few a day, score a practice task, apply a result to progress, count what was done on each day, say which words are known and which chapters are finished, name the milestones reached, ask the items of a conversation until every one is right (`conversation.ts`). No interface, no storage, no clock; randomness and the day are passed in. |
| `src/assistant-grading/` | Writing and speaking, which the app cannot score: the official marking criteria (`criteria.ts`), the task as the learner reads it, the prompt to paste into an AI assistant, and the rule for the score out of 100. Pure functions on a task; the app calls no AI service. |
| `src/audio/` | German in the compiled content to the audio files that say it: `speakable` writes numbers as words and respells what the voice misreads (`pronunciations.ts`), `spoken` gives a piece of German one person says its key in each voice a learner may choose and `spokenBy` a dialogue line its key in its speaker's voice, `spokenItems` finds everything a page can play, `generateAudio` makes the missing files with a voice engine passed in (`piper.ts`), and `cli.ts` is the command. The voices are in `src/content-model/audio.ts`. |
| `src/anki-export/` | Vocabulary words in, the text of a file that Anki imports out. Pure functions; the app saves the file in the browser. |
| `src/progress-store/` | Keeps progress in browser storage, with a version number, and writes and reads the progress file a learner exports. It reads every older version and refuses a newer one, leaves out the oldest day counts when the progress does not fit, and says when the browser could not keep a change. It only stores; the learning engine decides how progress changes. |
| `src/app/` | App shell: routes, tree, node page, test, today's practice, the weak-points page, the progress page, backup, search page, overview page. `styles.css` holds the design tokens. `progress.ts` gives components the progress, `today.ts` the day, `roundInProgress.ts` keeps a round that was left and `conversationInProgress.ts` a conversation (both in a place that `keptInProgress.ts` makes), `conversationSpeed.ts` the slower switch of a conversation's page, and `olderNodes.ts` lets done topics from before review into it. |
| `src/language/` | Interface strings in English, Persian and simple German, the language in use and the page direction. Components take every word from here. `persian-spelling.ts` holds the spelling rules of `content/persian-style.md` that a program can check, for content and strings alike. |
| `tests/fixtures/content/` | Small invented content that tests run on. Tests of code never depend on the real content. |
| `tests/real-content/` | The one exception: the real content held against facts of the approved lists that no check can know, such as "the grammar list has 212 rows" or "the exam has 15 parts" or "every vocabulary node holds words of its own level". They read all of the content, so `vitest.config.ts` gives them a minute per test, not the default 5 seconds. |
| `tests/content-pipeline/` | Seam 1: run the pipeline on fixture content and assert on the report. |
| `tests/vocabulary-scope/` | The scope rule and the corrections, on invented rows of a word list. |
| `tests/learning-engine/` | Seam 2: the learning engine's functions, with a seeded stand-in for randomness. |
| `tests/audio/` | How numbers are spoken, and the audio command on fixture content with a stand-in for Piper. |
| `tests/anki-export/` | The exact text of the Anki file for a few invented words, in each language. |
| `tests/assistant-grading/` | The prompt and the score rule, on invented tasks (`tasks.ts`). The expected criteria and points are written out from the official score sheets. |
| `tests/search/` | Search on a small invented catalogue (`catalogue.ts`): what a query finds, in which order, and which passage a result shows. |
| `tests/progress-store/` | The progress store on a stand-in for browser storage, and the progress file. `older-versions.test.ts` holds text saved by each earlier version. |
| `tests/language/` | The interface strings of the three languages, compared key by key. |
| `tests/browser/` | Seam 3: whole journeys in a browser. |
| `src/pack-builder/` | A learner's own exam book in, a private pack out, as a book zip (`write-book-zip.ts`, `zip.ts`). `cli.ts` is the command; `vite-plugin.ts` keeps packs out of the site build. The pack format's schema is `src/content-model/pack.ts`. |
| `tests/pack-builder/` | Seam 4: build a pack from a synthetic book (`fixture.ts`) and assert on the pack. |
| `src/book-store/` | The exam books a learner added from a zip, kept in the browser's own storage (OPFS): add a book from a zip with progress (the stored book, or the problems that kept it out), list them, read a description and an answer key, give an address for a file, remove one. `read-book-zip.ts` reads and checks a zip without holding it in memory. How it stores: [docs/private-packs.md](docs/private-packs.md), "Adding a book in the app". |
| `tests/book-store/` | Reading and checking a book zip, on the fixture book made into a zip by the build command. Storing is covered by `tests/browser/books.spec.ts`. |
| `src/pack-loader/` | Hands the books of the book store to the private exam view (`#/packs`, `src/app/PacksPage.tsx` and `PackExamPage.tsx`): the list, a book's answer key, an address for each of its files. `vite-plugin.ts` copies PDF.js's resources into the site. See [docs/private-packs.md](docs/private-packs.md), "Books in the app". |
| `public/` | Files the build copies into the site as they are: the web app manifest (`manifest.webmanifest`) and the icons (`icons/`). See [The installable app](#the-installable-app). |
| `src/app-install/` | What makes the site an installable app that is not a file of the site: `icons-cli.ts` is `pnpm icons`. |
| `src/service-worker/` | The service worker that keeps the whole site for offline use (`sw.ts`), with its own `tsconfig.json`, since it runs in a worker, not a page. `download.ts` is its download of the site, which reports how far it is; `messages.ts` holds what the worker and the pages say to each other. The page's side, registering it and the line at the bottom of every page (the download's progress, a new version), is `src/app/newVersion.ts`, `offlineLine.ts` and `UpdateLine.tsx`. See [Offline and updates](#offline-and-updates). |
| `tests/service-worker/` | The download on a stand-in for the cache and the server: what it reports as files are kept. And the page's side: what the line says, from the worker's messages. |
| `tests/built-site/` | Seam 5: the site built with the project's Vite config from the fixture content (`buildSite` in `built-site.ts`), and assertions on its files: the manifest, the icons, the tags of the page, the list of files the service worker keeps. |

The app never reads node files. It fetches files that the pipeline writes at
build time, each only on the page that shows it:

| File | Holds | Fetched by |
|---|---|---|
| `content/index.json` | The chapters and every node's summary, both in curriculum order. A published conversation's summary says whether one of its lines can be typed by ear (`lineToType`), so the tree counts what is due without its practice file. | Every page. |
| `content/nodes/<id>.json` | One node's page. For a conversation: where the people are, its speakers, its lines with their translations and recordings, its new words and its items (`ConversationContent`). | That node's page and its test; the weak-points page and a session of today's practice, for the topics they ask about. A conversation's file: only its page. |
| `content/practice/<id>.json` | One node's made questions: its listening questions, and its sentences to say in German (`practice-data.ts`). Every published node with a pool has one, and so has every published conversation: the questions made from its lines, for its node check (`conversationQuestions`). A node that is coming soon and an exam part have none. | That node's test, and a session of today's practice that asks about the node. Never its page. |
| `content/checkpoints/<level>.json` | The pool of every published topic of the level that has one (`checkpoint-data.ts`). | That level's checkpoint (`#/checkpoint/<level>`). |
| `content/official-mock-exams.json` | The exams the readiness view links to. | The readiness view (`#/readiness`) and the exam stop that ends the tree's last level. |
| `content/mock-exams.json` | The original mock exams: title, status and modules of each. | The list of mock exams (`#/mock-exams`) and a module's page. |
| `content/mock-exams/<id>.json` | One mock exam with its parts. | Its card in the list, and its modules (`#/mock-exams/<id>/<module>`). |
| `content/search/<language>.json` | The text of every published node as a list of passages, in one language plus the German. | The search page (`#/search`), in the learner's language only. |
| `content/overview.json` | Every grammar table. | "All grammar at a glance" (`#/overview`). |
| `content/progress-page.json` | How many words are in scope, and each chapter's "you can now" line (`ProgressPageData`). | The progress page (`#/progress`), and a test's result that names a finished chapter. Never the tree. |
| `content/audio/<key>.mp3` | The audio of one piece of German. | Only when the learner presses its play button. |

So the first load of the tree does not grow when content is written; only
`index.json` grows, by one summary per node. Keep it that way: text that only
one page needs goes into that page's own file, not into the index.

Page addresses live after the `#`, for example `#/node/grammar-001`. The site
is plain files, so this is what keeps direct links and reloads working on
GitHub Pages and from a local folder.

## Tests and progress

- A test is taken at `#/node/<id>/test`. For any node with a pool (grammar,
  vocabulary, phrases) it is a **round**: `NodeTest` in `src/app/TestPage.tsx`
  holds the round, shows one question per screen (`RoundRun.tsx`), then the
  result (`RoundResultPanel` in `TestResult.tsx`). Each answer is checked as
  soon as the learner asks for it; a question answered wrong comes back later
  in the same round; the round ends when every question has been answered
  right, and that marks the node done. There is no pass mark: the result
  shows how many questions were right at the first try, and the ones missed
  at the first try with their reasons. A new round draws afresh.
- **The round is the learning engine's.** `startRound(pool, size, random)`
  draws it as `drawQuestions` does (10 questions, or the node's
  `attemptSize`). A `Round` is plain data: its `questions` (a question is
  named by its place there, from 0), the `queue` of places still to ask, and
  `answered`, every answer given with its check. `roundQuestion(round)` is
  the question asked now (`again` says it was asked before);
  `answerRound(round, answer)` checks the answer and gives the round after
  it: a miss goes back into the queue after three other questions, or last
  when fewer are left (`MISS_COMES_BACK_AFTER`). `roundEnded`, `roundResult`
  (`rightAtFirstTry`, and per question the first answer and its check) and
  `applyRound(progress, nodeId, round, day)`, which marks the node done once
  the round has ended, keeps it as a passed test was kept (`attempts` grows by
  one) and saves what the round showed (below), are the rest.
  `timesAsked(round, place)` is how often a question was asked (a second try
  is the same asking), and `questionAnswered(round)` the question that the
  last answer was given to, with its own `again`. A round that is left
  before its end leaves the node as it was; only its misses are saved, each
  when it is made (`applyRoundAnswer`, below).
- **A near miss and its second try.** Only a vocabulary question that asks
  for the word (`word-for-meaning`) has near misses; a grammar or phrases
  question is checked exactly, because there one letter is often the whole
  point (*den* or *dem*). `checkAnswer` gives a wrong answer to such a
  question its `nearMiss` (`NearMiss`): `article` (the noun with another
  article or none), `sibling` (a sibling word or one of its accepted answers,
  with the word typed and its class), or `letter` (one letter added, missing
  or changed, or two neighbours swapped, in a word of five letters or more
  that is not another word of the node), looked for in that order. What the
  check needs is in the question, put there by `vocabularyPool`: the word's
  `class`, its `siblings` (the words that it names in `tooCloseTo` or that
  name it) and its `lookalikes` (the node's words one letter away). The
  review record does not cover these three, so no node needs a new review.
  In a round, `answerRound` leaves a near miss at the head of the queue:
  `roundQuestion(round).secondTry` is then the fault to hint at, and the
  next answer is the second try (`secondTry: true` in `answered`). Right at
  the second try, the round goes on and the question does not come back;
  wrong again, however nearly, it is a miss. `roundResult` keeps `correct`
  as "right at the first try" and adds, per question, `nearMiss` and the
  `secondTry` with its check, and the count `rightAtSecondTry`
  (`isRightAtSecondTry`); a later review counts every question that is not
  `correct` as a miss. A checkpoint gives the second try too, and its score
  counts the answer that decided (`countedAnswers`): a word right at the
  second try is right there, and the checkpoint's result lists it under
  "Right at the second try" with its first answer, as a round's result does.
  The slips accepted with a note (umlaut substitutes, capitals) are right as
  before.
- **Listening questions are made questions.** A round also asks by ear,
  with questions that nobody writes: the content pipeline makes them from
  what a node already has, into `content/practice/<id>.json`
  (`src/content-pipeline/practice-data.ts`, `NodePractice`). The two kinds
  are question types of their own (`isMade(question)` tells a made question
  from a written one; `MADE_QUESTIONS` in the content model says of each
  made type whether it is heard, whether it needs a translation, whether a
  round or a check asks it and what it is made from, and the engine's
  `isHeardQuestion`, `isMadeFromExample`, `isAnsweredByTheSentence` and
  `askedInARound` read it): `hear-and-choose`, made by
  `hearAndChooseQuestions(examples)` from each example of a grammar node and
  of a phrase (the learner hears the sentence and chooses its translation
  among those of four examples; two translations that read alike are never
  offered together, by the rule of the vocabulary pool, and an example
  without three such others gets no question), and `hear-a-word`, made by
  `hearAWordQuestions(words)` from each word of a vocabulary node (the
  `meaning-of-word` question of that word, heard and not read: the same
  options, the same answer, the definitions in simple German). Each carries
  the `audio` of its example or word, so nothing is recorded for it, and its
  `prompt` is the German that is heard, which the page shows only in the
  feedback. They are in no pool: the blind review of a node, the checkpoint,
  the index, the node's page and search know nothing of them.
- **When they are asked.** `askable(made, { listening, language })` is what
  can be asked now: nothing that plays a recording while the learner has
  switched listening off, and no sentence for its meaning in simple German,
  which has no translation. `startRound(pool, size, random, made)` takes
  those (a page gives it `askedInARound(made)`, the two kinds that a round
  asks): it adds two heard sentences to the draw (`LISTENING_IN_A_ROUND`),
  and in a vocabulary round it asks three of the round's words by ear in
  place of the written question about their meaning, so the round keeps its
  size and asks about a word once. A missed listening question comes back
  like any miss. `roundAsking(round, pool, made, random)` brings a round
  that goes on in line when the switch is used or the language changes: a
  heard word still to be asked is asked in writing in its place, a heard
  sentence still to be asked leaves the round, and what the round lacks is
  given to it. A miss that waits to come back keeps its distance through
  that: three other questions from its miss, or last when fewer are left.
  The switch is `ListeningSwitch.tsx`, above a round or a
  session that can ask by ear; it holds for that round or session and the
  next ones of the visit, and a new visit asks by ear again.
- **What an answer by ear does.** A heard word names its `word`, so a miss
  by ear is a miss of the word, saved as a miss of a written question is. A
  missed sentence comes back in its round and is not saved as a missed
  question: it is in no pool to be asked from again. A sentence heard and
  answered right at the first try is one of the sentences understood by ear:
  `applyRound` adds its code (`HearAndChooseQuestion.sentence`, made from
  the German, so the same sentence counts once wherever it stands) to
  `progress.heard` through `understoodByEar`, and
  `sentencesUnderstoodByEar(progress)` is the count, which the progress
  page shows.
- **Hear and type, and say it in German** are the two made questions of the
  node checks (below); a round asks neither. Both are made from the
  examples of a grammar node and of a phrase, beside "hear and choose".
  `hearAndTypeQuestions(examples)` makes a `hear-and-type` question of each
  example of eight words at most that writes no number in digits: the
  learner hears the sentence and types it. `checkAnswer` compares the words
  in their order (`checkHeardSentence`): capitals are not required, nor the
  marks around a word (commas, the closing mark, quotation marks, a dash
  that stands alone), and an umlaut written with its substitute is accepted
  with the note of every typed answer. A wrong answer gets
  `AnswerCheck.words`: the sentence word by word, each with `differs`, laid
  along what was typed so that a word left out does not mark the words
  after it; the feedback shows the sentence with those words marked
  (`ComparedSentence` in `RoundRun.tsx`). A sentence typed right at the
  first try is a sentence understood by ear: it has the `sentence` code
  that "hear and choose" has, so a sentence counts once.
  `sayItInGermanQuestions(examples)` makes a `say-it-in-german` question of
  every example: the learner reads its translation (`meaning`, in English
  and Persian), says or types the German, opens the German sentence with
  its play button, and marks their own answer (`SelfMark`: "had-it",
  "almost", "not-yet"). The mark is the answer: `checkAnswer` counts
  "had-it" as right and the other two as misses, and the app reads no text
  (`isMarkedByLearner`). On the page (`SayItInGerman.tsx`) the three marks
  are buttons that give the answer at once (`QuestionView`'s `onGive`), so
  such a question has no "Check" button; the feedback's verdict is the
  mark. Until the mark is given the learner can record what they say and
  hear it beside the opened sentence ("Record yourself" under
  [Audio](#audio)); the app does not listen to the recording, and the mark
  is the answer as before. A recognise-only node gets neither question: the pipeline makes
  none for it, and it is asked by ear and by meaning only. A vocabulary
  node has no node check, so the examples of its words give none. With
  listening switched off "hear and type" is not asked, and in simple
  German "say it in German" is not (`askable`).
- **Saved misses and the weak points.** Every miss is saved: a question of
  a round that was not right at the first try, also one right at the second
  try, is saved when it is made. `NodeTest` gives every answer with
  `answerNodeRound(round, answer)`, which is `answerRound` and marks the
  answer that decides a first-try miss (`RoundAnswer.saved`), and calls
  `applyRoundAnswer(progress, nodeId, round, day, pool)` at once, which
  saves that miss; so a round that is left, or given up for a new one,
  loses none. That is all an answer does: the node becomes done, its other
  words or its check enter review and the day's work is counted when the
  round ends. The end may come days later, and `applyRound` then leaves a
  miss that was saved when it was made as it stands by then: with its own
  due day, with a right answer given in today's practice since, or out of
  review. It saves a miss only for a round that was not saved answer by
  answer (one answered with plain `answerRound`). A question of a grammar or phrases node is saved by
  its id, a question of a vocabulary node by its word; a missed sentence to
  hear is saved nowhere (below). They are in `progress.review`,
  by node (`NodeReview`: `questions` and `words`), each with the `Review` of
  the schedule: its step, the day it is due (the next day), and how and on
  which day it was last answered. Such a thing is a **weak point**
  (`isWeakPoint`) until it has been answered right on two different later
  days. `applyAnswer(progress, nodeId, question, 'right' | 'miss', day)` is
  the one rule for an answer outside the schedule, in a round or in
  practice: a miss starts the count again; a right answer counts for a weak
  point only, and only on a later day than its last answer, so two on one
  day count once. A missed question is removed when it stops being a weak
  point; a word stays in review and is just not listed. When the answer
  that takes it out of the weak points came outside the schedule, the word
  stands from that day like a word that was not missed: due in 7 days, with
  no review behind it, so it is not "known" before a review has asked it
  after those days (`answeredOutOfTurn`).
  `unmarkDone` removes everything a node has in review. A miss saved while
  its round has not ended says so (`Review.inRound`, until the next answer
  to it): a round is no review, so "needs another look" does not count it.
- **Word review.** Ending the round of a vocabulary node puts every word of
  the node into review, also the words the round did not ask:
  `applyRound(progress, nodeId, round, day, pool)` takes the node's pool for
  that and calls `enterReview(progress, nodeId, pool, day)` after the misses
  are saved. A word that is not in review yet enters at the step of a word
  that was not missed (due in 7 days); a word that is there already stays
  where it stands, so the words the round has just missed keep their miss
  (due the next day, and weak points), and a later round of a done node
  only adds what is missing. `thingsInReview(progress)` is everything in
  review, each as a `ThingInReview` (its node, `word`, `missed-question` or
  `node-check`, its key, its `Review`); the weak points are the words and
  questions of them that `isWeakPoint` names. Un-marking the node takes its
  words out.
- **Node checks.** A done grammar or phrases node is in review as a node
  check (`NodeReview.check`, a `NodeCheck`): the same `enterReview` gives it
  one when its round ends, first due after the same gap (7 days). An exam
  part has no pool and is never in review. A done conversation has a node
  check too, which asks its lines and not a pool ("A done conversation
  comes back in review" below). In a session a check is three
  questions of its node (`REVIEW_SETTINGS.questionsPerCheck`), asked one
  after the other: the node's missed questions first, then questions the
  learner was never asked, then any. "Asked" is saved with the check
  (`NodeCheck.asked`, the ids): a round adds the questions it asked, and a
  check the ones it asked. A missed question that the session asks by
  itself is left to that asking. Each answer counts for its question as in a
  round (`applyAnswer`: a miss is a saved miss, due the next day) and for
  the check: the first miss puts the check back to the first step at once,
  and when all three answers are in and right it is one step on. A session
  left before that leaves the check due. `unmarkDone` takes the check out
  with the rest.
- **The made question of a check.** The first check of a node asks three
  written questions. From the second check on (a check that was passed or
  missed before: its `Review` has a `last`), the last of the three is a
  made question of the node, from `SessionSource.made`, and the other two
  are drawn as before. "Hear and type" and "say it in German" take turns,
  and the step of the check says whose turn it is, so nothing is saved for
  it: a check at an even step (also the first step, where a miss puts it)
  hears and types, a check at an odd step says it in German, and at the
  last step, where a check stays, it is always "hear and type" (the last
  step is an even one since the gap of 3 days went; with that gap it was
  an odd one, and always "say it in German"). Where
  only one of the two can be asked, it has every turn; the sentence is
  drawn anew each time. A recognise-only node is never asked to produce:
  its check hears a sentence and chooses its meaning (`hear-and-choose`),
  where the node has such questions. With no made question to ask, a check
  asks three written ones. A made question is in no pool: it does not
  count as asked, and a miss of it is not saved as a missed question, so
  it moves the check back and comes back once in the session, and that is
  all. `sessionAsksByEar(things, sources)` says whether a session plays a
  recording at all; only then does the page show the listening switch.
- **"Needs another look"** (`needsAnotherLook(progress, nodeId)`) marks a
  done node that the learner keeps missing in review; the node stays done.
  A grammar or phrases node, and a conversation, has it after two node
  checks in a row with a miss (`NodeCheck.missed` counts them); a
  vocabulary node when a third or
  more of its words were missed at their last review. The words a round
  missed do not count, whether the round has ended or not
  (`Review.inRound`), nor any miss up to the day of the node's last round
  (`NodeReview.roundOn`). A passed check clears the mark, and so does a new
  round that ends (`applyRound`), or for a conversation its items answered
  to the end once more (`applyConversation`). The tree shows it in the node's row (`NodeRow.tsx`),
  inside the link to the node's page, as a word and without the accent.
- **Done nodes from before review** (progress saved by versions 1 to 4, and
  by version 5 before it had node checks) have nothing in review and so
  nothing due. They enter five a day (`REVIEW_SETTINGS.olderNodesPerDay`),
  in curriculum order: `olderNodesEntering(nodes, progress, day)` names the
  ones of today, and `enterOlderNodes(progress, nodes, pools, day)` puts
  them in, due on that day (`olderNodeEnteringReview`), at the step of a
  thing that was not missed: answered right, it comes back after 21 days,
  and a word counts as known from that first answer (the node was learned
  before review existed, after a gap that nobody measured). `progress.olderNodes`
  holds the day and how many entered on it. The days count as the learner
  comes. `src/app/olderNodes.ts` loads the files of the day's nodes: the
  tree starts it when it opens, and today's practice waits for it before it
  draws. A node that still waits and whose new round misses a question
  enters with that miss, as it would at the end of the round
  (`applyRoundAnswer`): with a word of its own in review it would never be
  let in. A conversation that was done before a done conversation entered
  review waits like them and enters in its turn, with its node check; it
  has no pool, so `olderNodes.ts` loads nothing for it.
- **Today's practice** is `#/practice` (`src/app/TodaysPracticePage.tsx`):
  one short session of what is due. `reviewable(nodes, progress, asking)`
  is what it can ask of: the things in review of the published nodes of
  the index, without what cannot be asked at all as things stand
  (`asking`: the language, and listening on or off). That is the check of
  a conversation of whose lines nothing can be asked that way: in simple
  German with listening switched off, and in simple German when the
  conversation has no line to type (`NodeSummary.lineToType`).
  `questionsDue(reviewable(…), day)` is the number in the tree's panel,
  and `drawSession(reviewable(…), day, random)` the things of one
  session: the most overdue first, 30 questions at most, equally overdue
  things mixed. The tree and the page give the same `asking` (the tree:
  listening on, as a new visit begins), so what is counted is what a
  session asks, and no session is made of things it cannot ask. Without
  `asking`, `reviewable` gives everything in review. The page then
  loads the topics of those things and calls
  `startSession(things, sources, random)`, where a `SessionSource` is a
  topic's pool, whether it is recognise-only, and its made questions that
  can be asked now. A session asks what can be asked in the language it
  began in; when the language changes and a question still to come cannot
  be asked any more (`sessionCanGoOn`: a sentence to say in German, in
  simple German), the page draws the session again from what is still due,
  as it does when the listening switch is used. A missed question is
  asked as it was, and a node check asks its three questions ("Node
  checks" above). A word is asked by its meaning (`meaning-of-word`), by
  ear (`hear-a-word`, from the made questions that the `SessionSource`
  holds as `made`) and into German (`word-for-meaning`) in turn, and its
  step says whose turn it is, so nothing more is saved for it: every right
  answer is one step and one way on, and a word at the first step, where a
  miss puts it, is asked into German, with its article. A recognise-only
  node is never asked into German, and with listening switched off the two
  written ways take turns. The session's round is `of: 'practice'`, as practice of the weak
  points: `RoundRun` checks each answer at once, a near miss gets its
  second try, and a miss is asked once more and no third time.
  `applySessionAnswer(progress, session, day)` saves each answer as it is
  given, through `reviewed`: right at the first try is one step on, a miss
  (also right only at the second try) goes back to the first step and is
  due the next day, and a missed question leaves review after the right
  answers of two days. The answer to a miss that is asked once more
  changes nothing. A session is not kept: one that is left is over, and
  the next visit draws from what is still due. What a topic does not have
  any more (`Session.gone`) is taken out of review (`takeOutOfReview`), or
  it would be due for ever. The end of a session offers another session
  when more is due, and always the next recommended topic.
- **Progress as what the learner can do** is four things, all the
  learning engine's. *Words known*: `wordsKnown(reviewable(nodes,
  progress))` counts the words whose last review came after a gap of 7 days
  or more and was right (`isKnown`, `DAYS_TO_KNOW_A_WORD` in `review.ts`).
  The step tells the gap: a right answer is one step on, so the word was
  asked after the gap of the step before. No answer in a round or in
  practice makes a word known, and a learner who answers late has the word
  counted at its next review. *Sentences understood by ear*: above. *The
  day counts*: `progress.days` holds, for each day with work, the questions
  answered and the nodes made done (`DayWork`), oldest first, for the last
  60 days (`DAYS_KEPT`). A round that ends counts its questions, each once;
  a session of today's practice and practice of the weak points count each
  answer as it is given; a practice task counts its items and a Lesen or
  Hören module of a mock exam its items; a conversation that ends counts
  its items, each once; a node counts on the day it becomes done. So `applyAttempt`, `applyEnteredScore` and
  `recordMockExamResult` take the day as their last parameter, and the app
  always passes it. A checkpoint counts nothing. `lastDays(progress, day)`
  is what a page lists, the newest first; a day without work is not there.
  *Finished chapters*: `finishedChapters(nodes, progress)` names the
  chapters whose nodes are all done (a chapter with a node that is coming
  soon is not finished), and `chapterFinishedWith(nodes, progress, nodeId,
  wasDone)` the chapter that a test has just finished. A chapter's
  conversation is left aside by both: coming soon, published or done, it
  does not decide whether its chapter is finished, so a conversation that
  is published later never takes a finished chapter away, and a
  conversation that becomes done finishes none.
- **The progress page** is `#/progress` (`src/app/ProgressPage.tsx`), linked
  beside the weak points on every page (`ReferenceLinks.tsx`); the tree has
  no panel for it and keeps its counts of done and remaining topics. It
  shows the words known of the words in scope, the sentences understood by
  ear, the last days, and the "you can now" line of every finished chapter,
  with the chapter's conversation offered under it while the learner can
  still take it.
  It looks back only: no streak, no points, no goal. The words in scope and
  the lines are in `content/progress-page.json`, the page's own file.
- **A chapter's "you can now" line** (`youCanNow` in `chapters.yaml`) is
  also shown when the chapter is finished: `ChapterFinished`
  (`src/app/ChapterFinished.tsx`) stands in the result of the test that
  made the chapter's last topic done: a round (`RoundResultPanel`), a
  passed practice task, or a score that made a writing or speaking part
  done. It shows nothing for any other result, and the result does not wait
  for the line.
- **The weak-points page** is `#/weak-points` (`src/app/WeakPointsPage.tsx`),
  linked beside search and the grammar overview on every page
  (`ReferenceLinks.tsx`); the tree has no panel for it.
  `weakPointsByNode(nodes, progress)` gives the weak points by published
  topic in curriculum order, and the page loads the files of those topics
  for the text of each question (`questionsOfWeakPoint`).
  `practiceOfWeakPoints(points, sources, random)` starts practice: one
  question per weak point, those due first, as many as a session holds
  (`REVIEW_SETTINGS.sessionSize`), a word by one of its two questions, and
  never into German where its topic is recognise-only (a `PracticeSource`
  is a topic's pool and whether it is recognise-only, as a session's
  source). Its
  round is `of: 'practice'`: each answer is checked at once by the same
  `RoundRun`, a miss is asked once more and no third time. The page saves
  each answer as it is given with `applyPracticeAnswer(progress, practice,
  day)`, so a practice that is left keeps what was answered; practice makes
  no node done. `answerForReview(round)` says what the answer just given
  means for review (right at the second try is a miss).
- **The day** comes from `src/app/today.ts` (`today()`: the days from 1
  January 1970 to the date on the learner's own calendar) and is passed to
  the engine, which never reads a clock. A browser journey moves the day
  with `page.clock.setFixedTime`.
- **A round in progress is kept on the device** (`src/app/roundInProgress.ts`,
  its own storage key, not the progress store, so the progress file does
  not hold it). `NodeTest` keeps the round after every answer and opens on
  it at the next visit: the same question, the same answers, a second try
  that still waits. One round is kept, the one answered last; it goes when
  it ends, when the learner answers in the round of another node, or with
  "New round" in the line above a round that goes on. The engine's
  `keptRound(saved, pool)` decides whether what was kept can go on: it must
  be the round of a node that has not ended, and each of its questions must
  still be in the pool as the round asks it, so a round kept before the
  content changed is dropped. `keepRound` keeps only a round that goes on:
  one without an answer is not kept, so that opening a test drops no round
  of another topic. A kept round that has nothing left to ask in the
  language of the visit (only sentences to hear, opened again in simple
  German) has ended: the page opens on its result and the node is done. A
  kept round holds whole questions: a change to the shape of a question or
  of a round raises `KEPT_VERSION` there (2 since the listening questions:
  the pool it is held against is the node's pool with its made questions,
  and the state of the listening switch is kept beside the round; 3 since a
  question about a word carries the word's recording, and an answer may say
  that its miss was saved). A checkpoint's round
  is not kept.
- **The page of a round.** `RoundRun` gets the round and asks for its next
  state through `onAnswer`; it keeps only the answer being given and whether
  the feedback to the last answer is still on screen. One main button: "Check"
  (off until the answer is whole), then "Next", and after the last answer
  "See the result". After a near miss the question stays open with what was
  typed, and the hint (`SecondTryHint`: "Almost", the fault, "Type it once
  more") stands where the feedback will; "Check" is off until the answer has
  been changed, so a second press of Enter does not spend the try. Once checked, the question stands as it was answered (a
  disabled `fieldset` switches its fields off) and the feedback stands under
  it: right or wrong, the learner's answer where it was wrong, the right
  answer, a slip accepted with a note as a result shows it, the question's
  explanation, and the "report a problem" link, which moves from the question
  into the feedback. Where the German of the question has a recording, the
  feedback has its play button with that German beside it
  (`germanToPlay(question)`): what a listening question played, and after a
  written question about a word the word as it is learned. The feedback is in an element with `role="status"` that
  is on the page from the start, so a screen reader announces it; the
  keyboard goes to the main button. A question asked again keeps its number
  and says "Once more" beside it.
- An exam part has no pool. For a reading part the same address runs
  `PracticeTest` (`src/app/PracticeTest.tsx`) on one of its practice tasks
  (`hasPractice(content)` in `src/content-model/scoring.ts`): the texts and
  all items on one page, as in the exam, then the result of every item. The
  engine's `nextTask` picks the task (another one on a retry) and
  `scoreAttempt(task.items, answers)` scores it per item when the learner
  checks the whole task; it is passed at 90% (`passMark`), and `applyAttempt`
  marks the part done. This rule is the exam part's alone: a node with a
  pool has a round and no pass mark. An item is a `Question`, so
  `QuestionView`, `AnswerText` and the "report a problem" link serve it too.
- A listening part runs the same `PracticeTest`. Its task's texts are heard
  (`isHeard(text)` in `scoring.ts`): each is a list of lines, each line with
  its speaker and its `audio` in that speaker's voice. While the items are
  answered the page shows only `PlayRecording` (`src/app/PlayButton.tsx`),
  which plays the lines one after the other; the result shows what is said,
  line by line, each with its `PlayButton`. A task holds texts to read or
  texts to hear, as `textsAre` in its part's format says. The views of a
  task (`TaskTexts`, `TaskItems`, `ItemResults`) are in
  `src/app/ItemTaskView.tsx`, shared with the mock exams.
- A task that the app scores per item (`ItemTask` in the content model:
  texts and items; schema `itemTaskSchema`, compiled by `compileItemTask`,
  formats per exam part in `ITEM_TASK_FORMATS`, format check
  `itemTaskProblems`) does not depend on the node that holds it, so a mock
  exam's reading parts can take the same shape, and a Hören part the same
  mechanism. A new item type is a new question type plus a place in the
  `taskItem` union of the schema; a new exam part is a row in
  `ITEM_TASK_FORMATS`. (`ExamTask` is the other kind of exam task: the
  writing or speaking task that an AI assistant grades.)
- Every exam-part page, of all 15 parts, begins with the same three panels
  (what the part asks, how it is scored, how to approach it):
  `ExamPartSections.tsx`, from the node's `explanations`. What follows
  depends on the module: the button to the practice task (Lesen), or the
  task, prompt and score of `ExamTaskSections` (Schreiben, Sprechen).
- Every rule is in `src/learning-engine/index.ts`: for a round `startRound`,
  `answerRound`, `roundResult`, `applyRoundAnswer` and `applyRound`; for the
  weak points
  `applyAnswer`, `weakPointsByNode`, `practiceOfWeakPoints` and
  `applyPracticeAnswer`; for today's practice `enterReview`, `reviewable`,
  `startSession` and `applySessionAnswer`; for the mark of a node and the
  older done nodes `needsAnotherLook`, `olderNodesEntering` and
  `enterOlderNodes`; for a practice task
  `nextTask`, `passMark`, `scoreAttempt` and `applyAttempt`; `checkAnswer`
  and `isDone`; and for a checkpoint `drawCheckpoint`, `checkpointRound` and
  `scoreCheckpoint`. Components call these and hold no rule of their own.
- Each round shows what the learner chooses from in an order of its own:
  `asAsked(question, random)` draws the options of a multiple choice, gap
  fill or `meaning-of-word` question, and the partners of a matching
  question (never in the order of the answer). `drawQuestions`, and so
  `drawCheckpoint`, give their questions as asked; a practice task or a
  part of a mock exam is asked through `taskAsAsked(task, random)` when it
  starts. The order is kept in the round's state, so it stays while the
  round runs, when a missed question comes back, and across a change of
  language. An answer names an option,
  never its place, so scoring, the review sheets and the saved progress do
  not depend on it. A new question type with something to choose from gets
  a case in `asAsked`.
- A level's checkpoint is at `#/checkpoint/<level>`
  (`src/app/CheckpointPage.tsx`); the tree ends each level's line with it. It
  asks through the same `RoundRun` as a node's test, so each answer is
  checked at once with the same feedback, and a new question type works in
  it without more code. Its round is `checkpointRound(checkpoint)`: it asks
  each question once, never again, and `applyRound` gives its progress back
  unchanged. `drawCheckpoint` asks 30 questions at most
  and 5 at most of one node, dealt in rounds over the published nodes of the
  level: up to 6 nodes give 5 each, 7 to 29 nodes share the 30 evenly, and
  from 30 nodes on a checkpoint asks 30 nodes drawn at random, one question
  each. A node without a pool gives none; an exam part and a conversation give none either (`givesToCheckpoint` in the learning engine). `scoreCheckpoint(checkpoint, countedAnswers(round))` reports the nodes
  with wrong answers, and keeps the notes of a typed answer accepted with a
  note, which the result lists as after a test (`NotedAnswers` in
  `TestResult.tsx`). A checkpoint is advice: it never reads or changes the
  progress. What the nodes of a level give to it is one file,
  `content/checkpoints/<level>.json`, written by
  `src/content-pipeline/checkpoint-data.ts`, so a checkpoint needs one request
  however many topics its level has. The stop of the checkpoint ends with the
  way on to the next level.
- A writing or speaking node has no test of questions. Below the three
  panels of every exam part, its page (`src/app/ExamTaskPage.tsx`) shows the
  task, a button that copies a prompt
  for an AI assistant, and a box for the score that comes back;
  `applyEnteredScore` keeps the score and marks the node done at 90 of 100.
  The three pieces (`TaskSheetView`, `CopyPrompt`, `ScoreEntry` in
  `src/app/AssistantGrading.tsx`) know nothing of nodes or progress, and the
  prompt comes from `assistantPrompt(task, language)` in
  `src/assistant-grading/`, so a mock exam can use them for its own tasks.
  The app only copies text; it never calls an AI service.
- The score of one task is its points brought to a scale of 100
  (`src/assistant-grading/score.ts`). Schreiben: the share of the task's own
  points (40, 40, 20). Sprechen: the part's criteria count for 84 points and
  pronunciation, rated on that part alone, for its official 16. The prompt
  states the same rule to the assistant.
- A vocabulary node writes no questions. `vocabularyPool(words)` in the
  learning engine makes its pool: for every word one `meaning-of-word`
  question (the word with its article, choose its meaning) and one
  `word-for-meaning` question (the meaning, type the word; a noun only with
  its article, through `checkTyped`). The second shows the kind of word
  beside the meaning (`strings.wordKinds`: the word classes, with "what you
  say" for an interjection), so that *der Dank*, *danke* and *danken* can be
  told apart. The content pipeline calls it once
  (`src/content-pipeline/vocabulary.ts`) for the compiled node and for the
  review, so what was reviewed is what is asked. In the compiled node both
  questions of a word carry the word's recording (`audio`), which the
  feedback plays; the review record does not cover it. A `word-for-meaning` prompt
  is the meaning in each language (`de` is the German definition); the app
  shows the one of the page's language. `drawQuestions` draws a round so that
  it asks about a word once and takes the two directions in turn; for a pool
  of other questions it is `drawAttempt`. Its page is
  `src/app/VocabularySections.tsx`. The words, as `VocabularyWord`, are what
  an export (Anki) or audio of words reads; `asLearned(word)` is the word
  with its article, or a reflexive verb with its *sich*, as it is said,
  shown, exported, found and asked.
- A vocabulary page ends with the export to Anki (`src/app/AnkiExport.tsx`):
  the words of that node, or of every vocabulary node the learner has
  started, as a file the browser saves. "Started" is `startedVocabulary` in
  the learning engine: published, and done or in progress by `nodeState`.
  The other nodes' files are fetched only when the learner asks for that
  export. The file is `ankiText(words, language)` in `src/anki-export/`:
  Anki's plain-text import with file headers (Anki 2.1.54 or newer), one
  Basic note per word, the word with its article in front, the meaning in
  the page's language (the German definition in simple German; Persian
  marked right to left) and the example on the back. Each note has a GUID
  made from its word, so an updated file updates the cards instead of
  copying them. The top of that file says why each header is there.
  Anki costs money on the iPhone, so the panel's text (`ankiText` in the
  string files) gives the free route:
  Anki on a Mac or Windows computer, sync to a free AnkiWeb account, then
  study in the phone's browser at ankiweb.net (on Android, AnkiDroid).
- Whether a node has a pool or is graded by an assistant: `hasPool` and
  `isAssistantGraded` in `src/content-model/scoring.ts`; which page it has:
  `isGrammar`, `isVocabulary`, `isPhrases`, `hasPractice`, `hasExamTask`. Use these
  rather than testing for a key of the content. The app imports
  these from that file, not from `index.ts`, which holds the schema that only
  the pipeline needs.
- Progress: read it with `useProgress()` and change it with
  `updateProgress((progress) => …)` from `src/app/progress.ts`, where the
  function comes from the learning engine.
- Backup is at `#/backup` (`src/app/BackupPage.tsx`): export writes
  `deutsch-tree-progress-<date>.json`, import reads it back and asks before it
  replaces progress. Nothing is uploaded. Progress for a node that the content
  no longer has is kept, never pruned.
- Saved progress and the exported file are the `Progress` object plus a
  `version`. To add a field: add it to `Progress` and `emptyProgress` in the
  learning engine, give it a reader in `READERS` in
  `src/progress-store/index.ts` (a missing value reads as empty), raise
  `SAVED_VERSION`, and add the old text to
  `tests/progress-store/older-versions.test.ts`. It is then saved, exported
  and imported with no other code. To reshape something already saved, also
  add a step to `UPGRADES`. The top of that file has the full steps. A field
  that is saved in a shorter form than the engine holds it has a writer in
  `WRITERS` beside its reader: `review` (saved since version 5) writes each
  thing in review as `[step, due day]` or `[step, due day, last answer, day
  of it]`, with 1 for right and 0 for a miss. The words of the done
  vocabulary nodes are saved in that form too, so version 5 holds them. A
  node check is `"check": { "at": […], "missed": 2, "asked": "q1 q2 q7" }`
  (where it stands, the checks missed in a row, the ids of the questions
  asked in one text), and the day of a vocabulary node's last round is
  `"round"`. Ticket #240 put these, and the field `olderNodes` (which may be
  absent, so `emptyProgress` does not have it), into version 5 itself,
  because that version had not reached a learner; ticket #241 put `heard`,
  the codes of the sentences understood by ear, into it the same way, and
  ticket #243 `days`, the day counts, saved as `[day, questions, nodes]`
  with the nodes left out when there were none. The fixes after the review
  of the spec added a fifth number, 1, to the saved form of a miss of a
  round that has not ended (`Review.inRound`). The
  same top of the file says when an addition to `review` needs a new
  version. **A change of the review gaps needs one too**, with a step in
  `UPGRADES`: a saved step is a place in the gaps, so the version number is
  what tells which gaps it counts in. Version 6 is that (the gap of 3 days
  went, "Review: when a learned thing comes back" below):
  `withoutTheGapOfThreeDays` reads text of version 5 with every due day
  as it was saved and every step at the step of the same gap, or of the
  next longer one (what waited 3 days stands with what waits 7). Nothing
  leaves review. One thing is not kept: a word that waited 7 days and was
  no weak point is read without its last answer, because at that step a
  last answer now says "missed, and right on one day since". A field
  inside a node that may be absent (`scores`, the scores typed in for a
  writing or speaking node) is a line in `readNodes` and needs no new version.
- An app never loads progress from a newer version than its own: an import is
  refused with the reason, and such progress found in browser storage is left
  untouched while the page asks for a reload.
- Progress is written to browser storage whole or not at all, with one
  exception: when it does not fit, the store writes it without its oldest
  day counts, one day fewer at each try, so that as few go as have to. They
  only look back, so they are the one thing that may be left out; the page
  keeps every day until it is closed. When the progress cannot be written
  even without a day count, because the storage is full or switched off,
  nothing else is dropped to make it fit: the store keeps all of it for the
  visit and `saveFailed()` is true until a change is saved again. Every page then
  shows a notice (`NotSavedNotice` in `App.tsx`, through `useSaveFailed`)
  that leads to the backup page, where the whole progress can still be
  exported.
- After a milestone the tree suggests a backup once (`BackupSuggestion.tsx`).
  What a milestone is, is `milestonesReached` in the learning engine, worked
  out from the content index: every published topic of a level done, or
  every tenth done topic. Which ones were already mentioned is remembered by
  `src/app/milestones.ts`, outside the progress.
- A node of any kind with a pool is tested the same way. What differs is its
  page: `NodePage.tsx` shows the grammar sections, or for a phrases node
  `PhraseSections.tsx` (what the phrases are for, then a card per phrase with
  its meaning, an example and links to the exam parts it serves). A kind
  gets a page by naming its sections in `SECTIONS_OF_A_PUBLISHED` in
  `src/content-model/index.ts`, a compile step in
  `src/content-pipeline/index.ts`, and a case in `NodePage.tsx`; its
  passages for search go in `search-data.ts`.
- A new question type needs: its schema and compiled type in
  `src/content-model/index.ts`, its review view in
  `src/content-pipeline/review.ts`, a case in `checkAnswer`, in `rightAnswer`
  and in `isAnswered`, a case in `QuestionView` and in `AnswerText`
  (`src/app/QuestionView.tsx`), and its instruction in the three string
  files. The type checker points at each place that is missing. A made
  question type (one that the pipeline makes from an example or a word)
  also gets its line in `MADE_QUESTIONS` in the content model, which says
  when it can be asked and what it is made from; its maker is a function of
  the learning engine, called in `practice-data.ts`; and `germanToPlay`
  gets its case.
- A question whose answer is typed shows `TypedAnswer`
  (`src/app/TypedAnswer.tsx`: the field and the ä, ö, ü, ß buttons) and is
  checked with `checkTyped(text, acceptedAnswers)`. A check says `correct`,
  and for an answer accepted with a note also `notes` (which slips:
  `umlaut-substitute`, `capitalisation`) and `accepted` (the exact spelling).
  A round keeps both with each answer; the feedback shows them at once, and
  the result lists them under "Accepted with a note". A missing or wrong word
  is never a slip; for a vocabulary word it may be a near miss (above).
- A type whose answer is built in steps (word ordering, matching) keeps the
  unfinished answer in the same place as a finished one; `isAnswered` in the
  learning engine says when the test may move on. A type that shows its
  material mixed gets the order from `src/content-pipeline/mix.ts`: `mixed`
  for the reviewer's sheet (it must not lean on the answer), `mixedAwayFrom`
  for the compiled question. Matching partners are drawn again for each
  round (`asAsked`, above). A larger view gets its own file beside `QuestionView.tsx`
  (`WordOrder.tsx`, `FindError.tsx`, `Matching.tsx`).

## The tree: where the learner stands

The rules are in the learning engine, like every rule. The tree
(`src/app/TreePage.tsx`) only lays the answers out.

- **State.** `nodeState(progress, id)` gives `not-started`, `in-progress` or
  `done`. A node is in progress once a result exists for it and it is not
  done: a practice task that was not passed, an entered score under 90, or a
  done node that was un-marked. A round only counts when it ends, and then
  the node is done; a round left half-way leaves the node as it was. Opening
  a page starts nothing. Read
  the state through this function, never from the fields of the progress: a
  node can become done in other ways than a passed pool. "Coming soon" is not
  a state; it is the node's `status` in the content.
- **Un-marking.** `unmarkDone(progress, id)` makes a done node not done,
  takes it out of review (its saved misses, its words and its node check
  go, and with them the mark "needs another look") and keeps the rest, so
  it reads as in progress. The node page offers it.
- **A conversation** (spec #248) is the fifth kind of node: a short talk
  between two people that ends a chapter of grammar, vocabulary or phrases.
  All 70 of the approved list (`docs/approvals/conversations.md`) are
  written and published, 21 of A1, 20 of A2 and 29 of B1
  (`tests/real-content/conversations.test.ts` holds that), so no node of
  the real tree is coming soon: `pnpm content:check` counts 465 nodes, all
  published.
  The index lists it as the last node of its chapter, whatever the order
  numbers of the others are (`inCurriculumOrder` in the content pipeline),
  so the next recommended node reaches it after them, and a conversation
  published into a chapter the learner is past is their next node. Its row
  (`NodeRow`) carries its kind label, since it is not of its chapter's kind;
  filtered by conversations, the tree shows the chapters that end with one.
  It has no test of its own (`hasTest` is false): its items are on its page.
  It gives nothing to a checkpoint (`givesToCheckpoint` in the learning
  engine). Done, it is in review as a node check ("A done conversation
  comes back in review" below).
- **The page of a conversation** (`#/node/conversation-<chapter>`,
  `src/app/ConversationPage.tsx`, shown by `NodePage`) is one line that says
  where the people are, then the steps of the conversation in a fixed order,
  one of them open; a step can be opened at any time. The steps are the list
  `STEPS`, named by `strings.conversationSteps`:
  - *Listen.* The lines play one after the other as one recording, each in
    its speaker's voice. The recording has a place (`RecordingByLines.tsx`):
    under the button that plays and stops it stands a slider with one step
    for each line, a round button at each end of it that goes one line back
    and one line forward, and the place in words ("Line 4 of 12"). Let go on
    a line, the slider plays the recording from that line on. "Back" says
    the line that plays once more; pressed within the line's first moments
    (`BACK_REPEATS_AFTER`) it goes to the line before, as the back button
    of a music player does. A recording that is stopped stays at its line
    and goes on from the start of that line; played to its end, it starts
    at the first line again. The place is a line and never a moment inside
    one, since the lines are one file each. The row is left to right on
    every page, as the German text is. The text is hidden; "Show the text"
    opens it, every line with its speaker's name, the line at which the
    recording stands marked (`aria-current`), and nothing is counted. The
    practice task of a Hören part and a mock exam play their lines with
    `PlayRecording`, which has no place to go to: in the exam nobody can
    go back.
  - *Answer.* The items, one per screen, as a round shows its questions:
    the answer is checked at once, and the feedback under the item says
    whether it was right, gives the right answer and the explanation, and
    shows the line that decides the item with its play button. An item is
    read in the learner's language in A1 and A2 and in German in B1, as the
    content gives it; the two answers to a statement are then *Richtig* and
    *Falsch*. A missed item comes back, last, until it is answered right.
    Every item answered right makes the conversation done; the result shows
    the first-try score and the "you can now" line of the chapter, under
    "Chapter finished" when the learner has finished the chapter and under
    "Chapter" when not.
  - *Read* (`ConversationRead.tsx`). Every line with its speaker's name and
    its play button. Under a line, "Show the translation" opens the line in
    the learner's language; each line opens and closes on its own, and all
    start closed. The conversation's new words are marked where they stand
    in a line (found as a whole word, whatever its capitals, as the content
    check finds them) and listed under the text with their meanings. A
    learner who reads simple German gets no translation, and each new word
    with its German definition. The "report a problem" link is on every
    line and names the conversation and the line by its number
    (`ReportLine` in `ReportProblem.tsx`).
  - *Speak* (`ConversationSpeak.tsx`). The learner chooses one of the two
    speakers as their role. The app plays what the partner says, then shows
    the learner's line and waits. In the first pass the line stands there in
    German: the learner says it, presses its play button to hear it, and
    goes on. In the second pass only its translation stands there: the
    learner says it in German, opens the German sentence with its play
    button, and marks "I had it", "almost" or "not yet", with the words and
    the look of "say it in German". The end of the second pass counts the
    three marks. Nothing of this step is saved: the marks change no
    progress and are gone when the step is left, and the step is offered,
    never demanded (the conversation is done at the end of its items).
    "Change roles" leads back to the two roles at any time. Simple German
    has no translation and so only the first pass. In both passes the
    learner can record their line and hear their own voice beside the voice
    of the app ("Record yourself" under [Audio](#audio)): in the second
    pass before the German sentence is opened, so that what they compare
    with it is what they really said. A recording belongs to its line and
    is gone at the next one.

  Two switches stand under the steps. "With sound" holds for the visit:
  switched off, the listen step is not offered and the page starts at the
  text and the items, with the text above the first item, and the speak
  step shows the partner's lines as text and plays nothing by itself (it
  does the same with a line whose recording cannot be played). "Slower"
  plays the recording and every play button of this page at three quarters
  of the speed with the pitch kept (`SLOWER_SPEED`); the choice is kept on
  the device under a key of its own (`src/app/conversationSpeed.ts`), not
  in the progress. The page gives the speed to its play buttons through
  `PlaybackSpeed` (`PlayButton.tsx`), so every other page plays as it
  always did. The feedback is a status of the page, so a screen reader
  announces it, and the "report a problem" link is on every item and in
  its feedback, naming the conversation and the item.
- **The items of a conversation are the learning engine's**
  (`src/learning-engine/conversation.ts`). `startConversation(items, random)`
  gives a `ConversationRun`, plain data like a round: its `items` in the
  order they are written, each as it is asked (the options of a choice in a
  drawn order, with `answer` the place of the right one), the `queue` of
  places still to ask, and `answered`. An answer (`ConversationAnswer`) is
  true or false for a statement and the place of the chosen option for a
  choice. `conversationItem(run)` is the item asked now (`again`: it has come
  back), `answerConversation(run, answer)` the run after an answer: a miss
  goes to the end of the queue, as often as it is missed.
  `conversationItemAnswered(run)` is the item of the last answer, for the
  feedback; `conversationEnded` and `conversationResult` (`total` and
  `rightAtFirstTry`) are the rest.
  `applyConversation(progress, nodeId, run, day)` marks the conversation
  done once the run has ended, counts its items for the day, each once, and
  puts its node check into review (below). An item cannot be asked without
  its talk, so a missed item is saved nowhere and is no weak point.
  Un-marking works as for any node.
- **A done conversation comes back in review** as a node check, with the
  steps, gaps and settings of every node check: first due after 7 days, one
  step on when every answer is right, back to the first step at the first
  miss, and "needs another look" after two checks in a row with a miss.
  - *What it asks.* The content pipeline makes the questions from the lines
    (`conversationQuestions(lines)` in the learning engine, called by
    `practice-data.ts`), into the conversation's practice file: one "hear
    and choose" per line, whose four meanings are those of this line and of
    three other lines, never two that read alike; one "hear and type" per
    line of eight words at most; one "say it in German" per line. They are
    the made questions of a grammar node ("Listening questions are made
    questions" above), made from lines; each names its line (`line`, from
    0). Nothing is recorded for them and no review record covers them.
  - *The check* (`questionsOfConversationCheck` in `conversation.ts`, for a
    `SessionSource` with `conversation: true`, which
    `conversationSource(made)` builds) asks three of them from three
    different lines, in this order: a line to hear and choose the meaning
    of, a line to hear and type, a line to say in German. The dice choose the lines anew for each
    check, and the first check asks them like every later one. A
    conversation with no line of eight words at most gets a second "hear and
    choose" in place of the line to type.
  - *The speaker's voice.* A line has one recording, in its speaker's
    voice (`SpokenLine`), so a question plays that file whatever voice the
    learner chose.
  - *What cannot be asked is left out, and nothing takes its place.* With
    listening switched off the check asks the line to say in German only; in
    simple German, which has no translation, the line to type only. That one
    answer then decides the check (`waysOfConversationCheck`). In simple
    German with listening switched off nothing of it can be asked, and
    neither in simple German when the conversation has no line to type.
    `reviewable(nodes, progress, asking)` then leaves the check out: the
    tree does not count it, no session draws it, and it is never taken out
    of review. It is counted and asked again as soon as the language or the
    switch allows a question. When checks wait only for sound, the page
    keeps the listening switch on screen and says that the rest is asked by
    ear (`strings.restNeedsListening`).
  - *A miss* of a line moves the check back and comes back once in the
    session. It is no missed question of the conversation and no weak point:
    a made question is in no pool. A line heard and answered right at the
    first try is a sentence understood by ear.
  - *Loading.* Today's practice loads the practice file of a conversation
    and not its page file. The "report a problem" link of such a question
    names the conversation and the line, counted from 1, as the link of a line does
    (`ReportProblem.tsx`).
  - Answering the items of a done conversation to the end once more leaves
    its check where it stands and clears "needs another look". Un-marking
    takes the check out of review. A conversation done before this existed
    enters as the other older done nodes do ("Done nodes from before
    review" above).
- **A conversation in progress is kept on the device**
  (`src/app/conversationInProgress.ts`), as a round is and beside it, under
  a key of its own: the run after each answer, with whether the sound is
  switched on. The page then opens on the item that was left, with the
  options in the order they stood, until the items end or the learner
  starts again. A run holds its items in every language, so changing the
  language keeps the place. `keptConversation(saved, items)` in the engine
  gives the run back only while its items are the conversation's items as
  they are now.
- **A finished chapter offers its conversation.** Where the "you can now"
  line of a finished chapter stands (in the result of the test that
  finished it, and on the progress page), a quiet link under it leads to the
  chapter's conversation while that is published and not done
  (`conversationToOffer(nodes, progress, chapter)`; `ConversationOffer` in
  `ChapterFinished.tsx`). A chapter whose conversation is coming soon is
  finished all the same, and offers none.
- **Next recommended.** `nextRecommended(nodes, progress)` is the earliest
  node of the index that is published and not done, across kinds and levels.
  It recommends and locks nothing; prerequisites are shown on the node page
  and lock nothing either. `youAreHere` is the same node, or, when every
  published node is done, the first one still to be written.
- **Counts.** `countNodes(nodes, progress)` counts the nodes it is given (a
  level, a kind, a chapter). A "coming soon" node counts as remaining, since
  it is still on the way to the exam; `comingSoon` says how many of the
  remaining ones have to wait. So one done node of 212 reads "1 done · 211
  left, 211 of them coming soon".
- **A test from the tree.** `hasTest` in a node's summary says that the node
  is published and that the app can test it: it has a pool, or it is an exam
  part with a practice task. Only then does a row offer "Test" (for an exam
  part: "Practice task"), which goes to `#/node/<id>/test`. A node that
  becomes done in another way, such as a score typed in, has no such link.
- **What the tree shows is in its address**: `#/?level=A2&kind=vocabulary`.
  With no level in the address the tree opens at the level the learner is
  in. Build such an address with `treeAddress` (`src/app/treeAddress.ts`).
  A link "back to the tree" is `<BackToTree from={node} />` from a topic,
  which leads to the topic's level, `<BackToTree level={level} />` from a
  page of a level (its checkpoint), and `<BackToTree />` from any other
  page, which leads to the tree as the learner last saw it.
- Any other link back at the top of a page is `BackLink`, and the title of a
  page's browser tab is `PageTitle` (both `src/app/PageTitle.tsx`).
- Above the route the tree shows the next topic and at most one note: the
  first-visit steps while the learner has no progress, the backup suggestion
  once they have a milestone. A new note must not make a third panel there.
- The panel of the next topic also holds today's practice while something is
  due: the number of questions (`questionsDue(reviewable(nodes, progress,
  asking), today())`, asked as a new visit asks: with listening on, in the
  learner's language) and the button to `#/practice`. With nothing due the
  panel shows only the next topic. It is one panel, and today's practice
  gets no panel of its own.
- A row of a topic, in the tree or in another list, is `NodeRow`
  (`src/app/NodeRow.tsx`). A done topic that needs another look
  (`needsAnotherLook`) carries those words in its row, inside the link to
  its page; it keeps its "Done", and the words are never in the accent.
- A setting of the device that is not progress (the dismissed first-visit
  steps in `src/app/firstVisit.ts`, the language) has its own storage key
  and stays out of the progress store. The voice is the exception (ticket
  #41): it is `voice` in the progress (saved since version 4), so that an
  export carries it to another device; `hasProgress` does not count it, nor
  `olderNodes`, the count of the older done nodes that entered review.
- The tree has no streaks, points, badges, reminders or daily goals, and a
  browser test keeps it so, also on a day when today's practice has
  something due: it is an offer, and a day that was missed costs nothing.
  ("Weak points", the link to the learner's misses, is the one use of the
  word that test lets through.)

## Review: when a learned thing comes back

This "review" is the learner's, on later days. The blind review of a node's
questions before it is published (`pnpm review:pool`) is another thing.

- The schedule is `src/learning-engine/review.ts`, exported by the learning
  engine's `index.ts` like every rule. Pure functions: the day and the
  randomness are passed in. The saved misses, the words of the done
  vocabulary nodes and the node checks of the done grammar and phrases
  nodes and of the done conversations use it ("Saved misses and the weak points", "Word review", "Node
  checks" and "Today's practice" above): the progress keeps a `Review` for
  each, the weak-points page practises the misses, and today's practice
  asks what is due.
- Three kinds of thing can be in review (`ReviewKind`): a word of a done
  vocabulary node, the node check of a done grammar or phrases node or of
  a done conversation, and a missed question. Each has a `Review`: its step, the day it is due, and how
  and on which day it was last answered (`last`, `lastOn`).
- **The gaps in force: a learned thing comes back after 1, 7, 21 and 60
  days, then every 120 days.** What was missed is due the next day; what was
  not missed (a word that its round got right or did not ask, every node
  check) is first due after 7 days. Spec #233 was written with a gap of 3
  days after the first (1, 3, 7, 21, 60); the owner took it out on
  2026-12-07, because the review load was over its bound with it (the
  numbers are further down, and on issue #233). A change of the gaps is a
  change of what a saved step means: it needs a new saved version with its
  step in `UPGRADES` ("Tests and progress" above, and the top of
  `src/progress-store/index.ts`).
- `REVIEW_SETTINGS` is the one place for the settings: the gaps in days by
  step, the gap after the last step, the step at which something enters that
  was not missed, the questions per node check, the session size, and how
  many older done nodes enter review per day. Every function takes settings
  as its last parameter and uses these when none are given, in `index.ts`
  too (`applyRound`, `applyRoundAnswer`, `applyAnswer`, `enterReview`,
  `startSession`, `applySessionAnswer`, `applyPracticeAnswer`), so that the
  simulation can run the whole engine on other settings. Tests read the
  numbers from there; one test in `tests/learning-engine/review-schedule.test.ts`
  and one in `review-session.test.ts` state them as they are in force.
- `reviewed(review, 'right' | 'miss', day)` gives the next `Review`: right at
  the first try moves one step on, a miss goes back to the first step, and
  the next gap counts from the day of the answer. `nodeCheckEnteringReview`
  gives the first `Review` of a node check and of a word that was not
  missed, and `olderNodeEnteringReview` that of a word or a check of a node
  done before review existed: due on the day it enters. A miss enters with
  `answeredOutOfTurn`, and `daysUntilAMissIsDue()` is the gap that a page
  words as "tomorrow".
  The two numbers of "needs another look" stand beside `RIGHT_DAYS_TO_LEAVE`
  (`CHECKS_MISSED_TO_LOOK_AGAIN`, `LOOK_AGAIN_AT_ONE_WORD_IN`).
- A thing that was missed is a weak point until it has been answered right
  on two different later days (`RIGHT_DAYS_TO_LEAVE`, `isWeakPoint`: a miss
  goes back to the first step and each right day is one step on, so the step
  counts the days). `answeredOutOfTurn(review, result, day)` is the rule for
  an answer that the schedule did not ask for, in a round or in practice of
  the weak points: a miss always counts, a right answer only for a weak
  point and only on a later day than its last answer. The right answer that
  takes a thing out of the weak points this way leaves it like a thing that
  was not missed and enters review that day (due in 7 days, no `last`): no
  review asked for that answer, so it makes nothing "known". A weak point
  that today's practice asks on its day goes on through the steps
  (`reviewed`): right after its 7 days, it is known and due in 21.
- The step of a thing also says in which way it is asked: a word by its
  meaning, by ear and into German in turn, a node check with "hear and
  type" and "say it in German" in turn ("Today's practice" above). At the
  last step the turn does not move on. With the gaps in force that is a
  word asked by its meaning and a check that hears and types, every 120
  days; with the gap of 3 days it was a word by ear and a check that says
  it in German.
- `dueOn(items, day)` is what is due, the most overdue first;
  `questionsDue` counts its questions, a node check as three;
  `drawSession(items, day, random)` is one session of today's practice: 30
  questions at most, a node check never split. An item is any record with a
  `kind` and a `review`.
- A day is a whole number that grows by one per day (`Day`). The caller
  decides which day it is.
- The simulation of the review load is `src/learning-engine/review-load.ts`
  (`simulateReviewLoad`), a tool for choosing the settings that the app does
  not load. It holds no rule of review: the simulated learner takes rounds
  and sessions through the engine's own functions (`startRound`,
  `applyRoundAnswer`, `applyRound`, `drawSession`, `startSession`,
  `applySessionAnswer`) on pools of questions that say nothing, so its
  numbers follow whatever the app does. The head of the file says what it
  leaves out (the made questions of the nodes with a pool, second tries,
  rounds that are left).
  **The conversations are counted.** A conversation is one of the learner's
  nodes of a day (`startConversation`, `answerConversation`,
  `applyConversation`), and its check comes back as three questions made
  from lines that say nothing. `simulatedTree(nodes, chapters)` gives the
  tree as spec #248 plans it: every chapter of grammar, vocabulary or
  phrases ends with a conversation, and one that is not published yet is
  counted as if it were, after the last published node of its chapter
  (`conversationsToCome` says how many). So the load was known before the 70
  were written; all 70 are published now, and none is added. The report says
  how many of the done nodes are conversations
  and how much of the average their checks bring
  (`ReviewLoad.conversations`).
  `pnpm simulate:review-load` runs it on the real content with the
  learner of spec #233 (`SIX_MONTH_LEARNER`: two nodes a day for 180 days,
  15% of all answers missed) and prints the questions due per day, and
  whether the average is under the bound. Try other
  settings before changing them: `--gaps 1,3,7,21,60`, `--after 180`,
  `--first 7`, `--misses 0.2`, `--sessions 1` (the learner does one session a
  day and the rest stays due); the head of `review-load-cli.ts` lists all.
  `--written-only` leaves out the conversations that are still to be
  written: none on the real content now, so it prints the same numbers.
  `--conversations-beside` is a learner who does each conversation
  beside the two nodes of the day (`Learner.conversationsBeside`): the same
  way through the grammar, the words and the phrases as on a tree without
  conversations, with the conversations on top. With a conversation as one
  of the two nodes, the learner reaches fewer of the other nodes in 180
  days (305 in place of 360), so that average is lower than the one
  without conversations; read the two together. The command prints the
  learner with the conversations beside under its report, every time
  (`formatConversationsBeside`).
- **The numbers** (seed 1; the average of the questions due per day over
  the 180 days, bound: under 100):

  | | Gaps in force: 1, 7, 21, 60 | With the gap of 3 days: 1, 3, 7, 21, 60 |
  |---|---|---|
  | Tree with the 70 conversations in, a conversation as one of the two nodes of the day | 81.3 (seeds 2 and 3: 81.8, 83.5) | 134.3 |
  | … of that from the checks of conversations | 5.8 | 10.9 |
  | … highest day, and month 6 | 210, and 130.9 a day | 280, and 213.3 a day |
  | Tree while only the 3 samples of the conversations were published (`--written-only` then; today the tree as published is the first row) | 91.3 (seeds 2 and 3: 91.6, 93.8) | 145.9 |
  | Conversations beside the two nodes (`--conversations-beside`) | **101.9, not under the bound** (seeds 2 and 3: 100.3, 99.4) | 162.6 |

  The average hides the growth: in month 6 the learner of the first row
  has 131 questions a day, more than four sessions of 30. And the learner
  who keeps the old pace and does every conversation on top is at the
  bound, not under it. The bound is held for the learner of spec #233 and
  for no other.
- `tests/real-content/review-load.test.ts` holds the average of the
  settings in force under `REVIEW_LOAD_BOUND`, a hundred questions a day,
  on two trees and with three seeds: the tree with the 70 conversations in,
  and the tree as it is published (one and the same tree since all 70 are
  published). A second test keeps the gaps with the
  gap of 3 days over the bound, to say why that gap went. No test holds
  the learner with the conversations beside.

## The original mock exams

- The list is `#/mock-exams` (`src/app/MockExamsPage.tsx`), reached from the
  exam stop at the end of the tree. A module is taken at
  `#/mock-exams/<exam>/<module>` (`src/app/MockExamPage.tsx`).
- An exam is content: `content/mock-exams/<id>.yaml` ("Mock exams" in
  [content/README.md](content/README.md)), read by
  `src/content-pipeline/mock-exams.ts`. Its Lesen and Hören parts are
  `ItemTask`s, held to `ITEM_TASK_FORMATS`, reviewed blind and compiled like
  the practice tasks of an exam part; `mockExamTasks` names them `lesen-1` to
  `hoeren-4`. Its Schreiben and Sprechen parts are `ExamTask`s, the task of a
  writing or speaking node, held to the same `TASK_FIELDS`; they have no key,
  so they are not on the review sheet. Compiled, an exam is `MockExam` with
  its `modules` (`MockExamModule`: `ItemTaskModule` or
  `AssistantTaskModule`), each with its `minutes` (from `EXAM_MODULE_FACTS`)
  and its parts; a heard part also says how often it is `plays`.
- **The shell.** `MockExamPage.tsx` is a shell around a module: the start
  (with the time limit switched on or off), the clock (`timeLeft` in the
  learning engine; it can be switched off while the module runs, and when
  time is up the run finishes with the answers so far), and the result. What
  the learner does inside the module is `ModuleRun`, picked by the module's
  `scoredBy`: `ItemModuleRun` for Lesen and Hören, `AssistantModuleRun` for
  Schreiben and Sprechen. A run gets `ModuleRunProps` (the exam, the module,
  `timeUp`, `onFinish`) and finishes with `FinishedModule`: each part's
  `{ part, correct, total }` and what to show below the result. The row of
  parts (`PartChoice`) and the buttons below them (`ModuleActions`) are
  shared by both runs.
- **Schreiben and Sprechen.** Each task shows its sheet, the steps and the
  prompt to copy (`TaskSheetView`, `GradingSteps` with `CopyPrompt`, from
  `src/app/AssistantGrading.tsx`, as on a writing or speaking node) and a
  `ScoreEntry` for the score out of 100 that the assistant gives. When the
  time is up the learner stops writing or speaking but still enters the
  scores; the module ends only when the learner finishes it, and a task
  without a score counts as 0. `modulePoints` (`src/assistant-grading/score.ts`)
  makes the scores points of each part's weight: Schreiben 40, 40, 20; Sprechen
  33, 48, 19 (each part's 28, 40 or 16 points with its share of Aussprache's
  16). The points are whole and add up to the module score the exam rule
  gives, so the score, the result and the history work as for Lesen.
- **Scores.** `mockModuleResult` scores a module over all its parts out of
  100 (`scoreModule`, so 27 of 30 is 90); `scoreStanding` says where it
  stands against `PASS_SCORE` (60) and `READINESS_SCORE` (90). A result shows
  the score large, that standing in words, and each part in the
  `module-scores` boxes of the readiness view (`MockResultSummary`).
- **History.** Every finished module is kept in the progress
  (`mockExams`, oldest first, saved since version 3) with
  `recordMockExamResult`; `mockExamHistory` gives them the latest first. A
  result is never replaced. Original mock exams do not count toward
  readiness: only the official ones do.
- In Hören each recording plays as often as the exam plays it
  (`PlayRecording` with `plays`); the transcript is shown only in the
  result.

## Readiness and the official mock exams

- The readiness view is `#/readiness` (`src/app/ReadinessPage.tsx`). The tree
  leads to it from "Exam" at the end of the strip of levels and from the last
  stop of the last level (`src/app/ExamStop.tsx`).
- The exams are content, not code: `content/official-mock-exams.yaml`,
  compiled to `content/official-mock-exams.json`. To add an exam or correct a
  link, edit that file only; the format is in
  [content/README.md](content/README.md), "Official mock exams". The app
  links to the exams and never requests them, hosts them or copies them.
- The rule is `readiness` in `src/learning-engine/index.ts`: 90 or more in
  every module on two of the exams whose entry says
  `countsTowardReadiness: true`. `readScore` says what a typed score is.
- The scores a learner records are part of their progress (`officialExams`,
  by exam id, saved since version 2), so they are exported and imported with
  it: `officialExamScores` reads them, `recordOfficialExamScores` changes
  them. They are trusted, not verified.
- A link to an exam is not on the page until the learner asks for it, and for
  an exam with no score yet the page first asks whether this is the final
  check. Keep it that way: only a few official sets exist, and one that was
  seen early cannot test the learner again.

## Search and the overview page

- Search runs in the browser. `prepareSearch` in `src/search/index.ts` takes
  the node summaries and the search data, and returns the function that
  answers a query. `fold` in the same file is the one place that says which
  typed text equals which content text; a new habit of typing (another
  keyboard, another script) is a line there and a test in `tests/search/`.
- The search data is built in `src/content-pipeline/search-data.ts`. A node is
  a list of passages, whatever its kind, so a new kind of node becomes
  searchable by adding its passages in `passagesOf` there. Nothing in the app
  changes. Questions and the wrong half of a common mistake are left out on
  purpose. A conversation gives its lines, each with its translation, and
  never its items.
- A node that is coming soon has no search data and is found by its title,
  which the index has.
- The overview data is built in `src/content-pipeline/overview-data.ts`. A
  node without a table has no entry, and the page shows no box for it.
- `GrammarTableView` (`src/app/GrammarTableView.tsx`) draws a table on a node
  page and on the overview page. A table reads left to right in every
  language.
- A diagram is read by `readDrawing` in `src/content-model/diagram.ts`: an
  allow-list of shapes, attributes and classes, turned into a small tree.
  `DiagramView` (`src/app/DiagramView.tsx`) draws that tree with React, so no
  markup from content is ever inserted, left to right in every language, with
  its labels in the learner's language. Its look is the "Diagrams" block of
  `styles.css`. Search finds a diagram by its caption. The format for
  maintainers: [content/README.md](content/README.md), "Diagrams".
- A recognise-only node is labelled by `RecogniseOnlyLabel`
  (`src/app/RecogniseOnly.tsx`) in its tree row, on its page and on its
  test. Which question types it may not use is `PRODUCING_QUESTION_TYPES` in
  `src/content-model/index.ts`.

## Languages

- The site opens in Persian on a first visit; a language the learner picks is
  remembered on that device. Browser tests start in English unless they say
  otherwise (`firstLanguage` in `tests/browser/test.ts`).
- A component reads `const { language, strings } = useLanguage()` from
  `src/language/index.tsx`: `strings.rule` for an interface word,
  `node.title[language]` for content, `strings.number(7)` for a number shown
  on its own (Persian digits in Persian).
- To add an interface string, add it to `src/language/strings.ts` (English),
  `strings.fa.ts` (Persian, written to
  [content/persian-style.md](content/persian-style.md)) and `strings.de.ts`
  (simple German, about A2 level). `pnpm check` fails until all three have it. A string with a number
  in it is a function, so Persian can write its own digits.
- Persian pages are right to left. Use logical CSS properties, and put every
  piece of German in `<German>` or `<RichText>` (`src/app/German.tsx`) so it
  still reads left to right. Inside a Persian string, Latin text (German, a name, a
  command) goes in `german()` in `strings.fa.ts`; `pnpm test:unit` rejects
  Latin letters or digits outside it.

## Writing tests

- Content pipeline: start from `tests/fixtures/content`. To test broken
  content, use `fixtureContentWith` in `tests/content-pipeline/fixture.ts` to
  get a temporary copy with files changed or added; `changeNode` changes a
  node as data. One test file per rule. How to add a rule and its test:
  `content/README.md`, "Adding a check".
  A fixture node is reviewed like a real one. A test that changes the
  questions of the published node uses `changeReviewedNode`, or it also gets
  "needs a new review". After changing the questions in a fixture file,
  record its review again with the two review commands and
  `--content tests/fixtures/content`; the fixtures are invented, so you may
  fill in that sheet yourself as "Fixture reviewer".
- Browser: import `test` and `expect` from `tests/browser/test.ts`, not from
  Playwright. That adds the rule that the site talks to no other server (no
  font service, no analytics). Each run builds the site from the fixture
  content and serves it under `/deutsch-tree/` on a free port, so runs in
  several worktrees do not collide; a test that starts a server of its own
  takes one with `freePort` (`tests/browser/free-port.ts`). Tests run at phone and at computer size.
  A journey that takes a test uses `tests/browser/taking-a-test.ts`: it
  answers right or wrong from the fixture node's own answer key, whatever
  questions the round drew. `takeTest(page, how)` plays a round to its
  result: `how` says how each question is answered the first time, by its
  place; a question that comes back is answered right, unless `again` says
  otherwise. One answer at a time is `giveAnswer`, `checkAnswer` (presses
  "Check" and waits for the feedback), `goOn` (to the next question or the
  result) or all three as `answerAndGoOn`; `feedback(page)` is what the page
  says about the answer just checked. `takeCheckpoint` does the same for a
  checkpoint, whose questions come from several nodes and never come back.
  The fixture node `grammar-010` holds only typed questions and draws 15 of
  its 16, so a journey there meets nearly every question; `takeTypedTest`
  takes another round until the questions the journey needs came up.
  A new question type gets a case in `giveAnswer`, `expectAnswerGiven` and
  `rightAnswerText` there. A journey about one type of `grammar-001` calls
  `findQuestion`, which brings a question of that type on screen.
  The helper knows the listening questions too, as the pipeline makes them
  from the fixture content (`isHeard(question)`), so `takeTest` answers
  them like any question: every round of the vocabulary fixture asks three
  words by ear, and a round of `grammar-103` has twelve questions.
  `tests/browser/listening-questions.spec.ts` holds the journeys about them.
  It knows the two made questions of a node check as well: `giveAnswer`
  types the heard sentence, or opens the German sentence and marks "I had
  it" (wrong: "Not yet"), and since a question that the learner marks has
  no "Check" button, a helper that waits for a question waits for
  `waitsForAnswer(page)`. `tests/browser/made-in-checks.spec.ts` holds
  their journeys.
- The fixture content has three levels of grammar: A1 with two published
  topics (`grammar-001`, and `grammar-010` with typed questions, whose rule
  and mistake mark terms of the fixture glossary,
  `tests/fixtures/content/glossary.yaml`, and whose points mention two of
  them a second time) and one
  "coming soon", A2 with three published topics (`grammar-101` to
  `grammar-103`; `grammar-103` has four examples, so it is the one fixture
  topic with sentences to hear, while the others have two examples and the
  phrases topic three, too few for a listening question; `grammar-101` has a diagram, `grammar-102` writes its rule
  as a main point plus points, four in English, three in Persian and none in
  simple German, the last of each with lines under it (two with a label, and
  one that marks the term `plural`), and one sentence pattern; `grammar-103` has two, which
  share roles with it) and B1 with
  no published grammar. B1 also holds the
  published writing and speaking parts `exam-schreiben-1` and
  `exam-sprechen-1`. A fourth level, B2, holds the published phrases node
  `phrases-greeting` and the "coming soon" exam part `exam-schreiben-3`; its
  phrases serve that part and `exam-sprechen-1`. `phrases-greeting` is the
  one topic of its chapter, so one round finishes that chapter and its
  result shows the chapter's "you can now" line
  (`tests/browser/progress-page.spec.ts`); every fixture chapter has such a
  line. B2 also holds the published
  listening part `exam-hoeren-3`: two short conversations of Lena (Mia)
  and Jonas (Thorsten). B2 is the last level, so its
  line ends with the exam. A new fixture node of another kind goes there too,
  so that the counts of the levels above stay as their tests know them.
  The fixture has two conversation nodes
  (`tests/fixtures/content/nodes/conversation/`): the published
  `conversation-fixture-basics` ends the A1 chapter "Fixture basics" (Anna
  in Mia's voice and Tom in Klaus's, seven lines, four items in three
  languages, two new words), and `conversation-fixture-set-phrases`, coming
  soon, ends the B2 phrases chapter, so the round that finishes that chapter
  finishes it with its conversation still to come. A pipeline test that
  needs a conversation of another level or size makes one with
  `conversationNode` in `tests/content-pipeline/fixture.ts`.
- The fixture's mock exams are `tests/fixtures/content/mock-exams/`:
  `mock-exam-1` is published, with every part of Lesen and Hören in its
  format (short invented texts; Hören Teil 4 in all three voices), and
  `mock-exam-2` is coming soon. `tests/browser/mock-exam.spec.ts` answers its
  items from that file.
- A journey that takes a practice task uses `tests/browser/taking-a-task.ts`
  with the part (`READING` or `LISTENING`); one that hears German records
  what plays with `listen` in `tests/browser/listening.ts`.
- A journey that takes a conversation uses
  `tests/browser/taking-a-conversation.ts`: it reads the lines and the answer
  key from the fixture file (`fixtureConversation`) and tells which item is
  on screen by its "report a problem" link (`itemOnScreen`). `answerItem`
  answers the item on screen right or wrong and waits for the feedback
  (`feedback(page)`: the page of a topic has a second status in its head, so
  a conversation has its own), `goOnFromItem` goes on, and `answerItems`
  plays the items to the result, answering each as told the first time and
  right when it comes back. `recordingOf` is what the whole recording
  plays, `openStep` opens a step, `linesShown` is the text where the page
  shows it, and `startWithKeptConversation` opens the page on items that an
  earlier visit left. `IN_PERSIAN` are the words of the page in Persian.
  `tests/browser/conversation.spec.ts` holds the journeys, and
  `conversation-in-review.spec.ts` those of a done conversation in today's
  practice: they tell the line of a question by its German
  (`questionOnScreen` knows the made questions of the fixture conversation)
  and hold the file that plays against `recordingOf`.
- A journey that begins with progress from earlier visits (done topics,
  questions that are due) uses `tests/browser/saved-progress.ts`:
  `progressWithMisses(day, { 'grammar-001': 3 })` builds it with the
  learning engine (each topic done on that day, with its misses and, as a
  round leaves it, its node check), and `startWithProgress(page, progress)`
  opens the tree on it. `progressWithChecks(dueOn, { 'grammar-001': 1 })`
  is a done topic whose next check is due, with that many checks passed
  before it: after one a check asks a sentence to hear and type, after two
  a sentence to say in German. `savedBeforeReview(done)` is text as version 4 of
  the app saved it, for `startWithSaved(page, text)`: done topics that are
  not in review yet. Mind that such topics enter review on the tree, five a
  day, due at once: a journey with done topics and no review sees "Today's
  practice" in the panel. The day moves with `page.clock.setFixedTime`; a
  journey about review sets it before its first step, to `morningOf(day)`
  of the same file, which also has the panel of the next topic
  (`nextTopic`, `startPractice`) and the result of a session
  (`sessionResult`, `backToTree`).
  `startWithKeptRound(page, nodeId, (pool) => [...])` opens a topic's test
  on a round that an earlier visit left: it asks the questions the journey
  picks from the compiled pool, in that order, the first of them answered.
  A journey about particular questions (three given words of the
  vocabulary topic) reaches them so, and not by taking round after round
  until the dice bring them.
- One question type: `tests/content-pipeline/extra-question.ts` adds one
  question to the fixture pool and gives back what the pipeline makes of it;
  `review-sheet.ts` holds a reviewer's answers to the fixture pool.
- A journey that needs another tree than the fixture's (several kinds, other
  chapters, hundreds of topics) uses `serveCurriculum` in
  `tests/browser/curriculum.ts`: it gives the page an invented tree written
  in a few lines, and leaves the fixture files alone.

## Audio

- German is heard in a stored voice, never the browser's own speech, so it
  sounds the same on every device. Since ticket #246 the voices are Azure's
  MAI-Voice-2.1 voices, chosen by ear from samples of twelve sentences in
  eight Azure voices and today's Piper ones: **Mia** (female), **Klaus**
  (male) and **Harper**, a second woman for the third speaker of Hören
  Teil 4, whose questions ask who said what. They replaced Piper's Kerstin,
  Thorsten and Eva K (tickets #5, #27, #41, spec #39). Azure's free tier
  says about 500,000 characters a month and each choosable voice is about
  306,000, so Mia and Harper were made in December 2026 and Klaus follows
  in the next month; until then the male voice is still Piper's
  **Thorsten**. They are `VOICES` in `src/content-model/audio.ts`, each with
  its engine. The format is MP3, 48 kbit/s, mono.
- **The voice a learner chooses** (ticket #41): the female voice (Mia, the
  main voice and the one heard first) or the male voice (Thorsten, then
  Klaus), for everything one person says. `CHOOSABLE_VOICES` in
  `src/content-model/audio.ts`; the choice is `voice` in the progress, set
  by `chooseVoice` from the switch at the foot of every page
  (`src/app/VoiceSwitch.tsx`). Progress saved with a voice that was
  replaced reads as the voice of the same kind that replaced it
  (`FORMER_VOICES`: "kerstin" is Mia). A line of a dialogue keeps its
  speaker's voice whatever the learner chose.
- The pipeline attaches `audio` (a `Spoken`: `key`, `voice`, `text`) to every
  piece of German that has a play button: each example of a grammar node and
  of a phrase, the right sentence of each common mistake (never the wrong
  one), each phrase itself, and each vocabulary word (with its article) and
  its example. These are said by one person, so `spoken(text)` also gives
  them `byVoice`, the key of the text in each voice a learner may choose;
  `key` and `voice` are the main voice's. A play button plays
  `keyFor(audio, voice)`: the chosen voice's file, or for a dialogue line
  (no `byVoice`) its speaker's.
  `text` is what is said, the same for every voice: `speakable` in
  `src/audio/speakable.ts` writes abbreviations in full ("z. B.") and
  numbers, times, dates, years and amounts as words, because Piper
  misreads digits ("14:35 Uhr"). Each voice is then given that text with
  the respellings of its engine (`respeltFor`; the tables in
  `src/audio/pronunciations.ts`): Piper's long table of words it misreads
  ("dschoggen", "Kurrs"), and Azure's short one, since Azure reads German,
  loanwords included, as German speakers do (checked on ticket #246 with
  Azure's own speech recogniser).
- **The key** is the first 16 hex digits of the SHA-256 of
  `<voice>\n<the words the voice is given>`: `printf 'mia\nIch wohne in Berlin.' | shasum -a 256`.
  It is made from the text and never from the audio, so it is known without
  a voice engine, the same words in the same voice are one file wherever
  they stand, and a changed text gets a new file. The file is `content/audio/<key>.mp3`,
  in the site `content/audio/<key>.mp3`.
- The content check fails for a published node whose spoken item has no file
  in one of its voices (both chosen voices for what one person says, the
  speaker's voice for a dialogue line), and for spoken text that still holds a digit (`src/content-pipeline/audio.ts`).
  Neither needs a voice engine, and nor does `pnpm check` or CI. A "coming soon" node
  needs no audio. The build copies only the files that published nodes play.
- **Generating.** Azure's voices are said by the project's Speech resource
  on Azure's free tier (F0, in Sweden Central): 500,000 characters a
  month, about 20 requests a minute, and it refuses rather than charges at
  the limit. Its key and region are read from two environment variables,
  which are set in your shell profile (for example `~/.zshrc`), never in
  the repository, which is public:

  ```sh
  export AZURE_SPEECH_KEY="<key 1 of the Speech resource, from the Azure portal>"
  export AZURE_SPEECH_REGION="swedencentral"
  ```

  (A `.env` file in the project would need adding to `.gitignore` first.)
  Then:

  ```sh
  pnpm audio:generate                      # every voice that has something to say
  pnpm audio:generate --voices mia,harper  # only these voices
  ```

  It says what has no file yet, removes the files no content needs any more
  (also those of a node set back to "coming soon"; they are made again when
  it is published), and prints each file it makes and the characters given
  to Azure. When Azure asks to slow down, it waits and asks again; when
  Azure refuses (the month's characters are used up, or it kept asking to
  slow down), the run stops with every file made kept and nothing removed,
  and the next run goes on with what is still missing. A Piper voice
  (Thorsten, until Klaus replaces him) needs Piper (`piper-tts`) and its
  voice files (`de_DE-thorsten-medium.onnx` with its `.onnx.json`, from
  rhasspy/piper-voices on Hugging Face) outside the repository:
  `--piper-voices <folder of the .onnx files> --piper <path to piper>`; a
  run with nothing to say in Thorsten's voice needs neither.
  `--redo <key>,<key>` says items again when the voice slipped on them;
  `--force` says everything again, after a voice changed. Commit the MP3
  files with the content change. Never commit a WAV (`.gitignore` ignores
  them), and keep full regenerations rare: each adds the whole audio to the
  history again.
- **Klaus, the next month** (after Mia was made in December 2026): put
  `klaus` in Thorsten's place in `CHOOSABLE_VOICES` and the dialogues'
  `voice: thorsten`, add `thorsten: 'klaus'` to `FORMER_VOICES`, and run
  `pnpm audio:generate --voices klaus`; the run removes Thorsten's files
  once Klaus's are all made.
- **Size** (measured on ticket #41, on the 8 published sample nodes): what
  one person says is 88 files, 0.86 MB in Thorsten and 0.98 MB in Kerstin
  (about 10 and 11 KB a file); the 19 dialogue lines are 1.28 MB. Azure's
  files are the same format (24 kHz instead of Piper's 22 kHz). Ticket #5 projected about 200 MB for one voice;
  with the second voice the whole tree stays under about 430 MB (43%),
  under half of GitHub Pages' 1 GB.
- **Fixture content** gets a silent file per item, without a voice engine:
  `pnpm audio:generate --content tests/fixtures/content --silent`. A test
  that changes spoken German of a fixture node compiles with
  `compileContent(dir, { requireAudio: false })`, unless audio is what it tests.
- A play button is `PlayButton` (`src/app/PlayButton.tsx`) given the `audio`
  of the German; an example with its button and translation is
  `SpokenExample`. It loads the file only when pressed, and one piece plays
  at a time. It plays at the speed of the recording, unless the page gives
  another one (`PlaybackSpeed`): only the page of a conversation does, for
  its slower switch. A page that starts a sound itself (the partner's line
  in the speak step of a conversation) holds the sound with `useSound`,
  starts it from the handler of the learner's own press, and shows it with
  `SoundButton`. A sound of several pieces says where it stands
  (`Sound.place`: the piece that plays, or the one it was stopped in) and
  plays from any piece on (`play(pieces, from)`); the recording of a
  conversation is built on that.
- **Record yourself** (`OwnVoice` in `src/app/OwnVoice.tsx`, on
  `useOwnVoice` in `src/app/ownVoice.ts`). Where the learner says German
  aloud (their line in the speak step of a conversation, the sentence of
  "say it in German") one quiet button records what they say, with the
  browser's own recorder (`MediaRecorder`). The recording then has its play
  button, "Hear yourself", beside "Record again". It is for the learner's
  ear only: the app does not listen to it, it changes no answer and no
  progress, and it is offered, never demanded.
  - **It never leaves the page.** The recording is held in the page's
    memory, played from there (`OwnRecording`, a piece that a `Sound` plays
    by its address), and gone when the component is: at the next line, the
    next question, or when the page is left. Nothing is uploaded and
    nothing is written to storage, so it is in no backup file and the
    service worker never sees it.
  - **The microphone** is asked for at the learner's press, not before,
    and let go as soon as a recording ends, so the browser's sign that the
    page listens goes out between two recordings. A recording stops by
    itself after `LONGEST_RECORDING` (half a minute). Starting one stops
    whatever plays on the page (`stopPlaying`), and the learner's
    recording plays like every other piece, one sound at a time, but
    always at the speed it was said at, whatever the slower switch says.
  - **Where it is not offered.** A browser without a recorder, and a page
    that is not served safely (a preview opened from a phone at a plain
    `http` address of the local network; the published site is `https`),
    show no button and no word about it (`canRecord`). A learner who says no to the
    microphone reads that the browser did not allow it; the button stays,
    and everything else goes on as before.
  - **In a journey**, the browser gets Chromium's stand-in for a
    microphone (`tests/browser/own-voice.spec.ts`, the two launch options
    at its top). `Heard.played` of `listen` holds the learner's recording
    as an entry that is no file under `audio/`.
- A listening question plays the recording of its example or word, in the
  voice the learner chose: the made question carries the same `audio`. While
  it is answered the German is not on the page, so its button says "Listen"
  in words (`ListenButton`); the feedback shows the German beside a
  `PlayButton`. No file is made for a listening question, and the practice
  files are not looked through for audio: what they play is what the node's
  page plays.
- **A second voice: the lines of a conversation.** A text to hear in a
  listening part names its speakers, each with a voice (`voiceSchema` from
  `src/content-model/audio.ts`: `voice: mia`), and `compileTaskText`
  gives each line `audio: spokenBy(line.text, <its speaker's voice>)`, with no `byVoice`. Anything
  in a compiled node that carries `audio` is found by `spokenItems`, so the
  command generates it, the check asks for its file and the build ships it
  with no other change; a mock exam's lines are found the same way
  (`spokenInBundle`). Two speakers of a text may not share a voice, so Hören
  Teil 4 uses all three. The lines of a conversation node are made the same
  way (`compileConversationContent`): one file per line, in its speaker's
  voice, Mia for the woman and Klaus for the man.
- The voices are named at the foot of every page (`voiceCredit` in the
  strings): a credit, and a note that the German is said by a machine.
  Kerstin's and Eva K's licences asked for a credit of their datasets;
  with their files gone, it went too.

## Running the app at home

The learner uses the published site, installed as an app, and adds the exam books they own in it.
Nothing runs on the laptop but the browser, and nothing about a book is uploaded.

1. **Install the app.** On the laptop, open the site in Chrome and press **Install** (in the bar
   at the top, or in the address bar). It opens in its own window, works offline, and Chrome keeps
   its data, the books included. On an iPhone or iPad: Safari, Share, Add to Home Screen; on
   Android: Chrome's Install. See [The installable app](#the-installable-app). Books are for the
   laptop only.
2. **Make the book's zip** (the maintainer, once per book): `pnpm pack:build` with the book's
   exam PDF, answer key and recordings writes `private/<id>.zip`; `pnpm pack:build --folder
   private/<id>` turns a book already built as a pack folder into the same zip. The learner keeps
   the zip, for example on a flash disk. See [docs/private-packs.md](docs/private-packs.md),
   "Building a pack".
3. **Add the book.** On "Your exam books" (the link at the foot of every page) press **Add a
   book** and choose the zip. The page shows the progress. The app checks the zip and copies the
   book into the browser's own storage on this laptop; the zip stays where it is. A file that is
   not a book, or a damaged or incomplete zip, is refused with a message, and nothing is stored.
   More than one book can be added. On another laptop, add the same zip there.
4. **Practise.** Each exam lists its modules. A module shows the part's pages of the book beside
   its answer sheet, with the recordings of a listening part, and is scored from the book's key.
   It works offline: the book is read from the browser's storage, never from the network.
5. **Remove a book.** Each book has a **Remove** button; the page asks first, then deletes its
   files from the browser.

Things to know:

- A book is kept by the browser for the site's address, like the progress: Chrome on this laptop,
  at the published site. Another browser, another laptop or another address has no books until the
  zip is added there.
- Clearing the site's data in the browser deletes the books too; "Your exam books" then says how to
  add one, and the zip is added again. The app asks the browser to keep its storage when a book is
  added, so the browser does not clear it to save space.
- Progress is apart from the books; the backup page moves it between devices.
- How a zip is checked and stored: [docs/private-packs.md](docs/private-packs.md), "Adding a book
  in the app".

**Manual check (once, on the learner's laptop).** In Chrome, install the app from the published
site. Add the book's zip from the flash disk and wait until it is listed. Close the app, turn the
Wi-Fi off, open it again: a Lesen part shows its pages, a Hören part plays its recordings, and
checking a part gives its score. Record what happened on issue #33.

## The installable app

The site installs as **Deutsch Tree**: Share, then Add to Home Screen in Safari on an iPhone or
iPad; Install in Chrome on Android and on a laptop. It opens full screen on the tree.

- `public/manifest.webmanifest` is the web app manifest, copied into the site as it is. Its start
  and scope are `./`, so the same file works under `/deutsch-tree/` on GitHub Pages and from any
  folder. Its colours are the page background token `--bg` of `src/app/styles.css`; a test fails
  when they differ.
- `index.html` links it and has the tags iOS reads (capable, title, status bar) and the Apple
  touch icon. Addresses of files in `public/` are written from the root (`/icons/...`); Vite makes
  them relative because the site's base is `./`.
- The icon is one SVG, `public/icons/icon.svg`, also the page's favicon: a tree whose crown is three
  bands of muted black, red and gold on the page background. The whole tree stays inside the
  central circle of 80% that a maskable icon keeps. `pnpm icons` draws the PNGs from it: 192 and
  512 with rounded corners, a maskable 512 and the Apple touch icon at 180, both filling their
  square. The PNGs are committed; the build does not draw them.
- `tests/built-site/installable-app.test.ts` checks the built site: the manifest's fields, that
  every icon it names exists at its size, and the page's tags.
- In a browser tab, a slim bar at the top recommends installing, with the steps for that browser
  (`src/app/install.ts`, `InstallBar.tsx`): an Install button when Chrome or Edge offers its own
  install (`beforeinstallprompt`), else Share, Add to Home Screen in Safari on an iPhone or iPad,
  else File, Add to Dock in Safari on a Mac. Other browsers get no bar, and neither does the
  installed app (`display-mode: standalone`, or `navigator.standalone` on iOS). "Not now" hides it
  for 7 days: its date is the device setting `deutsch-tree.install-not-now`, never progress.
  `tests/browser/install-bar.spec.ts` plays each device by its user agent.

**Manual check.** On the published site: in laptop Chrome, the install icon shows in the address
bar and DevTools, Application, Manifest lists no errors; installing opens a window with the icon
and the name. On an iPhone, Safari, Share, Add to Home Screen shows "Deutsch Tree" with the tree,
and the app opens full screen. On Android, Chrome's Install does the same.

## Offline and updates

After its first open, the app works with no connection: every page, exercise, recording, search and
mock exam.

- `src/service-worker/sw.ts` is the service worker. The build (`vite-plugin-pwa`, `injectManifest`,
  in `vite.config.ts`) writes it as `sw.js` at the top of the site, with the list of every file of
  the site and its revision. Installing it downloads them all, eight at a time. A file already kept
  at its revision is not downloaded again, so an update fetches only what changed, and a first
  download that was cut short goes on where it stopped the next time the app opens. It takes control
  only once it has everything, and from then on answers every file of the site from what it keeps.
- A request for part of a file is answered with that part (`createPartialResponse` of
  `workbox-range-requests`): Safari on iOS asks for a recording in parts. The worker uses only what
  iOS Safari has: the Cache API, `fetch`, `skipWaiting`, `clients.claim` and `postMessage`.
- A new version waits. `src/app/newVersion.ts` sees it, and the line at the bottom of every page says
  "A new version is ready · Reload" (`UpdateLine.tsx`). Only Reload lets it take over, then reloads
  the page; nothing switches on its own, and nothing touches the progress in local storage. The
  browser looks for a new version when the app opens, and the page asks again whenever it comes back
  into view, for an installed app that stays open for days.
- While the worker downloads the site, the first time or as a new version, the same line at the bottom of
  every page says how far it is, after the app's mark (`public/icons/icon.svg`, small): "Saving for offline
  use: 42%". The app is usable meanwhile; nothing waits for the download. The percentage is the share of the
  files of the worker's list that are kept, counted by files, as a whole number rounded down
  (`percentKept` in `src/service-worker/messages.ts`). A file kept before counts, so an update, or a download
  that goes on after a break, starts where it stands. `src/service-worker/download.ts` is the download, and
  reports once for each whole percent; the worker sends that to every open page, and a page opened in the
  middle of a download asks how far it is (`HOW_FAR`). `src/app/offlineLine.ts` decides what the line says,
  with no browser API in it; `newVersion.ts` hands it the worker's messages.
  - When the first download on a device ends, the line says "Ready for offline use", once, until the learner
    opens another page. That it was said is the device setting `deutsch-tree.offline-ready-said`, never
    progress, so no later version says it again.
  - When the download of a new version ends, "A new version is ready · Reload" takes the line's place. The
    two are never shown together: a version that waits has the line to itself.
  - When the download stops (no connection, or the browser drops the worker), the line goes away, since it
    could only claim progress. It comes back when the download goes on: at the next open of the app, and for
    a new version also when the app comes back into view.
  - A screen reader announces the words when the line appears and when it changes to "Ready for offline use";
    the percentage stands beside them, outside what is announced. The line has no button and no accent, and
    nothing in it moves.
  - Without a service worker (an old browser, `pnpm dev`) there is no line.
- `pnpm dev` registers no worker. The browser journeys block it (`serviceWorkers: 'block'` in
  `playwright.config.ts`), because it would answer the requests that journeys route or count. The
  journeys about it (`offline.spec.ts`, `updates.spec.ts`, `offline-progress.spec.ts`) allow it, with the
  helpers in `tests/browser/service-worker.ts`. `tests/built-site/offline.test.ts` checks that its list is every
  file of the site, and nothing private. The fixture site downloads in a moment, so a journey that looks at
  a download in the middle serves its own copy (`serveOwnSite`) and holds files back: `site.hold('content/audio/')`
  makes every request for such a file wait, `site.release()` answers them, and `site.cut()` ends them with no
  answer, as a lost connection does. `tests/service-worker/` holds the unit tests of both sides: what the
  download reports, on a stand-in for the cache and the server, and what the line says, on a stand-in for the
  device's storage.
- An added exam book is not a file of the site: it is in the browser's own storage, and its pages and
  recordings are `blob:` addresses of the stored files, which never reach the worker. So it works
  offline without the worker keeping it, and the worker never holds a book
  (`offline.spec.ts` opens a module of an added book with no connection).
- The real site is about 20,000 files and 300 MB, nearly all recordings, so the first open is a big
  download.

**Manual check.** On the published site, open the app once and wait until it has everything (laptop
Chrome: DevTools, Application, Service workers shows it activated). Then, in flight mode, in the
installed app on an iPhone and on Android: open another topic, play an example, search, and open a
mock exam. On a device that never opened the app (or after clearing the site's data), the line at the bottom
counts up to 100% while the app stays usable, then says "Ready for offline use"; opened again in the middle,
it goes on from where it stood. After a new version is published, open the app: the line appears at the bottom; Reload
shows the new version, and progress is as it was.

## Deploying

`.github/workflows/pages.yml` runs `pnpm check` on every pull request and
publishes `dist/` to GitHub Pages on every push to `main`. It needs Pages set
to "GitHub Actions" once in the repository settings.

## Not in version control

`research/`, `private/` and `share/` are ignored on purpose and must never be committed.
`private/` holds the learner's books, as zips and as pack folders; `pnpm build` fails rather than
put anything from it into the site. `share/` may still hold older copies of them. See
[docs/private-packs.md](docs/private-packs.md).
