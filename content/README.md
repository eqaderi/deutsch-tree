# Writing content

One node is one YAML file: `content/nodes/<kind>/<id>.yaml`. The file name
must be the node's id. Subfolders are only for tidiness. There are five kinds:
grammar, vocabulary, phrases, exam part and conversation. The chapters that
group the nodes are one list: `content/chapters.yaml`.

Check your work with `pnpm content:check`. It names the node, the question,
the file and the place of every problem, and the site is not built while one
remains. `pnpm dev` shows the result in a browser and reloads on save.

The exact rules are the schema in `src/content-model/index.ts`. Each kind's
section below names a complete example of it; for grammar it is
`content/nodes/grammar/grammar-128.yaml`.

## Two conventions

1. **A plain string is German.** It is shown unchanged in every language.
   Text for the learner's language is always a map with all three languages:

   ```yaml
   title:
     en: Verbs in the present
     fa: فعل در *Präsens* (زمان حال)
     de: Verben im Präsens
   ```

2. **German inside learner-language text goes in asterisks**: `With *ich* the
   ending is *-e*.` The app shows it as German, left to right, also on a
   Persian page. This holds for titles and chapter names too. A value that
   starts with an asterisk needs quotes, or YAML misreads it:
   `en: "*weil*"`.

   In Persian text this is checked: every Latin letter must stand inside
   asterisks, also a level such as `*B1*`. Without them a Persian page shows
   the German in the wrong order (`-st` as `st-`).

A third mark, for grammar terms, is in "Terms and the glossary" below:
`[[dativ]]`.

Every Persian text follows the Persian style guide,
[persian-style.md](persian-style.md): plain written Persian in short, direct
sentences, natural sentences rather than translated ones, each grammar term
called by its name in the glossary, and its spelling. Read it before you write or change any Persian.

## Every node

```yaml
id: grammar-001          # stable; a grammar id is "grammar-" + the list number, three digits
kind: grammar            # grammar | vocabulary | phrases | exam-part | conversation
level: A1                # A1, A2, B1; a new level such as B2 needs no code change
chapter: a1-cases        # id of its chapter in chapters.yaml; same level and kind
order: 1                 # position inside its chapter; lower comes first (a conversation has none)
status: coming-soon      # coming-soon | published
recogniseOnly: false     # optional, default false
prerequisites: []        # optional; ids of nodes this builds on (advisory)
title: { en: …, fa: …, de: … }
```

A `coming-soon` node needs nothing more. It appears in the tree, marked
"Coming soon". It may already hold the sections below as a draft: they are
checked, but not shown.

A conversation is the one node that is not of its chapter's kind: it ends a
chapter of grammar, vocabulary or phrases. See "A published conversation
node".

## A vocabulary node

A vocabulary node is one theme of about 25 words. While it is `coming-soon`
its entries hold only `word`:

```yaml
id: vocabulary-family    # "vocabulary-" plus an English name of the theme; never the level
kind: vocabulary
level: A1
chapter: a1-words-people
order: 3
status: coming-soon
title: { en: Family, fa: خانواده, de: Familie }
words:                   # in the order to learn them
  - word: Mutter         # the headword, exactly as the scope list spells it
  - word: Vater
```

The scope list has the word's class, level, article and plural marker.

### A published vocabulary node

Each entry then holds the whole word. The example is
`content/nodes/vocabulary/vocabulary-family.yaml`.

```yaml
status: published
attemptSize: 15          # optional, as for every node
words:
  - word: Großmutter     # the headword, without article
    class: noun          # a word class of the scope list
    article: die         # nouns only: der, die, das, or none for a noun that takes no article
    plural: Großmütter   # nouns only: the plural written out, without article
    # number: plural-only  # in place of `plural` for a noun with one number (plural-only, singular-only)
    # reflexive: sich     # verbs only: what a reflexive verb is learned with (sich, sich etwas)
    level: A1
    meaning:             # plain text, no asterisks; Persian without Latin letters
      en: grandmother
      fa: مادربزرگ
    definition: die Mutter von der Mutter oder vom Vater   # simple German, never the word itself
    example:             # one original sentence that uses the word
      de: Meine Großmutter ist 85 Jahre alt.
      en: My grandmother is 85 years old.
      fa: مادربزرگم ۸۵ سال دارد.
    alsoAccepted: [die Oma]  # optional: other German that is right when this word is asked for
    tooCloseTo: [Oma]        # optional: sibling words: never offered as a wrong meaning of this one, a near miss when typed for it
```

- `class`, `level`, `article` and `plural` must agree with the scope list (a
  check says where they do not). The plural is written out because the lists
  give only a marker: `¨-e` on *Stuhl* is *Stühle*. A noun the list gives
  two articles (`der/die` for *Verwandte*) takes one, and lists the other form
  under `alsoAccepted`.
- **A noun that takes no article** is written `article: none`: most names of
  countries, continents and cities (*Deutschland*, *Europa*, *Berlin*). It is
  shown, heard, put on its Anki card and asked bare, so *Deutschland* is the
  answer and *das Deutschland* is wrong. The scope list says `none` for it
  too, by a correction in `scope-corrections.yaml` (`article: none`), and the
  check holds the node to it. A name that takes an article keeps it:
  *die Schweiz*, *die Türkei*, *der Iran*.
- **A reflexive verb** is written `reflexive: sich` (or `sich etwas`). It is
  shown, heard, put on its Anki card, found and asked with it: *sich freuen*
  is the answer and *freuen* is wrong. A verb the scope list marks `sich` is
  always reflexive, and a published node must write it so; one it marks
  `(sich)` is written with it or without, by the sense the node teaches
  (*sich waschen* or *waschen*). Never put "with sich" into a meaning.
- A node writes no `questions`: the test is made from the words. Every word
  is asked twice. **From German**: the learner sees the word as it is learned
  (*die Großmutter*) and chooses its meaning among four meanings of words of
  the node, of the same word class where the node has enough. **Into
  German**: the learner sees the meaning and types the word, a noun with its
  article (if it takes one); *Großmutter* or *der Großmutter* is not right, and only the slips of
  any typed answer (umlauts, capitals) are accepted. The kind of word (noun, verb, "what you
  say" for an interjection) stands beside the meaning. A near miss gets one second try with a
  hint: the noun with another article or none, one wrong letter in a word of five letters or
  more that is not another word of the node, or a **sibling word**: a word that this word names
  in `tooCloseTo`, or that names it (*danke* typed for *der Dank*), or one of that word's
  `alsoAccepted`. A reflexive verb is typed
  with its *sich* in the same way. A learner who reads in
  simple German sees the `definition` in place of a meaning, in both
  directions. One round of the test asks about a word once, half of the words in each
  direction. The reason shown for a wrong answer is the word, its meaning
  and its example.
- So every meaning must be clear enough to name one word. Two words of a node
  with the same meaning in one language, or the same definition, are
  rejected, unless each lists the other in `alsoAccepted` and one names the
  other in `tooCloseTo` (*Oma* and *Großmutter*). List under `alsoAccepted`
  every other German a learner may rightly type: *die Frau* for *Ehefrau*.
- The page lists every word with its article or its *sich*, plural, word class, level,
  meaning, definition and example. Search finds a word by itself with its
  article and its meaning (in simple German: its definition), not by its
  example.
- The review covers the questions made from the words, in each of the three
  languages (see "Review before publishing"). A change to a word, its
  article, its `reflexive`, a meaning, the definition, `alsoAccepted` or `tooCloseTo` calls
  for a new review; the example sentence, the plural and the level may change
  freely, because no question shows them.

A node holds words of its own level only (a test of the real content says so).
After changing a vocabulary node or a vocabulary chapter, run
`pnpm vocabulary:approval`: it rewrites the lists in
`docs/approvals/vocabulary-themes.md`, and `pnpm check` fails while they are out
of date.

## The vocabulary scope list

`content/vocabulary/` holds three files:

| File | What it is | Written by |
|---|---|---|
| `scope-list.tsv` | Every word in scope, one per line: `word`, `class`, `level`, `article`, `plural`, `reflexive`, `feminine`, `regional`. The vocabulary nodes must hold each word exactly once. | `pnpm vocabulary:scope` |
| `left-out.tsv` | Every headword of the word lists that is not in scope, with the reason and the word it is noted on. | `pnpm vocabulary:scope` |
| `scope-corrections.yaml` | What the extracted lists got wrong or do not print: word classes, missing articles (`none` for a noun that takes no article), two spellings of one word. | by hand |

The words come from the Goethe A1, A2 and B1 word lists. **Only headwords may
be here**: a word, its article, plural marker, word class and level. Never a
sentence, a definition or a translation from a word list, and never the lists
themselves; they stay outside the repository.

What counts as "in scope" is one setting, `SCOPE_RULE` in
`src/vocabulary-scope/index.ts`. To change the scope:

1. Change `SCOPE_RULE`, or add a correction to `scope-corrections.yaml`.
2. Run `pnpm vocabulary:scope --lists <folder>`, where the folder holds the
   extracted `union-headwords.tsv` and `b1-headwords.tsv`.
3. Run `pnpm content:check`. It names every word that is now in no node, and
   every word of a node that is no longer in scope. Move those words in the
   node files.
4. Run `pnpm vocabulary:approval`, and update the numbers in
   `tests/real-content/vocabulary-themes.test.ts`.

## A phrases node and an exam-part node

These two kinds have a few lines more, also while they are `coming-soon`.
The lists of both, with the reasons, are in
`docs/approvals/phrase-and-exam-part-nodes.md`.

```yaml
id: phrases-agreeing     # "phrases-" + the purpose in a word or two
kind: phrases
purpose:                 # one line, in three languages: what the phrases are for
  en: Say that you think the same as another person, fully or in part.
  fa: …
  de: …
examTasks: [exam-schreiben-2, exam-sprechen-1]   # ids of the exam-part nodes it serves; at least one
```

```yaml
id: exam-lesen-2         # "exam-" + module + "-" + part
kind: exam-part
module: lesen            # lesen | hoeren | schreiben | sprechen
part: 2                  # the number of the part inside its module
```

The exam has 15 parts, so there are 15 exam-part nodes: Lesen 1 to 5, Hören 1
to 4, Schreiben 1 to 3 and Sprechen 1 to 3. An exam task is always named by
the id of its exam-part node, so the name cannot point at nothing.

## A published phrases node

A phrases node is published with two sections more: `phrases` and
`questions`. The page shows what the phrases are for (the `purpose`), then
each phrase as a card, then the test. A complete example is
`content/nodes/phrases/phrases-suggesting.yaml`.

```yaml
status: published

phrases:                 # in the order the page shows them
  - de: Wie wäre es mit …?          # the phrase; "…" where the speaker's own words go
    meaning:
      en: How about …? Suggests a thing, a day or a place. After *mit* comes the dative.
      fa: …                         # the meaning in Persian, and when it is used
      de: Damit schlägt man eine Sache vor. Nach *mit* kommt der Dativ.
    examTasks: [exam-sprechen-1]    # one or more of the node's own examTasks
    example:                        # the phrase in use, in one whole sentence
      de: Wie wäre es mit einem Picknick im Park?
      en: How about a picnic in the park?
      fa: یک پیک‌نیک در پارک چطور است؟

questions: …             # as for a grammar node
```

- `meaning.en` and `meaning.fa` say what the phrase means and when it is
  used, in a sentence or two. `meaning.de` is for a learner who reads in
  German: it says in simple German (about A2) when the phrase is used, since
  a translation would tell that reader nothing.
- Each phrase names the exam tasks it is useful for, out of the node's
  `examTasks`. Every exam task of the node is served by at least one phrase.
  A phrase that is mostly spoken does not name a writing task.
- **The test proves recall, not only recognition.** A round of the test
  ends only when every question it drew has been answered right, so a
  learner who knows a phrase when they see it but cannot write it does not
  finish a round that asks them to write. So every round must ask for
  writing: at most 8 questions of the pool are answered without typing, with
  the usual round of 10, which leaves at least two to write. Write the rest as
  `typed-gap-fill` or `typed-answer` questions that make the learner write a
  part of a phrase.
- Pin a typed answer down (see "Typed questions: the accepted answers"):
  the phrase with one gap, so the words around the gap fix what goes in it,
  and the word to use in brackets where the gap could take several. Then list
  every answer that is correct German for the prompt as written, also the
  ones that are not the phrase being taught (`Hättest` beside `Hast` in
  `___ (haben) du Lust, …?`). The blind review shows which ones you missed.

## Chapters and the curriculum order

A chapter is a named group of nodes of one kind inside one level, for example
the A1 grammar chapter "Nouns and articles". The tree shows a level as a line
of chapters; a chapter opens to list its nodes. A chapter of grammar,
vocabulary or phrases may end with one conversation ("A published
conversation node"); there is no chapter of conversations.

`content/chapters.yaml` is the list of all chapters:

```yaml
- id: a1-cases           # stable; nodes name it in `chapter`
  level: A1
  kind: grammar          # grammar | vocabulary | phrases | exam-part
  title:                 # the chapter's name, in three languages
    en: "The cases: *Nominativ*, *Akkusativ*, *Dativ*"
    fa: …
    de: …
  youCanNow:             # what the learner can do after the chapter, in three languages
    en: "You can now use the article in the *Nominativ*, the *Akkusativ* and the *Dativ*: *der Bus*, *den Bus*, *mit dem Bus*."
    fa: …
    de: …
```

The "you can now" line is one short sentence. The app shows it when the
learner finishes the chapter's last topic, and on the progress page. Write it
from what the chapter's nodes teach:

- It says what the learner can do, not what the chapter is called: "say when,
  where, where to and where from", not "use prepositions". A piece of German
  in asterisks often says it best.
- Everything in it is true of the chapter: read the node titles, and the
  nodes where a title is not enough. It need not list everything. What a
  recognise-only node teaches is "understood", never "used" or "said".
- The three languages say the same thing, with the same German. English
  begins "You can now …", Persian «حالا می‌توانید …» (with «شما», the verb
  last), simple German "Du kannst jetzt …".
- The Persian follows [persian-style.md](persian-style.md). A grammar term
  that the line is about goes by its German name with its Persian grammar
  name in brackets, as in a title: «*Relativsatz* (جملهٔ موصولی)».
- When a chapter gets a node, or loses one, read its line again.

The order of this list is the curriculum order: the curriculum runs through
the chapters from top to bottom, and inside a chapter by each node's `order`,
with the chapter's conversation last, whatever the order numbers are.
So "next" for a learner is always the next node of the same chapter, and then
the first node of the next chapter.

- To move a chapter, move its entry in the list. No node file changes.
- To add a chapter (of any kind) between two others, add an entry there and
  name it in its nodes.
- A new level such as B2 is new chapters with `level: B2` after the B1
  chapters, and node files that name them. No code changes.

## Terms and the glossary

A grammar term (*Dativ*, *Partizip II*) is named and explained once, in
`content/glossary.yaml`, beside the chapter list. A text that uses the term
marks it with the term's id, and the page shows the glossary's name for it:

```yaml
- id: plural             # stable; texts mark the term with [[plural]]
  name:                  # what the page shows for [[plural]]
    en: plural
    fa: جمع
  explanation:           # one plain explanation; German in asterisks
    en: The form of a noun for more than one thing.
    fa: …

- id: perfekt
  name:
    en: "*Perfekt*"
    fa: "*Perfekt*"
  equivalent:            # optional, and each language optional: the learner language's own grammar word
    en: present perfect
    fa: گذشتهٔ نقلی
  explanation:
    en: …
    fa: …
```

The name is the German name the learner meets in books and in the exam
(*Dativ*, *Partizip II*); Persian keeps its own name only for a few terms
everyone knows, such as فعل and جمع, and English keeps the usual English
name where English has one (verb, modal verb, main clause). The explanation
is plain words for a reader with no grammar background, at most three short
sentences with one German example, and compares with Persian (in `fa`) or
English (in `en`) where the comparison holds. `content/persian-style.md`,
§3, has the rules for naming and explaining a term.

Where the learner's language has its own grammar word for a term with a
German name, give it as the term's `equivalent` in that language: Persian
grammar names *Perfekt* «گذشتهٔ نقلی» and *Infinitiv* «مصدر»; English names
*Perfekt* "present perfect". It is plain text in the learner's language and
may hold German in asterisks. Each language is optional, and so is the whole
field: a term whose name is already the everyday word (فعل, جمع, verb) has
none, English gets one only where an everyday English term exists, and a
term only German has (*Satzklammer*) has none: a translation of the German
name is not an equivalent (`content/persian-style.md`, §3). On
the page, the first mention of the term in the rule, the one that opens its
explanation, shows the name with the equivalent after it in parentheses,
«*Perfekt* (گذشتهٔ نقلی)», and the explanation starts with both; every
other mention shows the name only. The Persian equivalent is held to the
same checks as the name (German in asterisks, spelling), and like the name
it marks no term.

Every entry has its name and its explanation in English and in Persian.
There are no German entries yet, so simple German marks no term and has no
equivalent. A name
in German goes in asterisks, as German everywhere: `fa: "*Dativ*"`. An
entry does not mark another term; it names it in words. Content without a
glossary file marks no term.

In a text, `[[plural]]` shows the term's name in the language of the page.
When the sentence needs another form, such as a plural, give it after a bar:
`Many [[plural|plurals]] take an umlaut.` What stands after the bar is shown
instead of the name, and may mark German in asterisks:
`the [[partizip-2|*Partizip II* forms]]`. A value that starts with a mark needs
quotes, or YAML misreads the brackets: `fa: "[[plural|جمعِ]] *der Apfel* …"`.

A mark is allowed in the English and Persian texts that explain: the rule of
a grammar node and its points (their lines and labels too), the reason of a mistake, the explanation of a
question or of a practice item, and the task, scoring and approach of an
exam-part node. It is not allowed in
simple German or anywhere else, such as a title or the translation of an
example. The page shows the term as plain text in the sentence. The bundle
keeps the mark as a reference, with `glossary/<language>.json` beside it
holding the terms that published nodes mark (each with its name, its
equivalent in that language if it has one, and its explanation), so a term
reads the same on every page.

## Official mock exams

`content/official-mock-exams.yaml` lists the official mock exams of the
Goethe-Zertifikat B1, in the order the readiness view shows them. The app
links to them. It never hosts or copies them, so this file holds addresses
and a few words about them, and nothing of an exam itself.

```yaml
- id: goethe-b1-modellsatz-erwachsene   # stable for ever: a learner's recorded scores are kept under it
  title: Zertifikat B1 Modellsatz Erwachsene   # the set's own German name
  publisher: Goethe-Institut
  audience: adults                      # adults | youth; youth sets are listed as "Spare sets"
  countsTowardReadiness: true           # false: scores can be recorded but do not count
  links:                                # at least one
    - kind: papers                      # papers (a PDF) | audio (the recordings) | online
      url: https://…                    # a full https address
      candidatePages: { first: 7, last: 28 }   # optional: the PDF pages before the answers
      checked: 2026-11-26               # optional: the day someone last saw the link work
      note: { en: …, fa: …, de: … }     # optional: one or two sentences, e.g. where on the page
```

- To correct a link, change its `url` and set `checked` to today. A link
  without `checked` has not been confirmed by anyone; the file marks those
  with a comment.
- To add an exam, add an entry. Never change the `id` of an exam that is
  already published: learners would lose the scores they recorded for it.
- `candidatePages` makes the page tell the learner to stay inside those pages
  of the PDF, because the pages after them hold the answers.
- `countsTowardReadiness` is a product decision, not a technical one: it says
  whether 90 or more in every module on this set is one of the two that the
  readiness rule asks for. At least two entries must count.
- A `note` follows the two conventions above: three languages, and German
  (also a name in Latin letters inside the Persian) in asterisks.

## Mock exams

The original mock exams are one file each: `content/mock-exams/<id>.yaml`,
with ids `mock-exam-1` to `mock-exam-5`. A mock exam is a whole exam in the
Goethe B1 format, written for this project: never copied or reworked from an
official set or a book. While it is `coming-soon` it may be its title alone;
the list of mock exams shows it as "Coming soon". A complete example is
`tests/fixtures/content/mock-exams/mock-exam-1.yaml`.

```yaml
id: mock-exam-1          # stable for ever: the learner's results are kept under it
order: 1                 # its place in the list
status: published        # coming-soon | published
title: { en: Mock exam 1, fa: امتحان آزمایشی ۱, de: Übungsprüfung 1 }

lesen:                   # Lesen, Teil 1 to Teil 5, in order
  - texts: …             # a part is a task without an id: its texts and its items
    items: …
  - …
hoeren:                  # Hören, Teil 1 to Teil 4, in order
  - texts: …
    items: …
schreiben:               # Schreiben, Aufgabe 1 to Aufgabe 3, in order
  - situation: …         # a task, written as the `task` of a writing node
    points: […]
  - situation: …
    opinion: { author: …, text: … }
  - situation: …
sprechen:                # Sprechen, Teil 1 to Teil 3, in order
  - situation: …         # a task, written as the `task` of a speaking node
    points: […]
  - topic: …
  - topic: …
```

- Each part has the format of its exam part, as a practice task does (the
  table in "Practice tasks (Lesen)"). A part's id is its place: `lesen-3` is
  Lesen Teil 3, and a report or a review sheet names its items `lesen-3/i2`.
- A published mock exam has all five parts of Lesen, all four of Hören and
  all three of Schreiben and of Sprechen. The time of each module comes from
  the exam (Lesen 65 minutes, Hören 40, Schreiben 60, Sprechen 15),
  and so does how often each recording of Hören is played (Teil 1 and Teil 4
  twice, Teil 2 and Teil 3 once). None of this is written in the file.
- It is reviewed blind, texts included, exactly as an exam part is (see
  "Review before publishing"): `pnpm review:pool mock-exam-1`, then
  `pnpm review:record mock-exam-1`. Then publish it and run
  `pnpm audio:generate` for the lines of Hören.
- A task of Schreiben or Sprechen has the fields of its part (the table in
  "A published writing or speaking node"), and only what is special to it:
  the app adds the fixed wording, the criteria and the prompt. It has no key,
  so it is not on the review sheet and changing it needs no new review; have
  its German read by someone who knows German.

## A published grammar node

Add the sections below. The page shows them in this fixed order: rule,
sentence patterns, table, diagrams, examples, common mistakes, test, on a
phone as on a computer, so the shape of the sentence and the forms come
right after the rule. Sentence patterns are optional; see "Sentence
patterns" below. A node needs a table, a
diagram or both: a table for forms (endings, articles), a diagram for a
structure that is hard to picture from text (positions, word order, cases).
The diagram is written as described in "Diagrams" below. A complete example
with both is `content/nodes/grammar/grammar-128.yaml`, the grammar sample.

A topic that changes articles or endings (cases, prepositions, adjective
endings, pronouns) has a table that shows the change from the Nominativ
form: one row each for masculine, feminine, neuter and plural (der, die,
das, die), with the changed form beside it (dem, der, dem, den for the
Dativ), the form with *ein* where it applies (*–* in a row without one), and
a short example. The first column is headed Nominativ, the next one names
the form it changes to. A heading marks German in asterisks, as a title does,
and calls a term by its name in the glossary (`content/persian-style.md`,
§3): «*Dativ*», «با *ein*». The table of `grammar-128` is this
table for the Dativ:

```yaml
table:
  columns:
    - { en: "*Nominativ*", fa: "حالت *Nominativ*", de: Nominativ }
    - { en: "*Dativ*", fa: "حالت *Dativ*", de: Dativ }
    - { en: "With *ein*", fa: "با *ein*", de: "Mit *ein*" }
    - { en: Example, fa: مثال, de: Beispiel }
  rows:
    - [der Schrank, dem Schrank, einem Schrank, neben dem Schrank]
    - [die Tür, der Tür, einer Tür, hinter der Tür]
    - [das Regal, dem Regal, einem Regal, auf dem Regal]
    - [die Bücher (Plural), den Büchern, –, zwischen den Büchern]
```

A gap whose answer is a case form gives its hint as the preposition and the
noun in its dictionary form, apart: `Ich bin heute ___ (bei / der Arzt).`
The noun then stands only in the hint, so a learner may fill the gap with
the whole phrase or with what changes: accept both (`answers: [beim Arzt,
bei dem Arzt, beim, bei dem]`). Never `(bei + der) Arzt`: reviewers read the
article joined to the preposition as the article in the case already, here
a Dativ *der*.

The rule is written as a **main point plus points**. `rule` is the main
point: a short paragraph that gives the idea before the details, which the
page shows as a lead, slightly larger than the text under it. `points` is an
optional list of short points, in order, one idea each; the page shows them
as a list under the lead. The English and the Persian are written apart, so
they may have different numbers of points. The simple German may keep its
`rule` alone, with no points. A rule written the old way, as one paragraph
with no points, still passes. Points belong to the rule of a grammar node: an
exam-part node writes none, and a list of points is never empty.

A point may have **lines**: short sub-lines under it, one level deep, which
the page draws as a small tree under the point (on the right in Persian).
Each line is a text, or a short `label` and a `text`; the page sets the
label a little bolder and adds an arrow after it, so the content never
writes one. Lines and labels may mark German and terms as a point does.

```yaml
points:
  - A plain point, as before.
  - text: "*Wechselpräpositionen* take two cases:"
    lines:
      - { label: "Where (*Wo?*)", text: "*Dativ*: *Der Computer steht unter dem Tisch.*" }
      - { label: "Where to (*Wohin?*)", text: "*Akkusativ*: *Ich stelle den Computer unter den Tisch.*" }
```

- **When lines help**: parallel cases side by side (*Wo?* and *Wohin?*, the
  *-e* and *-en* endings), a German word with its meaning, one per line,
  instead of a chain joined by commas, and the sub-steps of one point.
- **When not**: a short list of bare German words without meanings (the
  nine *Wechselpräpositionen*) stays inline, and a point that reads well as
  a sentence stays a sentence. Lines never add headings, subtitles or framing
  text: the point's own text leads into them. A label is made from words the
  explanation already has.
- **Limits**: a point has at least two lines (a single line belongs in the
  point's text); a line, label and text together, is one sentence at most;
  about six lines at most, as a guideline. Lines count toward no point: the
  "three or four points" below counts points only. The main point has no
  lines, and the English and Persian write their lines apart, as their
  points.

No paragraph or point is longer than three sentences: the main point, each
point, the reason of a mistake, the explanation of a question or item, and
an exam part's task, scoring and approach steps, in English and Persian.
German in asterisks is an example and does not count. An end mark inside
quotes or brackets ends no sentence (in English, unless a capital letter
follows), so a quoted Persian question («چه جور ماشینی؟») or the
translation of a German question keeps its «؟». A longer paragraph is an
error (see "What the checks reject").

The rest of the writing rules for the explanations:

- **A main point and usually three or four points.** When the rule is a
  procedure (find the preposition, build the word, add the clause), the
  points are its steps, in that order. A rare case goes to a common mistake
  or is cut, and a point that only repeats the main point is cut. A rule
  that needs more than four points is probably two rules.
- **The main point is as short as it can be** without losing what the
  explanation needs: a detail moves to a point, and what the table or a
  diagram already shows is left out. This is a judgment, not a limit: a
  sentence that is needed stays.
- **The reason of a mistake and the explanation of a question are short
  blocks** in the same style as the points: one to three short sentences
  that say why, not one squeezed line. A German example in asterisks may
  stand at the end.
- **Terms are named and marked.** Call a grammar term by its name in the
  glossary and mark it (`[[dativ]]`), so the reader can open its
  explanation; do not explain the term again in the node. Mark it each time
  it is named, so the name stays the glossary's. See "Terms and the glossary" and
  `content/persian-style.md`, §3.
- **Compare with the reader's language where the comparison holds**: the
  Persian with Persian, the English with English. Where German works the
  same way, say so in a short sentence (the *Perfekt* is built like
  «رفته‌ام», and like "I have gone"). Where it works differently, say that
  plainly, so the reader does not carry a habit of their own language into
  German. Leave out a comparison that only half holds. A comparison that
  holds is never cut to save space: when the main point is shortened, it
  moves to a point.
- **Lead with the bridge.** Where the reader's language really does the
  same thing, the main point starts there: a pair of everyday sentences in
  that language, then the German pair that works the same way. For a
  *da(r)-* word: «به سفر فکر می‌کنم» and «به این فکر می‌کنم که …», then
  *Ich denke an die Reise.* and *Ich denke daran, dass …*. The reader then
  builds on what they already say every day.
- **A diagram where one word points to, or stands for, another part of the
  sentence**: a *da(r)-* word and its clause, a pronoun and the noun it
  stands for. A diagram also suits a position or an order. See "Diagrams".
- **A sentence pattern** shows the shape of the sentence where the rule has
  one (see "Sentence patterns"); the points then need not describe the
  shape in words as well.
- **An emoji where it helps**, by judgment, not as a rule to fill: it makes
  an explanation easier and softer to read. Use one where it pictures what a
  point, label or line is about: 📍 a place (*Wo?*), 🎯 a destination
  (*Wohin?*), ⏰ time, 👥 people, 🙋 a polite form, ⚠️ a trap. Usually one
  emoji, at the start of the point, label or line.
  - The emoji adds to the words and never replaces them, so a screen reader
    still gets the meaning from the words.
  - Never inside German (inside asterisks), and never in examples,
    questions, answers or practice texts.
  - The same emoji for the same idea across nodes, and the same emojis in
    the English and the Persian of a node. Reuse the emoji another node
    already has for an idea before choosing a new one.
  - Leave it out where no emoji really fits. A forced emoji makes the page
    noisier, not softer.

```yaml
status: published

explanations:            # one section per language
  en:
    rule: >              # the main point, in a short paragraph; rule and points may mark terms (see "Terms and the glossary")
      A regular verb keeps its stem and takes the ending of its person.
    points:              # optional: the details, one idea each, in order
      - With *ich* the ending is *-e*.
      - With *du* the ending is *-st*.
      - text: …          # a point may have lines under it, at least two; a line may have a label
        lines:
          - { label: …, text: … }
          - …
  fa:
    rule: >
      …
    points:              # may have another number of points than the English
      - …
  de:
    rule: >              # simple German, about A2 level; points are optional here too
      …

patterns:                # optional; see "Sentence patterns"
  - slots:
      - { de: Ich, role: subject }
      - { de: wohne, role: verb }
      - { de: …, role: other }

diagrams:                # optional; see "Diagrams"
  - caption: { en: …, fa: …, de: … }
    svg: |
      <svg viewBox="0 0 320 200"> … </svg>

table:                   # optional when the node has a diagram
  columns:               # headings, in three languages; German in asterisks, as in a title
    - { en: Person, fa: شخص, de: Person }
    - { en: Ending, fa: پایانه, de: Endung }
  rows:                  # cells are German; every row has one cell per column
    - [ich, -e]
    - [du, -st]

examples:                # the German is the same for everyone
  - de: Ich wohne in Berlin.
    en: I live in Berlin.
    fa: من در برلین زندگی می‌کنم.

mistakes:
  - wrong: Du wohne hier.
    right: Du wohnst hier.
    why: { en: …, fa: …, de: … }   # a short block, at most three sentences; en and fa may mark terms

questions:
  - id: q1               # stable inside the node
    type: multiple-choice
    prompt: Ich ___ in Berlin.      # German
    options: [wohne, wohnst, wohnt]
    answer: wohne                   # the text of the one correct option
    explanation: { en: …, fa: …, de: … }   # a short block: why the answer is right; en and fa may mark terms
```

### What search and the overview page take from a node

Nothing extra is written for them; the content pipeline builds both from the
sections above.

- Search finds a published node by its title, its rule (the main point and
  its points with their lines and labels, as one passage), the German of each sentence pattern (its
  slots, one after the other), the caption of each diagram, the rows of its table,
  its examples with their translations, and the right half and the reason of
  each common mistake. A marked term is found by what the page shows for it,
  its name or the text of its mark; the glossary's explanations are not
  searched. A phrases node is
  found by its purpose, each phrase with its meaning, and each example with
  its translation. Search does not look into the questions. A `coming-soon`
  node is found by its title only.
- "All grammar at a glance" shows the table of every published grammar node,
  under its level and chapter. A node with a diagram and no table is not
  there.

### Sentence patterns

A sentence pattern shows the shape of the sentence a rule describes, as a
row of slots, each with a word: `[Ich] [habe] … [gewohnt]`. Under each
word the page shows the label of the slot's role, and one short key line
above the slots says that the colour and the label show each part's job in
the sentence. The page shows
the patterns right after the rule, before the table and the diagrams. Use
one only where the rule has a clear sentence shape: where the verb goes, a
bracket (*Perfekt*, a modal verb, a separable verb), the order in a
subordinate clause. A rule about forms (endings, articles) has a table
instead, and most nodes have no pattern.

```yaml
patterns:                        # one or more; each is one shape of the sentence
  - slots:                       # in the order of the German sentence
      - de: Ich                  # German: a word, "haben/sein", or … for the rest
        role: subject            # its job; the page shows the label of the role
      - de: haben/sein
        role: verb
      - de: …
        role: other
      - de: Partizip II
        role: verb-end
```

- **More than one.** A rule with two shapes shows both, one pattern each:
  *Perfekt* with *haben* and with *sein*, a main clause and a subordinate
  clause.
- **The German** of a slot is the same for every learner: a word of an
  example, a form (*haben/sein*), a name for what goes there (*Partizip II*),
  or `…` for the rest of the sentence. Keep a slot short; a pattern of three
  to six slots reads at a glance.
- **The role** is the slot's job in the sentence. It gives the slot both
  its colour and its label, the same on every node, so the reader learns
  each part once:

  | Role | English | Persian | Simple German |
  |---|---|---|---|
  | `subject` | subject | فاعل | Subjekt |
  | `verb` | conjugated verb | فعل صرف‌شده | konjugiertes Verb |
  | `verb-end` | verb at the end | فعل آخر جمله | Verb am Ende |
  | `object` | object | مفعول | Objekt |
  | `other` | rest of the sentence | بقیهٔ جمله | Rest vom Satz |

  `verb` is the conjugated part of the verb, in the second place of a main
  clause; `verb-end` is the part at the end of the sentence (a *Partizip
  II*, an infinitive after a modal verb, a separable prefix, the
  conjugated verb of a subordinate clause: the *Satzklammer*); `other` is
  everything else, and `…`. Pick the role by what the slot does in the
  sentence, not by the colour. The labels and the key line are interface
  strings (`patternRoles` and `patternKey` in `src/language/strings*.ts`);
  a node never changes them.
- **No label of its own.** A slot writes only its German and its role. A
  slot with a `label` is rejected: the label of a role is the same on every
  page. What a pattern cannot say with these five roles (one word pointing
  to another part of the sentence, say) belongs in a diagram instead.

A pattern reads left to right in every language, also on a Persian page,
like the German in it. It is not part of the review record: it may change
without a new review.

### Diagrams

A diagram is a drawing written as SVG inside the node file, so it is fixed
like any other text: no code, no image file, no drawing program needed (one
may be used to find the coordinates). The pipeline reads the drawing and
refuses what the app cannot draw, with the place and the reason.

```yaml
diagrams:
  - caption:                     # what the drawing shows, in one or two sentences
      en: "*Wo ist der Ball?* One picture for each preposition."
      fa: "*Wo ist der Ball?* برای هر حرف اضافه یک تصویر."
      de: "*Wo ist der Ball?* Ein Bild für jede Präposition."
    labels:                      # optional: words of the learner's language in the drawing
      box: { en: the box, fa: جعبه, de: die Kiste }
    svg: |
      <svg viewBox="0 0 320 200">
        <!-- a comment is allowed and ignored -->
        <rect class="surface" x="100" y="100" width="120" height="80"/>
        <circle class="object" cx="160" cy="84" r="16"/>
        <text class="label" x="160" y="40" text-anchor="middle">auf</text>
        <text class="note" x="160" y="150" text-anchor="middle">{{box}}</text>
      </svg>
```

**Size.** Every drawing is `viewBox="0 0 320 <height>"`: 320 wide, as tall as
it needs. The app draws it as wide as the page allows, up to 400px, so a
`label` is about 16px on a phone and 20px at most on a computer, and a
`note` about 14px. Draw for a phone: three small pictures side by side at
most, and grow downwards, not sideways. Keep 4 or more units between a word
and a shape.

**Look.** A drawing has no colours or sizes of its own. Every shape takes one
of these classes, which give it the interface's colours (`src/app/styles.css`,
"Diagrams"):

| Class | Looks like | Use it for |
|---|---|---|
| `object` | dark, filled | the thing the diagram is about (the ball, the verb) |
| `surface` | panel colour, dark edge | what it stands in, on or by (the box, a slot) |
| `shade` | grammar tint, dark edge | a second, quieter area (the side of a box) |
| `line` | dark line, no fill | lines and arrows |
| `guide` | dashed line, no fill | what is hidden or seen through, a guide |

Text takes `label` (a word the diagram is about, 16, medium) or `note` (a
smaller word beside it, 14, grey). A `<g>` may give its class to the shapes
inside it. `fill`, `stroke`, `style`, `font-size` and other looks are refused.
Orange is never used: it marks the next topic and the main button only.

**Shapes.** `g`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`,
`path`, `text` and `tspan`, with their positions (`x`, `y`, `cx`, `r`,
`points`, `d` …), `transform`, `text-anchor` and `class`. Nothing else: no
images, links, scripts, fonts or styles. Later shapes are drawn over earlier
ones, so draw what is behind first.

**Languages.** A drawing reads left to right in every language, also on a
Persian page, like the German in it.

- German is written in the drawing itself: `<text …>auf</text>`. It is the same
  for every learner.
- A word of the learner's language is a label: write `{{name}}` alone in its
  `<text>` or `<tspan>`, and give the name under `labels` in all three
  languages. The app writes it in the learner's language, in the Persian font
  on a Persian page. A label holds no German, so a Persian label has no Latin
  letter; put the German beside it as its own text. Every label must be used.
- Leave room: a Persian or German label is often longer than the English one.
  Centre a label (`text-anchor="middle"`) so that it grows to both sides.
- The caption is learner-language text like a rule: German in asterisks. It
  stands under the drawing, is what search finds, and is the drawing's name
  for a screen reader, so it says in words what the drawing shows.

Use a diagram only where it shows what text cannot; a list of forms is a
table. Look at it with `pnpm dev` at phone width and in Persian before
publishing. A diagram is not part of the review record: it may change
without a new review.

### Recognise-only nodes

A node with `recogniseOnly: true` is one the exam asks the learner to
understand when they read or hear it, never to use. The app labels it
"Recognise only" in the tree, on its page and on its test, in the learner's
language, also while it is coming soon, and its page and test say in a
sentence what that means.

Its test asks only for understanding. The types in which the learner
produces the form are refused in its pool, also in a draft:

- `typed-answer` and `typed-gap-fill`: the learner writes the form.
- `word-order`: the learner builds the sentence.

The other types offer the forms or a sentence and ask the learner to
recognise and understand: `multiple-choice` (for example a sentence and three
meanings of it, in German), `gap-fill` (choose between offered forms, such as
two words that differ in meaning), `true-false`, `find-error` and `matching`
(a form and its meaning). Write the questions about what the form means or
which form a sentence has, not about building it. The list is
`PRODUCING_QUESTION_TYPES` in `src/content-model/index.ts`.

### Question types

Every question has `id`, `type`, `prompt` (German), its answer and
`explanation`; two types below build their own prompt. The test shows the
learner what to do in their language, so a prompt holds only the German. A
question with one right answer states its `answer`; a question that can have
several (a typed answer, an order of words) lists every one under `answers`,
and the first is shown as the right one.

```yaml
  - id: q2
    type: gap-fill                  # a sentence with one gap; the learner chooses the form
    prompt: Du ___ hier.            # exactly one gap, written as three underscores
    options: [wohne, wohnst]
    answer: wohnst                  # the text of the one option that fills the gap
    explanation: { en: …, fa: …, de: … }

  - id: q3
    type: true-false                # "Is this sentence correct German?"
    prompt: Du wohne hier.          # the sentence the learner judges
    answer: false                   # true: correct German; false: it holds a mistake
    explanation: { en: …, fa: …, de: … }

  - id: q4
    type: typed-answer              # the learner types the answer
    prompt: "Plural: der Apfel"
    answers: [die Äpfel, Äpfel]     # every accepted answer; the first is shown as the right one
    explanation: { en: …, fa: …, de: … }

  - id: q5
    type: typed-gap-fill            # a sentence with one gap; the learner types the form
    prompt: Du ___ (wohnen) hier.   # exactly one gap
    answers: [wohnst]
    explanation: { en: …, fa: …, de: … }
```

### Typed questions: the accepted answers

- List every answer that is correct German under `answers`, each written
  exactly, with its umlauts, its ß and its capitals. An answer that is not
  listed is marked wrong.
- Do not list variants of spelling. The test ignores extra spaces by itself,
  and a full stop, exclamation mark or question mark after the last word, so
  do not list an answer twice, with and without one; a question answer is
  right with or without its question mark. It accepts *ae*, *oe*, *ue* and
  *ss* in place of *ä*, *ö*, *ü* and *ß* and a capitalisation difference,
  each with a note that shows the learner the exact spelling. Nothing else is
  forgiven: a missing word, such as an article, a comma, or a plain *u* for
  *ü* is a wrong answer.
- Pin the answer down. `Wir spielen ___.` can be filled in a hundred ways;
  give the word to use, as in `Du ___ (wohnen) hier.` The blind reviewer types
  an answer without seeing your list, and an answer that is not on it stops
  the review.

### Word ordering, find the error and matching

```yaml
  - id: q6
    type: find-error                # a sentence with one wrong word; the learner picks it
    prompt: Du wohne in Berlin.     # exactly one word is wrong
    answer: wohne                   # that word, as it stands in the sentence
    explanation: { en: …, fa: …, de: … }

  - id: q7
    type: word-order                # the learner puts the pieces of a sentence in order
    answers:                        # every right order of the pieces; the first is shown as the right one
      - [heute, wohne, ich, in Berlin]
      - [ich, wohne, heute, in Berlin]
      - [in Berlin, wohne, ich, heute]
    end: "."                        # optional: ".", "?" or "!"; default "."
    explanation: { en: …, fa: …, de: … }

  - id: q8
    type: matching                  # the learner finds the partner of each item
    answer:                         # the pairs, each as [item, partner]; three or more
      - [ich, wohne]
      - [du, wohnst]
      - [wir, wohnen]
    explanation: { en: …, fa: …, de: … }
```

Word ordering and matching have no `prompt`: the pipeline builds one from the
pieces or the items, and it mixes what the learner sees.

- **Find the error.** The wrong word must stand in the sentence once only
  (`Die` and `die` are two words). Write a sentence with one mistake that has
  one repair; "which word is wrong" must not be a matter of opinion.
- **Word ordering.** A piece is one word or several (`in Berlin`). Use three
  or more. Write each piece as it stands inside a sentence, so no capital
  letter for the first one and no full stop: the app adds both, and a capital
  would give the first piece away. The same piece may be there twice.
  German often allows more than one order. **List every right order** under
  `answers`, the most usual one first; with one right order the list has one
  entry. The checks make sure every order is the same pieces. To keep the
  list short, join words into one piece or choose a sentence with less
  freedom (a question with `end: "?"` has fewer orders than a statement). The
  blind reviewer is asked for every right order too, without seeing your
  list: an order that only one side has stops the review, and the
  disagreement prints the reviewer's orders ready to copy.
- **Matching.** Both sides are German. No item and no partner may be there
  twice, so only one matching is right. Write the pairs in the order the
  items should be shown; the partners are mixed.

The options of a multiple choice or gap fill question, and the partners of
a matching question, are shown in an order drawn anew for every round,
never in the order of the file, so a learner cannot remember where the right
answer stood. Write the options in any order. (Yes or no, Richtig or Falsch,
and the texts or speakers of an exam item keep their order.)

### How many questions a round draws

The test of a node with a pool is a round. Each round draws 10 questions
from the pool at random. A node with a large pool may raise this, up to 15:

```yaml
attemptSize: 12          # optional; 10 to 15, default 10
```

A round has no pass mark. Each answer is checked at once, a question
answered wrong comes back later in the round, and the round ends, and the
node is done, when every question has been answered right. (The 90% rule is
that of an exam part's practice task, below.)

A published pool holds more questions than one round draws, so that a new
round asks another set; a vocabulary node holds more words than its
`attemptSize`, because its test asks about a word once.

### Listening questions are made, not written

A round also asks by ear, and a node check also asks for whole sentences,
and nobody writes those questions. The pipeline makes them from what a
published node already has, with the recordings it already has:

- **Hear and choose the meaning**, from each example of a grammar node and
  each example of a phrase: the learner hears the sentence and chooses its
  translation among those of four examples of the node. An example gets a
  question only when the node has three other examples whose translations
  read differently from its own and from each other, in English and in
  Persian (capitals and spaces aside). So a node needs at least four
  examples with four different meanings to be asked by ear, and two examples
  that translate alike are never offered together.
- **Hear a word**, from each word of a vocabulary node: the learner hears
  the word with its article and chooses its meaning, among the meanings its
  written question offers.
- **Hear and type**, from each example of a grammar node and each example
  of a phrase that has eight words at most and writes no number in digits:
  the learner hears the sentence and types it. Capitals, commas and the
  marks at the end are not required. A recognise-only node gets none.
- **Say it in German**, from each example of a grammar node and each
  example of a phrase: the learner reads the English or Persian translation,
  says the German, then sees and hears the example and marks their own
  answer. The app checks no text, so the translation must be one that leads
  to the example, and no other answer needs to be listed. A recognise-only
  node gets none.

A round of a grammar or phrases node adds two heard sentences to its draw; a
round of a vocabulary node asks three of its words by ear. A node check
(the three questions of a done grammar or phrases node in today's practice)
asks a sentence to type or to say, from the second check of the node on.
They are in no pool: the blind review does not cover them, and changing an
example needs no new review. Nothing is to be done for them in a node file.
To give a node more of them, give it more examples; a short example (eight
words at most, numbers written as words) can also be typed by ear.

## A published exam-part node

Every exam-part page, whatever its module, begins with three panels in this
fixed order: what the part asks, how it is scored, how to approach it. Then
comes what the learner does with the part: a practice task that the app
scores (Lesen, Hören), or a task that an AI assistant grades (Schreiben, Sprechen).
A complete example is `content/nodes/exam-part/exam-lesen-1.yaml`.

```yaml
status: published

explanations:            # one section per language, all three keys in each
  en:
    task: >              # what the part asks the candidate to do
      You read one longer personal text. Then you decide for six statements
      whether each is right (*Richtig*) or wrong (*Falsch*).
    scoring: >           # how the part is scored
      Each right answer is one point. …
    approach:            # how to approach it: steps, in order
      - Read the six statements before the text.
      - …
  fa: { task: …, scoring: …, approach: [ … ] }
  de: { task: …, scoring: …, approach: [ … ] }   # simple German, about A2 level
```

A grammar node explains a `rule`; an exam-part node explains `task`, `scoring`
and `approach`. The other kind's keys are an error. The English and Persian
of all three may mark terms ("Terms and the glossary").

### Practice tasks (Lesen)

A Lesen part offers practice tasks. A task is the part as the candidate meets
it: the texts, and the items about them in the order they are answered.

```yaml
practice:                # one task or more; each attempt takes one of them, whole
  - id: t1               # stable inside the node
    texts:
      - id: a            # stable inside the task
        title: Mein erster Monat auf dem Land    # optional: a heading or subject line
        body: |          # German. A blank line starts a new paragraph;
          Hallo ihr Lieben,                      # a line break inside one is kept

          endlich habe ich Zeit, euch zu schreiben. …

          Liebe Grüße
          eure Milena
    items:
      - id: i1           # stable inside the task; reports name it "t1/i1"
        type: richtig-falsch
        prompt: In der Stadt hat Milena keine Ausbildungsstelle gefunden.   # a statement about the text
        answer: true     # true: right according to the text (Richtig); false: Falsch
        explanation: { en: …, fa: …, de: … }   # a short block: where the text says so
```

- An item is a question whose answer lies in the texts, so it has what every
  question has: `id`, `type`, `prompt`, `answer`, `explanation`.
- A task has the format of its exam part: its number of texts and items, and
  the type of its items. The formats are `ITEM_TASK_FORMATS` in
  `src/content-model/index.ts`; every Lesen and Hören part has one:

  | Part | Texts | Items | Item type |
  |---|---|---|---|
  | Lesen Teil 1 | 1 personal text (an e-mail, a blog entry) | 6 | `richtig-falsch` |
  | Lesen Teil 2 | 2 press texts; three items on each, the first on what it is about | 6 | `multiple-choice` |
  | Lesen Teil 3 | 10 advertisements, ids `a` to `j` | 7 | `which-text` |
  | Lesen Teil 4 | 7 comments on one question, each titled with its writer's name | 7 | `ja-nein` |
  | Lesen Teil 5 | 1 set of rules or instructions | 4 | `multiple-choice` |
  | Hören Teil 1 | 5 announcements or messages, 1 speaker each, heard twice | 10 | `richtig-falsch`, then `multiple-choice`, per text |
  | Hören Teil 2 | 1 talk to an audience, 1 speaker, heard once | 5 | `multiple-choice` |
  | Hören Teil 3 | 1 conversation of 2 speakers, heard once | 7 | `richtig-falsch` |
  | Hören Teil 4 | 1 radio discussion of 3 speakers (a moderator and two guests), heard twice | 8 | `who-says` |

- The item types besides `richtig-falsch`:

  ```yaml
  - id: i1
    type: multiple-choice          # a, b, c: exactly three options, shown in an order drawn per attempt
    prompt: Die Bibliothek ist …
    options: [nur am Wochenende offen., jeden Tag offen., am Abend geschlossen.]
    answer: jeden Tag offen.       # the text of the one right option
  - id: i2
    type: which-text               # Lesen Teil 3: which advertisement fits the situation?
    prompt: Sie möchten am Abend Deutsch lernen.
    answer: a                      # the id of a text of the task, or '0' when none fits
  - id: i3
    type: ja-nein                  # Lesen Teil 4: is the writer for it?
    prompt: Ist Lisa für ein Handyverbot?
    answer: true                   # true: Ja; false: Nein
  - id: i4
    type: who-says                 # Hören Teil 4: who says this?
    prompt: Zu Hause spart man Zeit.
    answer: Herr Wolf              # the name of a speaker of the task's text
  ```

  A `which-text` answer is the id of one text, and a text answers one item
  at most (each advertisement is used once); exactly as in the exam, one
  situation should have none (`'0'`, in quotes). The app offers the texts'
  ids and "0" as the choices, and shows each text with its id; a
  `who-says` item offers the speakers of the text. Each item still has its
  `explanation`.
- Everything in a task is original. Follow the exam's format; never copy a
  text or an item from the official model sets or from a book.
- The solved example "0" that the exam prints before the items is not an item.

### Practice tasks (Hören)

A Hören part has practice tasks of the same shape, but its texts are heard,
not read. A text to hear names its speakers, each with a voice, and gives
what is said line by line instead of a `body`. A complete example is
`content/nodes/exam-part/exam-hoeren-3.yaml`.

```yaml
practice:
  - id: t1
    texts:
      - id: a
        title: Im Zug nach Hannover        # optional: where the people are, or what the talk is about
        speakers:                          # who speaks, each in a voice of their own
          - { name: Sandra, voice: mia }
          - { name: Michael, voice: thorsten }
        lines:                             # what is said, in the order it is heard
          - speaker: Michael               # one of the speakers above
            text: Entschuldigung, ist der Platz hier noch frei?
          - speaker: Sandra
            text: Michael! So ein Zufall!
    items:
      - id: i1
        type: richtig-falsch
        prompt: Sandra und Michael haben früher in derselben Firma gearbeitet.
        answer: true
        explanation: { en: …, fa: …, de: … }
```

- The voices are `mia`, `thorsten` (until `klaus` replaces him) and
  `harper` (README, "Audio"). Two speakers of one text never share a voice:
  the learner tells them apart by ear, as in the exam. Give the woman Mia
  and the man Thorsten; a third speaker (Hören Teil 4) gets `harper`, a
  second woman's voice.
- Every line is spoken in its speaker's voice by `pnpm audio:generate`, one
  file per line, and the check asks for each file. Write numbers, times and
  prices in words ("um acht", "dreißig Leute"): the voice misreads digits.
- The practice page plays the lines one after the other as the recording,
  and shows the items. What is said is shown only in the result, line by
  line with its speaker and a play button, so the learner can hear again
  what was missed.
- Hören Teil 3 is one conversation between two people and 7 items.

**How a reading or listening part differs from the other nodes**

- **No pool, no minimum of 15.** A part is not asked as a random draw of
  questions but as one whole task, so its size is the size the exam gives it.
  The check on the task's format takes the place of the pool minimum.
- **Done at 90% of one task.** The pass mark is the usual rule (90%, rounded
  up to a whole item) over the items of the task taken. For a task of up to
  nine items that is every item: 6 of 6 in Lesen Teil 1.
- **A retry takes another task** when the node has more than one. With a
  single task the learner gets the same text again and may remember it, so a
  second and third task make "done" mean more. One task is enough to publish.
- **Reviewed blind, texts included**, like a pool (see "Review before
  publishing").
- **No checkpoint questions.** An item cannot be asked without its text, so an
  exam part gives nothing to the checkpoint of its level. Its practice task is
  still offered from the tree, like any node's test.

### A published writing or speaking node

A Schreiben or Sprechen exam-part node has no questions. The learner does one
task, an AI assistant grades it with a prompt that the app builds, and the
learner types the score in. Besides its explanations (above), the node file
holds the task:

```yaml
id: exam-schreiben-1
kind: exam-part
module: schreiben
part: 1
status: published

explanations: …          # what the part asks, how it is scored, how to approach it

task:                    # all of it is German
  situation: >           # who writes to whom, and why
    Sie sind letzte Woche in eine neue Wohnung gezogen. …
  points:                # exactly three content points
    - "Beschreiben Sie: Wie ist die neue Wohnung?"
    - "Begründen Sie: Warum sind Sie umgezogen?"
    - Machen Sie einen Vorschlag für einen Besuch.
```

What a task holds depends on its part:

| Part | Fields of `task` |
|---|---|
| Schreiben Aufgabe 1 (informal e-mail, about 80 words) | `situation`, `points` (exactly 3) |
| Schreiben Aufgabe 2 (opinion post, about 80 words) | `situation`, `opinion: { author, text }` (the one opinion the learner replies to) |
| Schreiben Aufgabe 3 (short semi-formal e-mail, about 40 words) | `situation` |
| Sprechen Teil 1 (planning together) | `situation`, `points` (exactly 4) |
| Sprechen Teil 2 (presentation) | `topic` |
| Sprechen Teil 3 (talking about a presentation) | `topic` |

Write only what is special to this task. The fixed wording of the part (how
many words, the five slides of a presentation, what to mind) is added by the
app, and so are the official marking criteria and the prompt. Never write
criteria, points or a prompt into a node file.

Every task is original. Follow the format of the exam, and never copy or
rework the text of an official task or of a task from a book.

Such a node has no `questions`, no `practice` and no `review:` record, and the
checks refuse them: there is no answer key that a reviewer could answer blind.
Have the German of the task read by someone who knows German before you
publish it.

## A published conversation node

A conversation is a short talk between two people that ends a chapter: the
learner hears it, answers a few questions about it, reads it and speaks one
of its roles. It is the fifth kind of node, `conversation`, in its own
folder: `content/nodes/conversation/<id>.yaml`. A complete example is the
fixture `tests/fixtures/content/nodes/conversation/conversation-fixture-basics.yaml`.
The real content has all 70 conversations of the approved list
(`docs/approvals/conversations.md`), written and published: 21 of A1, 20 of
A2 and 29 of B1. The three that were written first, as the samples of their
levels, are `conversation-a1-verbs-present.yaml`, `conversation-a2-past.yaml`
and `conversation-b1-tenses.yaml`.

```yaml
id: conversation-a1-cases   # "conversation-" + the id of its chapter
kind: conversation
level: A1                   # the level of its chapter
chapter: a1-cases           # a chapter of grammar, vocabulary or phrases; never an exam-part chapter
status: coming-soon         # coming-soon | published
title: { en: …, fa: …, de: … }
```

That is all a `coming-soon` conversation needs; none of the real content is
one any more. A person of the place who has no name in the approved list
stands among the `speakers` by the role (`Verkäuferin`, `Kellner`), unless
the talk gives the person a name.

A conversation has no `order` and no `prerequisites`: it is always the last
node of its chapter, whatever the order numbers of the other nodes are. A chapter has one conversation at most,
which is why the id is made from the chapter's. A conversation does not
decide whether its chapter is finished: the chapter is finished when every
one of its other nodes is done.

A published conversation has the rest:

```yaml
status: published

setting:                    # one line, in three languages: where the people are and who they are
  en: Anna and Tom meet in front of their house. They are new neighbours.
  fa: …
  de: …

speakers:                   # exactly two, each in a voice of their own
  - { name: Anna, voice: mia }
  - { name: Tom, voice: klaus }

lines:                      # what is said, in the order it is heard
  - speaker: Anna           # one of the two speakers
    de: Hallo, ich bin Anna. Wohnst du auch hier?
    en: Hello, I am Anna. Do you live here too?
    fa: …
  - speaker: Tom
    de: Ja, im zweiten Stock. Ich heiße Tom.
    en: Yes, on the second floor. My name is Tom.
    fa: …

newWords:                   # optional, six at most: words of the lines that no earlier node has taught
  - word: Stock             # as it stands in a line
    meaning: { en: floor (of a house), fa: … }
    definition: eine Etage in einem Haus   # simple German that does not use the word itself

names: [Bremen, Porto]      # optional: names of people and places in the lines; the speakers need not be listed

items:
  - id: i1
    type: richtig-falsch    # a statement that the talk makes right or wrong
    prompt: { en: Anna and Tom live in the same house., fa: …, de: Anna und Tom wohnen im selben Haus. }
    answer: true
    line: 2                 # the line that decides it, counted from 1
    explanation: { en: …, fa: …, de: … }
  - id: i2
    type: multiple-choice   # a question with exactly three options
    prompt: { en: Where does Tom come from?, fa: …, de: Woher kommt Tom? }
    options:
      - { en: From Bremen, fa: …, de: Aus Bremen }
      - { en: From Porto, fa: …, de: Aus Porto }
      - { en: From Berlin, fa: …, de: Aus Berlin }
    answer: Aus Bremen      # the German of the one right option
    line: 4
    explanation: { en: …, fa: …, de: … }
```

- **Two speakers, two voices.** The woman speaks in `mia` and the man in
  `klaus`: these are the two voices of a conversation, one for each
  speaker, and any other voice is an error. Both must say something.
- **A line** is one or two sentences of everyday German, with its English
  and its Persian. The translations are plain text, as those of an example:
  no asterisks, and no Latin letter in the Persian, so a name is written in
  Persian («آنا», «برمن»). Simple German shows no translation. Numbers,
  times and prices are written in words, as in a listening text. So is a
  level in a spoken line: `B eins`, `B zwei`, because the audio text reads
  `B1` wrongly. An item and the `setting` are not spoken and write B1.
- **The size follows the level** (`CONVERSATION_SIZES` in the content model):

  | Level | Lines | Items |
  |---|---|---|
  | A1 | 6 to 10 | 4 |
  | A2 | 10 to 14 | 5 |
  | B1 | 14 to 20 | 6 |

  A conversation of another level cannot be published. A `coming-soon` draft
  may still be growing.
- **An item's text** (`prompt`, and each option of a choice) is written in
  three languages in A1 and A2: the learner is tested on understanding the
  talk, not on reading the question. German in the English or Persian goes
  in asterisks, as everywhere. In B1 it is German only, as in the exam:
  `prompt: Anna wohnt im ersten Stock.` and `options: [Aus Bremen, Aus Porto, Aus Berlin]`.
  The explanation is in three languages at every level, is kept to three
  sentences, and may mark a term in English and Persian.
- **A new word** stands in a line, written as it stands there. Its meaning
  is plain text, as the meaning of a vocabulary word.
- **Words the learner knows.** A conversation uses the words of its chapter
  and of the chapters before it. `pnpm content:check` lists, as a warning,
  every word form of the lines that no earlier node holds and that is no
  new word, speaker or name of the conversation. Read the list for every
  conversation you write: "What the checks warn of" says how to get it and
  what to do with each form.
- **Everything is original**: the names, the people, the places and every
  sentence. Nothing is taken from a course book, an exam or a word list.
- **The tense of speech.** People tell what happened in the *Perfekt*, with
  the *Präteritum* of *sein*, *haben*, the modal verbs and *es gab*. The
  blind review objects to the *Präteritum* of other verbs in what somebody
  says (*Der Bus kam nicht.*, *Sie arbeitete dort.*) as written German. Where
  a chapter teaches it, let a speaker read something written out: in the B1
  sample Tara reads two sentences of her notes.

**How a conversation differs from the other nodes**

- **No pool, no test of its own, no checkpoint questions.** Its items are
  asked together, after the talk, and cannot be asked without it.
- **One file of its own in the site.** The index gets its summary, like any
  node; its lines, new words and items are in `content/nodes/<id>.json`,
  which only its page fetches. Search finds it by its title and by its
  lines, never by an item.
- **One recording per line**, in its speaker's voice, made by
  `pnpm audio:generate` ("Audio of the German").
- **Reviewed blind as a whole** ("Review before publishing"): the lines
  decide every item, so a changed line or a changed item needs a new review
  of all its items.
- **It comes back in review by its lines.** A done conversation is checked
  on later days by three of its lines: one is heard and its meaning chosen,
  one is heard and typed, one is said in German from its translation. The
  pipeline makes these questions from the lines; nobody writes them, and no
  review covers them. Only a line of eight words at most can be typed by
  ear, so give every conversation a few short lines: one with none is never
  asked to type, and a learner who reads in simple German, who has no
  translations, is then not asked about it at all. The translations of the
  lines are the meanings that are chosen from, so two lines should not read
  alike in English or in Persian.
- **Its page has four steps**: listen with the text hidden, answer the
  items, read the lines with their translations and new words, and speak
  one of the two roles. The main README describes the page under
  "A conversation".

## Audio of the German

Every German example of a published node can be heard, and so can every
vocabulary word (with its article) and its example sentence, and every line
of a listening part and of a conversation, in the voice of its speaker. What one person says
(examples, words, phrases, mistakes) is made in both voices a learner may
choose, Mia and Thorsten (ticket #41; Klaus in Thorsten's place once his
files are made, ticket #246); a line of a dialogue only in its speaker's
voice. The audio is made from the text by one command:

```sh
pnpm audio:generate
```

Run it after changing or adding German that is spoken, and commit the files it
writes in `content/audio/` with the change. It says only what is new or
changed and removes what is no longer needed. `pnpm content:check` names
every spoken item of a published node whose file is missing, with the voice
it is missing in. Azure's voices need the key and region of the project's
Speech resource in two environment variables, and the free tier allows
about 500,000 characters a month; Piper (for Thorsten) and its voice files
are not in the repository. How to set them up, and the options of the
command, are in the main README, "Audio".

- A line of a listening text (a Hören part of an exam-part node or of a
  mock exam) and of a conversation keeps the voice of its named speaker, also in a text with one
  speaker, and whatever voice the learner chose: the recordings of the exam
  have fixed voices, and the practice sounds like them. Only German without a
  named speaker (examples, words, phrases, mistakes) follows the learner's
  choice. A chapter or mock-exam ticket that adds listening texts follows
  this rule.
- Numbers are spoken as words: `85 Jahre`, `14:35 Uhr`, `am 3. Mai`, `1990`,
  `3,50 €` and `20 %` need nothing. So do dates at the start of a sentence
  (`Am 25. Juli`), ranges of days (`vom 3. bis 5. Mai`, `3.–5. Mai`,
  `bis 5. Mai`) and an ordinal before a noun after an article or `am`, `im`,
  `zum`, `beim`, `jeden` … (`im 3. Stock`, `der 3. Stock`, `in der 4. Klasse`,
  `zum 1. Mal`). The ending follows the word before it; after `die` it is
  always *-e*, so write a plural (`die 3. Klassen`) or a genitive (`am Ende
  der 2. Woche`) in words. Without such a word the dot ends a sentence
  (`Er ist 3. Seine …` is "drei"). A number in another form (`3.5.2025`) is
  an error that asks you to write it in words.
- A gap left for words (`Liebe …, lieber …`, `entweder … oder`) is spoken as
  a short pause: Piper would drop the `…` and run the words on each side into
  one. Write `…` or `...` as usual; nothing else is needed.
- Abbreviations (*z. B.*, *bzw.*, *usw.* …) are said in full by every voice
  (`ABBREVIATIONS` in `src/audio/pronunciations.ts`). Words a voice says
  wrong wherever they stand are in its engine's table in the same file:
  `AZURE_RESPELLINGS` for Mia, Harper and Klaus (few: Azure reads loanwords
  as German speakers do, and *EG* or a slash are what it got wrong), and
  `PIPER_RESPELLINGS` for Thorsten (*der ICE* as "Ike", *fit* with a long i,
  most English loanwords). A table changes only what the voice says, never
  what the learner sees, and it applies to the whole word only (*Hals*, not
  *Halsschmerzen*). When a voice slips on a word every time, add a line to
  its engine's table with your ticket number. For Azure: give it the plain
  word or a spelling a German reader would say right, and check the new
  files by ear or with Azure's speech recogniser (ticket #246). For Piper:
  1. Look at Piper's phonemes for the word and for your respelling, with the
     Python that Piper is installed in, and keep a spelling that gives the
     right sounds and stress (`ˈ` marks it). A hyphen gives each part a
     stress (`La-tein`); an apostrophe stresses only the part before it,
     where the voice would skip a prefix (`Zu'fall`).

     ```sh
     python -c "import os, piper; from piper.phonemize_espeak import EspeakPhonemizer as E; \
       print(E(os.path.join(os.path.dirname(piper.__file__), 'espeak-ng-data')).phonemize('de', 'der Halls'))"
     ```
  2. Run `pnpm audio:generate` and listen to the new files, or transcribe
     them with whisper.
  3. Add the word to the table's test in `tests/audio/speakable.test.ts`.

  The audio key is a hash of the words a voice is given (after its table),
  so a new or changed line gives new files to exactly the items that hold
  the word, in the voices of that engine, and `pnpm audio:generate` removes
  the old ones.
- Audio is not part of the review record: changing an example needs new
  audio, never a new review.
- Listen to new audio once. When the voice slips on an item, say it again with
  `--redo <key>` (the key is the file name the command printed).

## Review before publishing

This is for nodes with a question pool. A writing or speaking node has none;
see the section above.

A vocabulary node's pool is made from its words, so the sheet holds what each
learner will be asked: every question once per language (its id ends in
`-en`, `-fa` or `-de`), with the instruction that learner reads. A reviewer
answers each one on its own; a meaning that is clear in English may name two
words in Persian. The ids are codes, not the words, so the sheet does not
give away a word that is asked for. To review a few words again, run step 1
with `--only` and the ids that step 3 named.

A published node needs a `review:` record. `pnpm content:check` fails without
one, and again when a question or its answer changes later (explanations may
change freely). The record is a list of rounds, one per review: who answered,
when, and a fingerprint of each question that round answered, as it was then.
A question is reviewed while some round holds its fingerprint as the question
is now; the check names every question that no round covers, with the
`--only` list to review it. A command writes the record, never a hand:

1. `pnpm review:pool <id> --out /tmp/<id>.json` writes the review sheet: the
   pool without answers and explanations. The options of a choice stand in
   an order made from the options alone, so their place tells nothing about
   the key. For an exam part it holds the texts
   of every practice task and the items without answers; an item is named
   with its task (`t1/i3`). Keep the sheet outside the repository.
2. Give only that file to a reviewer who has not seen the node file (for an
   agent: a fresh subagent told to read nothing else). The reviewer fills in
   each `answer`, and an `objection` where a question is flawed.
3. `pnpm review:record <id> --answers /tmp/<id>.json --reviewer "<who>"` lists
   every disagreement, or adds a round with the questions on the sheets. Name
   the reviewer honestly: a person, or "an independent AI agent". A question
   that is on no sheet needs an earlier round that still covers it; a round
   keeps only the questions that no later round answered again.
4. Settle each disagreement by fixing the question or the key, then repeat
   step 3. A changed or disputed question needs a fresh reviewer: `--only q3`
   in step 1, then add that second file with another `--answers`.

After a change to a reviewed node, review only what changed: step 1 with the
`--only` list that `pnpm content:check` names, then step 3 with that sheet
alone. The earlier rounds stand for the questions that did not change.

A record in the old form (`reviewer`, `date` and one `pool` fingerprint) is
turned into a round by `pnpm review:migrate`: a round over every question
where the old fingerprint still fits the pool, and one that covers nothing
where it does not, so that such a node still needs its new review.

For an exam part the review covers the texts too. Changing a text after the
review, like changing an item or its key, means a new review; every item of
that task then needs a fresh answer (`--only t1/i1,t1/i2,…`), because the text
decides them all.

A text to hear is on the sheet as what is said: each line with its speaker,
without the voices. So giving a speaker another voice needs no new review;
changing what a line says does. The review can be done while the node is
still `coming-soon`: record it, set the status to `published`, then run
`pnpm audio:generate` for the audio of its lines.

**A conversation** is reviewed like a Hören part. Its sheet holds its lines,
each with its speaker, under `tasks` as `conversation`, with the German of
its `setting` line as the title, and its items without answers, explanations
and deciding lines; an item of A1 or A2 stands there in its three languages.
The sheet also asks the reviewer to object, at the first item, to any line
that is not natural everyday German or that is above the conversation's
level. The lines decide every item and the items are asked together, so
changing a line, the speaker of a line, the German `setting`, or any item
(its text, an option, its key) needs a new review of every item of the
conversation, on one sheet: an answer is recorded only from a sheet that
holds every item as it is now, so `--only` is of no use here. Giving a
speaker another voice, or changing the translation of a line, a listed name,
a new word or its meaning, an explanation or a deciding line, needs none.

Grammar, vocabulary and phrases nodes, conversations and exam parts can be published so far: every
writing and speaking part, and every reading and listening part. So can mock exams (see "Mock exams").
Other node kinds and exam parts are added to the schema as they are built.

A key that the schema does not know is an error, so a misspelt key is caught.

## What the checks reject

Each of these is an **error**: it fails `pnpm content:check` and the build,
and nothing is compiled. A **warning** is listed apart in the report, under
the errors, with its count, and fails nothing. One check warns: see "What
the checks warn of" below.

- A paragraph or point of more than three sentences in English or Persian:
  a rule's main point, a point, the reason of a mistake, the explanation of a
  question, of a practice item or of an item of a conversation, an exam-part node's task, scoring and
  approach steps, and the explanation of a term in `glossary.yaml`. A
  sentence ends at `.`, `!`, `?` or `؟` before a space or the end of the
  text; German in asterisks is not counted, and neither are the dots of
  "e.g." and "i.e.". An end mark inside a quote or a bracket («…», "…",
  “…”, „…“ or (…)) ends no sentence, so a quoted Persian question keeps its
  «؟». In English, a quote or bracket that ends with an end mark and is
  followed by a capital letter still ends its sentence:
  `asks "Do you know where she lives?" German does` is two sentences.
  The simple German is not checked yet.
- A line under a point of more than one sentence, its label and text
  counted together, in English or Persian. A point with fewer than two
  lines, and lines under the main point (`rule`).
- A diagram whose drawing is not one `<svg>` 320 wide, that uses a shape,
  attribute or class a diagram may not have, gives itself a colour or a size,
  has a word outside `<text>`, or is not well-formed. A label that the
  drawing does not use, a `{{name}}` that is not a label or does not stand
  alone, and a Persian label with a Latin letter.
- A published grammar node with neither a table nor a diagram.
- A sentence pattern with no slots, a slot whose role is not `subject`,
  `verb`, `verb-end`, `object` or `other`, a slot without its German, and a
  slot with a `label` of its own (the page shows the label of its role).
  `patterns` in a node that is not a grammar node.
- A recognise-only node with a typed answer, a typed gap fill or a word
  ordering question.

- A node without a chapter, with a chapter that `chapters.yaml` does not
  have, or of another level or kind than its chapter (a conversation has its
  chapter's level, and any chapter but an exam-part chapter). A chapter name that
  lacks a language. A chapter without its "you can now" line, or with a line
  that lacks a language. A chapter of the kind `conversation`.
- A conversation whose id is not `conversation-<chapter>`, so also a second
  conversation of one chapter (it would have the id of the first); one with
  an `order` or with prerequisites; one of an exam-part chapter.
- A conversation with fewer or more than two speakers, with two speakers of
  the same name or in the same voice, with a voice other than `mia` and
  `klaus`, or with a speaker who says nothing. A
  line with no speaker, with a speaker who is not one of the two, or without
  its English or Persian.
- A published conversation with a number of lines or items outside the size
  of its level (A1: 6 to 10 lines and 4 items; A2: 10 to 14 and 5; B1: 14 to
  20 and 6), of a level that has no conversations, or without its `setting`,
  `speakers`, `lines` or `items`.
- An item of a conversation without exactly one right answer (no `answer`,
  two, or a choice whose `answer` is none of its options or stands among
  them twice), a choice without exactly three options, an item whose
  deciding `line` does not exist, an item of A1 or A2 whose text or option
  is German only, an item of B1 whose text or option is in three languages,
  and two items with the same id.
- A new word of a conversation that stands in no line, without its meaning
  in English or Persian or its definition, or whose definition uses the
  word itself; more than six new words.
- `setting`, `speakers`, `lines`, `newWords`, `names` or `items` in a node
  that is no conversation.
- Persian text (a title, a chapter name, a chapter's "you can now" line, a purpose, an explanation, a
  heading of a table, the caption of
  a diagram, the meaning of a phrase, the reason of a mistake, of a question
  or of an item, the `setting` of a conversation and the texts, options and
  reasons of its items, and the name, the equivalent and the explanation of a
  glossary entry) with a Latin letter outside asterisks. A term mark counts as what it shows: `[[dativ]]` as the
  glossary's name, which is checked in the glossary, and `[[dativ|…]]` as
  the text after its bar. The Persian meaning of a vocabulary word is plain text
  and may hold no Latin letter at all; so are the Persian of a line of a
  conversation and the meaning of its new words.
- Persian text (the same texts, the glossary with its equivalents, the meaning of a word, the
  translation of a line of a conversation, and the Persian of a
  mock exam or of an official mock exam's note) spelt against
  [persian-style.md](persian-style.md): an Arabic ي, ى or ك, a Latin or
  Arabic digit outside asterisks, or a space instead of a half-space after
  «می» or «نمی» or before «ها».
- Text for the learner that lacks one of the three languages.
- A question with no correct answer, or with two where one is required.
- A wrong word that stands in its sentence twice, a right order that is not
  the same pieces as the first one or is listed twice, and a matching item or
  partner that is there twice.
- A prerequisite that is not the id of a node, and a prerequisite cycle
  (a node that needs itself, directly or through other nodes).
- A phrases node without a purpose or without an exam task, and an exam task
  that is not the id of an exam-part node.
- A phrase without its meaning in all three languages, without an exam task
  or without an example. An exam task of a phrase that is not one of its
  node's `examTasks`, and in a published node, an exam task of the node that
  no phrase serves.
- A published phrases node whose test could ask too little writing: 9 or
  more questions answered by choosing (or by ordering or matching) with the
  usual round of 10 (in general: 90% of the round, rounded up, or more).
- An exam-part node without its module or part number, or whose id is not
  `exam-<module>-<part>`, or with a part number its module does not have
  (Hören has four parts). A `purpose`, `examTasks`, `module`, `part` or
  `practice` in a node of another kind.
- An explanation of the wrong kind: `task`, `scoring` or `approach` in a
  grammar node, `rule` in an exam-part node; and one of a node's own that is
  missing in a language.
- A published node with fewer than 15 questions (a vocabulary node: fewer
  than 8 words, which give 16). A `coming-soon` draft may have fewer. An exam part is exempt: it has no pool. A reading part is held
  to the format of its part instead, and a writing or speaking part has none.
- A published node whose pool is not larger than its `attemptSize` (a
  vocabulary node: whose words are not more than its `attemptSize`), so that
  every round would ask the same questions.
- A published reading or listening part whose practice task has not the
  number of texts and items of its part or the type of its items, an item
  `multiple-choice` without exactly three options, a text to hear in a reading part or
  a text to read in a listening part, a conversation with another number of
  speakers than its part has, and a part that has no task format yet.
- A text with neither a `body` nor `lines`, or with both; a text to hear
  without its `speakers`; a line whose speaker is not one of them; two
  speakers of one text with the same name or the same voice.
- A published exam part without its explanations.
- A writing or speaking node with `questions`, `practice` or a `review:`
  record, a published one without a `task`, and a task that lacks a field of
  its part, holds a field of another part, or lists the wrong number of
  points. A `task` in a reading part.
- Two node files with the same id, and two questions with the same id inside
  one node. Two practice tasks of one node with the same id, and two texts or
  two items with the same id inside one task.
- A word of the scope list that is in no vocabulary node or in two, and a word
  of a node that the scope list does not have. A vocabulary node without
  words, with `questions`, and words in a node of another kind.
- A word of a published vocabulary node that lacks a part; a word class,
  level, article or plural that differs from the scope list (an article on a
  noun the scope list gives `none`, and `none` where it gives one); an article or
  plural on a word that is no noun; a definition that uses the word itself;
  two words with the same meaning or definition that do not accept each
  other; a `tooCloseTo` that is not a word of the node.
- A published node with no review record, or with a question that no round
  of its record covers as it is now (its question, answer or task texts
  changed after the review, or it is new; for a conversation: a line or any
  item changed). A `coming-soon` node needs none, and
  neither does a writing or speaking node.
- German of a published node that is spoken (an example, a word, a line of
  a listening text or of a conversation) without its
  audio file in `content/audio/`, and spoken German with a number that is not
  written in words.
- A mock exam whose file is not named by its id; a published one without
  every part of Lesen and Hören, with a part that has not the format of its
  exam part, or without a review record of its texts and items as they are;
  a `which-text` answer that is no text of its part (or "0"), or a text
  that answers two items; a `who-says` answer that is no speaker of its part;
  two texts or two items of one part with the same id.
- A term mark whose id is not in `glossary.yaml`. A term mark in simple
  German, and a mark outside the texts that may hold one (a rule and its points, the reason
  of a mistake, the explanation of a question, of a practice item or of an item of a conversation, an exam part's explanations),
  where it would be shown as written.
- A glossary entry without its name or explanation in English or Persian,
  with a German one, with an id that another entry has, or that marks a term.
- A list of official mock exams that is missing, has a link that is not a
  full `https://` address, has an exam without a link, has two exams with one
  id, or has fewer than two exams that count toward readiness.

## What the checks warn of

A warning fails nothing: the content compiles and the build goes on. It is a
list for the writer to read.

- **A word form in a line of a conversation that no earlier node holds.**
  It shows where a conversation runs ahead of the learner.

  ```
  WARNING node conversation-a1-cases (nodes/conversation/conversation-a1-cases.yaml at lines[5].de): "Kaffee" (line 6) stands in no earlier node and is no new word or name of this conversation
  ```

  - **Earlier** means before the conversation in the curriculum order: every
    node of the chapters before its chapter, with their conversations, and
    the other nodes of its own chapter. A node holds its forms whether it is
    published or coming soon, so a draft is read against the curriculum as
    it will be.
  - **A node holds a form** when the form is written in one of its
    vocabulary words (with its article), a plural, a cell of its table, an
    example, a question (its text, its options and its answers), a phrase
    or the example of a phrase, or in a line of a conversation. A rule in
    running text, a mistake, a pattern and a definition are not read.
  - **A cell of a table** is read as a whole, so a grammar word in it
    (`die Kollegen (Plural)`) is held too. A part of a word that is written
    with its hyphen (`-en`, `be-`, `-s-`) is no form, and the heading of a
    column is not read.
  - **Not listed**: a new word of the conversation (`newWords`), the name of
    a speaker, and a name under `names`. A name with an ending is listed
    under `names` as it stands in the line (`Annas`).
  - **Forms are compared as written**, with no dictionary: *kommst* is
    listed when only *kommt* was seen, and *Essen* is another form than
    *essen*. Only the capital at the start of a sentence makes no
    difference.
  - A form is listed once per conversation, at the first line that holds
    it. Only the German of the lines is read, not the items.

  For each form, do one of three things:

  1. **Change the line** so that it uses a word the learner knows.
  2. **Give the form as a new word** under `newWords`, when the talk needs
     it. A conversation has six at most.
  3. **Leave it** when it is only another ending of a known word (*komme*
     beside *kommst*). The warning stays in the list; that is expected.

  The list of one conversation, one form to a row with its line:

  ```sh
  pnpm -s content:check | grep '^WARNING node conversation-a1-cases ' | sed 's/^.*): //; s/ stands in.*//'
  ```

  ```
  "sprichst" (line 6)
  "Kaffee" (line 6)
  "Gern" (line 7)
  ```

  The warnings are listed while the content has errors too, so a draft can
  be read before it is complete (a `coming-soon` conversation with its
  lines is enough). Only a conversation whose own file breaks the format is
  not read.

## Adding a check (for people who change the code)

A rule about the shape of one field goes in the schema,
`src/content-model/index.ts`. Every other rule is a check:

1. Write `src/content-pipeline/checks/<rule>.ts`. It exports one
   `ContentCheck`: a function that gets every node file that passed the
   schema (and the content folder, for a rule about other files) and returns
   one problem per thing to fix. Build each problem with `problemIn`, so that
   it names the node. The shortest example is `pool-is-large-enough.ts`.
2. Add it to the list in `src/content-pipeline/checks/index.ts`.
3. Write one test file for the rule in `tests/content-pipeline/`, named
   after what it rejects (`pool-size.test.ts` holds the tests of
   `pool-is-large-enough.ts`): break the fixture content with
   `fixtureContentWith` and `changeNode` from `fixture.ts`, run
   `compileContent`, and compare `report.errors`. Copy `pool-size.test.ts`.
   A check that warns instead gives each problem `severity: 'warning'`; the
   pipeline lists it in `report.warnings`, apart from the errors. One check
   warns, `conversation-uses-known-word-forms.ts` (its tests are in
   `unknown-word-forms.test.ts`); `paragraphs-are-short.ts` was a warning
   while the chapters were rewritten, and its `SEVERITY` shows the switch.
   The fixture's conversation always has warnings of the first, so a test
   that says "no new warning" compares with `warningsOfTheFixture()`.
4. Run `pnpm check`. If the real content or the fixture content in
   `tests/fixtures/content` breaks the new rule, repair the content.

A check gets the node files, the chapters and the glossary, and the content
folder for a rule that holds a node against another file (the vocabulary
scope list). A rule
about a file that is not a node is checked where that file is read: a mock
exam in `mockExamProblems` (`src/content-pipeline/mock-exams.ts`), the
official mock exams in `readOfficialMockExams` (`src/content-pipeline/index.ts`).
Its test goes beside the tests of that file (`mock-exam.test.ts`,
`official-mock-exams.test.ts`).
