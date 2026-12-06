# Design direction

Status: chosen by the learner on 2026-11-26. Every interface ticket follows this document.

The learner picked a "warm and calm" reference (cream surfaces, soft raised panels, one orange accent, big clear numbers) and then chose layouts from a throwaway mock-up of the tree, a grammar node page and a test. The mock-up is kept on the branch `prototype/design-direction` and is not product code. The reference set the style only; the app copies no existing site or app.

## Principles

1. **Words before symbols.** A state or a kind is always written out ("Done", "Continue", "Start", "Coming soon"; "Grammar", "Vocabulary", "Phrases", "Exam parts", "Conversations"). Colour and shape support the word and never replace it. The exceptions are controls whose symbol everyone reads, each with a name in words for screen readers: the play button, and the × that closes a term explanation.
2. **One obvious next step.** Every tree view shows a "Your next topic" card and a "You are here" marker.
3. **One accent.** Orange marks only the next recommended topic and the main action on a screen.
4. **Calm.** No streaks, points, badges, confetti or decorative images. Big light numbers show progress and scores.
5. **Phone first.** Every screen is designed at phone width and widens for a computer.

## Chosen layouts

- **Tree: route.** A horizontal strip shows Start, A1, A2, B1 and the exam, with counts and the "You are here" marker. Below it, the chosen level is one vertical line with a stop for each chapter. A stop shows the chapter name, its kind and "6 of 16 done", and opens to list its topics. The current chapter is open by default. A level ends with its checkpoint and a link to the next level; B1 ends with the exam and the readiness rule.
- **Node page: stacked cards.** One column of panels in the fixed order (rule, sentence pattern, table or diagram, examples, common mistakes), with the "Take the test" button fixed at the bottom of the screen.
  - **The rule: a lead, then points.** The rule panel opens with the main point as a lead, slightly larger than body text, so the eye finds it first. The details follow as a list of short points, one idea each, with clear space between them and a small, quiet marker in the track colour (never the accent). In Persian the list reads right to left, with its markers on the right. A rule with no points is the lead alone. A point may have lines under it, one level deep, drawn as a small tree: a thin vertical line along the start edge of the lines (the right in Persian) with a short tick into each line, in the same track colour; the vertical line stops at the tick of the last line, so the last line reads as └, not ├, drawn by the page, never by characters of the font. A line's label is set a little bolder, followed by an arrow in the reading direction (→, ← in Persian) that is hidden from screen readers; the content never writes it. German in a line reads as in a point. German in the main point, in a point and in a line is set at the same weight, 500, so that a short German word stands out from the text around it. A term first named in a line opens its explanation after the whole point.
  - **A term, explained where it stands.** In the rule (its lead and its points), the first mention of each grammar term is a button that reads as the word itself: the text's own colour, with a quiet dotted line under it, solid while open. Where the glossary gives the term an equivalent in the reader's language (the language's own grammar word for it), the button shows it after the name in parentheses, «*Perfekt* (گذشتهٔ نقلی)»; the parentheses take the page's direction, so in Persian the German name stands on the right and the equivalent to its left. Tapping it opens the term's explanation from the glossary in the page, right after the paragraph or point that holds the term, and tapping again closes it. Each term opens and closes on its own, and every one starts closed. The explanation is a small card with the inner-card radius on a background of its own, a warm parchment that is neither the panel's colour nor orange, so it never reads as part of the rule's text. It is a little smaller than body text. Its first line has the term's name, with the equivalent as on the button. In the card's top end corner (top right, top left in Persian) is a close button: a quiet × in secondary text, in a full 44 by 44 touch target, darker on hover, named by the term whose explanation it closes ("Close the explanation of umlaut"). This is a deliberate exception to "words before symbols": the learner asked for a close control that looks like one, and the × on a card is read at once in every language; its accessible name still says it in words. Closing it hands the focus back to the term. There is no popup or tooltip, and no orange. A later mention of the same term, and a term in the reason of a mistake or the explanation of a question or practice item, is its name in plain text. The button works from the keyboard and says whether it is open; its accessible name is "What *term* means" in the reader's language, with the term's glossary name. Where the text shows the term in another form, the name starts with that form ("plurals: what plural means"), so it always holds what the button shows.
  - **Sentence pattern.** An optional panel right after the rule shows the shape of the sentence the rule describes as a row of slots, such as `[subject] [haben/sein] … [Partizip II]`. One short line in secondary text above the slots says that the colour and the word under each part show its job in the sentence. Each slot is a small card with the inner-card radius, its German on top and, under it, the label of its role in the reader's language: subject, conjugated verb, verb at the end, object, rest of the sentence («فاعل»، «فعل صرف‌شده»، «فعل آخر جمله»، «مفعول»، «بقیهٔ جمله»). The label comes from the app, not from the node, so a role reads the same on every page, as it looks the same. A slot is tinted by its role, the same on every node; the two parts of a verb share a green, the part at the end a little deeper, so the sentence bracket shows. The tint supports the label and never replaces it, and orange is never used. The row follows the German sentence, so it reads left to right on a Persian page too. A node shows a pattern only where its rule has a clear sentence shape (where the verb goes, a bracket, the order in a subordinate clause); a rule about forms has a table instead.
- **Test: one question per screen.** A segmented progress bar at the top, the question in one panel, and one main button at the bottom. The result is a single panel with the score as a big number, the wrong answers with their one-line reasons, and two buttons.
  - **Feedback under the question (spec #233).** The main button first reads "Check". Once pressed, the question stays as it was answered and a second panel opens under it: a small pill that says in words whether the answer was right (green) or wrong (red), the learner's answer crossed out where it was wrong, the right answer, the reason in body text, and the quiet "report a problem" link. The button then reads "Next", or "See the result" after the last answer. Nothing moves or celebrates, and orange stays on the button. A question that a round asks again keeps its number and its segment, with a small grey label "Once more" beside the number. The result of a round shows the first-try score as its big number and lists the questions missed at the first try.
  - **The kind of word and the second try (spec #233).** A meaning whose word is asked for has the kind of word beside it (noun, verb, "what you say") in the small grey label of "Once more". After a near miss of a typed word the question stays open with what was typed, and the panel under it holds a hint in place of the feedback: a grey pill "Almost" (neither green nor red, since nothing is decided yet), one sentence in body text that names the fault ("Check the article."; for a sibling word, the word that was typed, as German, its kind and the kind asked for), and "Type it once more." in secondary text. It never shows the right answer. The button still reads "Check" and is off until the answer has been changed. A second try that was right has the green pill "Right at the second try", and the result of a round lists those words under that heading, apart from the misses. A round that goes on from an earlier visit has one line of secondary text above it, with "New round" as a quiet text button.
  - **Listening questions (spec #233).** A question that is heard has no German on it: under the instruction ("Listen. What does the sentence mean?") stands one quiet button with the play symbol and the word "Listen", in the place of the sentence, and under it the meanings to choose from as in any choice. Nothing plays by itself. The feedback shows what was heard for the first time: the round play button and the German beside it, above the learner's answer and the right one. Above a round or a session that can ask by ear stands one line in secondary text, a switch named "Listening questions"; switched off, the round goes on with what is written only. It is never orange. After a written question about a word, read or asked for, the feedback has the same round play button with the word as it is learned beside it, so the right answer is heard as well as read.
  - **Hear and type, and say it in German (spec #233).** The two questions that a check of a done topic asks from an example. *Hear and type* looks like a typed answer whose sentence is heard: the instruction, the quiet "Listen" button in the place of the sentence, the field and the four letter buttons. Its feedback shows the sentence beside the round play button; a word that the learner typed differently is underlined in the colour of a wrong answer and set in weight 600, so that the mark is a look and not only a colour, and what was typed stands under it. There is no "right answer" row: the sentence above is the answer. *Say it in German* shows the sentence in the learner's language where a sentence to read stands, a field to type in, which nothing checks, and one quiet button, "Show the German sentence". Opened, the German sentence stands there beside its round play button, as large as a sentence to read, and under it one line, "How close were you?", with three quiet buttons: "I had it", "Almost", "Not yet", side by side where there is room. A mark is the answer, so this question has no "Check" button. The pill of its feedback is the mark itself: green for "I had it", grey for "Almost" (as the hint of a second try), red for "Not yet". Nothing here is orange but the button that goes on.
- **Today's practice (spec #233).** It has no panel of its own on the tree. While something is due, the "Your next topic" card holds it under a thin line: the small grey label "Today's practice", the number of questions in body text ("12 questions to repeat"), and one dark button, "Start today's practice". Orange stays on the next topic's "Start". With nothing due the card shows only the next topic: no zero, no "all done" and no praise. A session looks like a round: one question per screen with the feedback under it. Its result is the round's result panel, and between the lists and the buttons it says how much is still due, where more is due than one session holds, and names the next topic under the same small label as on the tree. Its buttons are "Another session" (orange, only when more is due), "Start" for the next topic (orange when nothing more is due) and "All topics". There is no streak, no count of days, no points and no reminder anywhere.
- **The weak-points page (spec #233).** One column. Under the title one line of secondary text says what the list is and when a thing leaves it. Each topic with a weak point is a panel: its heading is the topic's name, a link to the topic's page with the room of a touch target, and under it each missed question or word is an inner card on the raised tint: the German of the question, or the word as it is learned with its meaning in secondary text, and, once it was answered right on a later day, the small grey label "Right on 1 day so far". One orange button under the panels, "Practise your weak points", is the only accent. With nothing to list the page is one panel with one sentence. Practice looks like a round, and its result is the round's result panel with "Back to your weak points" and "All topics". The page is reached by a link beside search on every page; the tree has no panel for it, and no number of weak points stands anywhere.
- **"Needs another look" (spec #233).** A done topic that the learner keeps missing in review carries these words in its row of the tree, after "Done", as a pill with a thin outline, the one that says "Start" on a topic that is not the next one. It stands inside the row's link to the topic's page, where the explanation is. The topic keeps its "Done" and its dark tick; the pill is never orange and never red, and nothing counts or lists such topics.
- **A finished chapter (spec #233).** When a test makes the last topic of a chapter done, its result says so between its lists and its buttons, under a thin line: the small grey label "Chapter finished", the chapter's name in secondary text, and the chapter's "you can now" line in body text. Nothing else marks it: no colour, no symbol, nothing moves, and orange stays on the button. Every other result is as it was.
- **The progress page (spec #233).** One column of panels. The first holds two big light numbers, each under a small grey label and over one line of secondary text that says what is counted: the words known, with "of 3271 words" beside the number, and the sentences understood by ear. They stand side by side where there is room and one under the other on a phone. The second panel lists the last days, the newest first, a row for each day with work: its date at the start and, in secondary text at the end, the questions answered and the topics done. A day without work has no row, and nothing counts days in a row. Fourteen days are listed; a quiet text button brings the earlier ones. The third panel lists the finished chapters in the order of the tree, each by its name in secondary text with its "you can now" line under it. A panel with nothing to show says so in one sentence of secondary text. The page has no accent colour, no chart, no goal and no praise. It is reached by a link beside the weak points on every page; the tree has no panel for it.
- **Progress that could not be saved.** When the browser cannot keep the progress, every page shows one notice above its content, a panel with a sentence and a dark button to the backup page, like the notice of a newer version. It stays until a change is saved.
- **First visit.** The tree opens with one sentence saying what the page is and three numbered steps saying how it works. The steps can be dismissed.

## Chapters

The route depends on a grouping the spec does not have yet: a **chapter**, a named group of topics of one kind inside one level (for example "Verbs and tenses" or "Home and food"). The tree is level, then chapter, then topic. The curriculum order runs chapter by chapter, so progress fills one chapter before the next begins. Chapter names exist in all three languages. The chapter names in the mock-up were samples; the real ones are drawn up for the learner's approval together with the node lists. The grammar chapters are listed for approval in `docs/approvals/grammar-chapters.md`, the vocabulary chapters in `docs/approvals/vocabulary-themes.md`, the phrase and exam-part chapters in `docs/approvals/phrase-and-exam-part-nodes.md`; how a chapter is written is in `content/README.md`.

## Colours

| Role | Value |
|---|---|
| Page background | `#ece6dd` |
| Panel | `#f6f2ec` |
| Raised highlight (inner cards, inputs) | `#fdfbf8` |
| Text | `#201d1a` |
| Secondary text | `#857b70` (see "Known gaps") |
| Hairline | `#dcd2c5` |
| Accent | `#f08a2b` |
| Accent, soft background | `#fbe2c8` |
| Accent, text on soft background | `#a4520b` |
| Correct | `#4f7a52` |
| Wrong | `#b4492f` |
| Kind tint: grammar | `#dccbb0` |
| Kind tint: vocabulary | `#bccab1` |
| Kind tint: phrases | `#b6c4d4` |
| Kind tint: exam parts | `#dfb7ac` |
| Kind tint: conversations | `#d2c0d8` |
| Pattern slot: subject | `#d3dfea` |
| Pattern slot: verb | `#d3e3c8` |
| Pattern slot: verb at the end | `#c4d8b4` |
| Pattern slot: object | `#e4d6e8` |
| Pattern slot: other | `#e6ded2` |
| Term explanation in the rule | `#efe4d2` |
| German sentence in a Persian explanation | the surface under it, darkened by the warm brown `rgb(96 72 40)` at 8% |

Kind tints are used only as the background of a small label that also carries the kind's name. Pattern slot tints are used only as the background of a slot that also carries its label; its label text (`#5e554b`) keeps at least 4.5 to 1 on each of them. The term explanation's background keeps text at 13.3 to 1 and secondary text (its close button's ×) at 4.75 to 1. A German sentence set off in a Persian explanation ("Right to left") is drawn in the body colour, which keeps more than 10 to 1 on its tint on every surface.

## Typefaces

- Latin text, including all German: **Outfit**, weights 300, 400, 500 and 600.
- Persian: **Vazirmatn**, same weights.
- Both are shipped with the site. The app makes no request to a font service.
- Big numbers and page titles use weight 300. Body text is 16px with a line height of 1.5; the rule on a node page (its lead, the main point) is 18px with a line height of 1.55, and its points are body text, 16px apart (token `--point-gap`). The lines under a point sit clearly closer, to each other and to their point, so that a point and its lines read as one group: 4px apart in English, and in Persian only the room of their own line height; German sentences in a test are 22px.
- Letter spacing is never applied to Persian text, because it breaks the joins between letters.
- Panel headings on a node page, of every kind, are in normal case and the body colour, at 16px and weight 500 (tokens `--panel-heading-size`, `--panel-heading-weight`). They read as headings, not as grey labels: capitals mean nothing in Persian. Small grey capitals stay for the labels of other screens, and on a node page only for two small labels that are not panel headings: "Builds on" under the title, and "Your scores so far" inside the score panel.
- A term's explanation in the rule is 15px (token `--term-explanation-size`), 8px from the text around it, with 8px of padding above and below and 12px at the sides.
- Persian explanation text (the rule and its points, a term's explanation in the rule, the reason of a common mistake, an exam part's task, scoring and steps, and the explanation after a test answer or a practice item) has a line height of 1.9 (token `--line-height-explanation-fa`), because lines that mix Persian with German need more room. English and German explanation text keeps its line height.

## Shapes and depth

- Panels: 22px corner radius, a 1px near-white border and one soft, wide, low shadow. Inner cards: 16px radius, no shadow.
- Buttons, labels and filters are fully rounded pills. State marks are circles.
- A state mark is an empty ring (not started), a half-filled ring (in progress), a dark filled circle with a tick (done) or a dashed ring (coming soon).
- Diagrams are SVG, drawn with the same colours and radii as the interface.

## Spacing

- 16px page padding; 14px between panels; 16px inside a panel.
- Reading width is at most 720px. Wide views are at most 1120px.
- Touch targets are at least 44px high.

## Right to left

- Persian pages are laid out right to left using logical properties (start and end, never left and right).
- Every piece of German inside a Persian page is isolated and reads left to right. A German word never breaks inside itself, in any language: *-en* never ends a line with «-» and starts the next with «en». Diagrams, sentence patterns, word-order exercises and the umlaut buttons always read left to right.
- In Persian explanation text (the rule and its points, a term's explanation, the reason of a common mistake, the explanation after a test answer or a practice item, an exam part's task, scoring and steps, a diagram's caption, and a phrase's purpose and meaning), a German sentence or half sentence is set off so that its edges show: a quiet tint behind it (token `--german-sentence-bg`, never orange), 5px of room at its sides, 6px corners, and the body colour. It stays in one piece: it stands on the rest of the line if it fits there, or else moves whole to the next line, and a sentence longer than a whole line wraps inside its own tinted box, reading left to right and top to bottom. The mark after it («.»، «،») stays on its line. A single word or a short term (*es gab*, *Partizip II*, *sie wohnt*) is not tinted and is set apart by its letters alone, but it is never split between two lines either: it stays whole on one line. The one rule for which is which is `isGermanSentence` in `src/language/german-sentence.ts`: three words or more, or two words or more that end with `.`, `!`, `?` or `…` or hold a comma. Titles, table headings and other labels are not explanation text and never set German off. English and simple-German pages keep their German as it was: the learner asked for this where the German breaks into right-to-left text.
- Arrows and chevrons that mean "forward" or "back" are mirrored in Persian.
- Numbers in Persian text use Persian digits.

## Motion

The mock-up had no motion, so this is a default the learner has not reviewed. Opening a chapter and changing a question may fade or slide for at most 150ms. Nothing moves for decoration, and all motion is switched off when the device asks for reduced motion.

## Known gaps to fix when building

The mock-up was not checked for contrast. Two pairs fall below the usual minimum of 4.5 to 1 for text:

- White text on the orange accent is about 2.5 to 1. Dark text (`#201d1a`) on the same orange is about 6.7 to 1. The main button needs dark text or a darker orange, and the learner should see the result.
- Secondary text `#857b70` on the page background is about 3.3 to 1. It needs to be darkened.

The Persian wording in the mock-up was a draft and needs a native reader.
