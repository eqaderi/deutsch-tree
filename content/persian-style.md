# Persian style guide

Every Persian text in the app follows this guide: the Persian of every node
and mock exam, the chapter names, the glossary, and the app's own strings
(`src/language/strings.fa.ts`). The reader is an adult native speaker of
Persian who is learning German, and who may have no grammar background. The
Persian must read as if it had been written in Persian from the start, not as
a translation of the English.

`pnpm content:check` and `pnpm test:unit` enforce what a program can see:
the letters, the digits, the half-spaces of "Spelling" below, and that German
is marked. Register, wording and terms are for the writer and the reader to
judge.

The grammar and exam-part nodes, the chapter names, the glossary, the titles
of every node and `strings.fa.ts` follow this guide. The bodies of the
phrase and vocabulary nodes and the explanations in the mock exams were
written before it and still use the old, more bookish register in places.
They change in a pass of their own; do not fix them piecemeal in an
unrelated change.

## 1. Register: plain written Persian

Write the Persian people write today: an email to a colleague, a clear news
site, a good how-to page. It is plain written Persian, not literary, not
academic and not the voice of an old textbook.

- **Written spelling, no spoken forms**: «می‌شود», not «میشه»; «این‌طور»,
  not «اینجوری»; «است», not «ـه» for "is".
- **Address the learner as «شما»**, with plural verbs: «انتخاب کنید»,
  «می‌توانید». Never «تو» in an explanation or a button.
- **The most common everyday word wins**, whether it is Persian or borrowed.
  Ask which word a reader would use in writing to a friend, then write that
  word in written spelling. A borrowed word that people use stays: «فایل»,
  «ایمیل», «لینک», «دانلود», «پرامپت».

  | Bookish (avoid) | Everyday |
  |---|---|
  | پاسخ | جواب |
  | پرسش | سؤال |
  | واژه | کلمه |
  | سخن گفتن | حرف زدن |
  | یافتن | پیدا کردن |
  | آغاز کردن، آغاز | شروع کردن، شروع |
  | پایان | آخر |
  | نخست | اول |
  | پس از | بعد از |
  | اکنون | حالا |
  | صورت (of a word or a verb) | شکل |
  | رویداد | اتفاق |
  | دشوار | سخت |
  | برگزیدن | انتخاب کردن |
  | هنگامی که | وقتی |
  | زیرا | چون |
  | نیز | هم |
  | سپس | بعد |
  | مانند | مثل |
  | همان‌گونه که | همان‌طور که |
  | بی‌درنگ | فوراً |
  | تازه‌تر | جدیدتر |
  | فرهنگ لغت | دیکشنری |

- **Short, direct sentences.** One idea in a sentence, and the verb at the
  end. Two short sentences are better than one long one.
- **A neutral tone.** Clear and calm: no jokes, no praise, no exclamation
  marks, no chatty asides, and no stiff officialese. The examples carry the
  everyday feel; the explanation around them stays plain.
- **Translations of German examples follow the German.** A sentence with
  *du* is translated with «تو» and informal verbs («آلمانی یاد می‌گیری؟»), a
  sentence with *Sie* with «شما». They are still written in written
  spelling, never in spoken forms.

## 2. Natural sentences, not translated ones

Write the thought in Persian, then check that it says what the English says.
Do not translate the English sentence word by word.

- **The verb comes last**, and a sentence carries one idea. Split a long
  English sentence into two Persian ones rather than chain clauses with «که».
- **Drop what English needs and Persian does not.** No «یک» for every "a";
  no «آن» for every "it"; no «شما» before a verb that already says
  "you"; no «خود» for every "your".
- **No English constructions.** No «توسط» for "by" with a passive: make the
  sentence active. No «در حال … است» for "is …-ing" unless the action is
  really going on. No «این … است که …» for "it is … that …".
- **A grammar term is named, explained once, and compared.** Call the term
  by its name in the glossary (§3) and mark it (`[[dativ]]`). The page then
  shows its Persian grammar name beside it at the first mention, and the
  reader can open its plain explanation there. Do not explain the term
  again in every node, and do not paraphrase it instead of naming it. Where
  German works like Persian, say so in one short sentence: «ساخت *Perfekt*
  شبیه «رفته‌ام» است». Where it works differently, say that plainly: «در
  *Nebensatz* فعل به آخر جمله می‌رود، مثل فارسی». Compare only where the
  comparison really holds; a forced one misleads. Where Persian really does
  the same thing, lead with it: the main point starts with the everyday
  Persian pair, then the German (`content/README.md`, "A published grammar
  node").
- **Buttons and headings are short noun phrases**: «شروع آزمون»,
  «ذخیرهٔ نمره», «بازگشت به موضوع». A message is a full sentence with a verb.
- **Instructions are plain imperatives**: «جواب درست را انتخاب کنید.»
  Leave out «لطفاً».

| Literal (avoid) | Natural |
|---|---|
| آنا یک نفر است که درباره‌اش حرف می‌زنیم، پس پایانه *-t* است. | آنا مثل *sie* است، پس فعل *-t* می‌گیرد: *Anna wohnt*. |
| یک فایل آن را امن نگه می‌دارد. | با یک فایل پشتیبان، پیشرفتتان از دست نمی‌رود. |
| به Anki نسخهٔ 2.1.54 یا جدیدتر نیاز دارید. | نسخهٔ *2.1.54* یا جدیدتر *Anki* لازم است. |
| موضوع بعدی شما | موضوع بعدی |
| هیچ‌وقت لازم نیست خودتان آن را بنویسید. | لازم نیست خودتان آن را به کار ببرید. |

### Clear to a reader with no grammar background

The reader may have forgotten all school grammar. Every sentence must say
exactly one thing, and say it so that this reader understands it on the
first reading. Plain words are not enough: the sentence must also make
sense.

- **No unclear actor.** Say who does what. «آلمانی» alone could be the
  language or a person: write «در زبان آلمانی» or «آلمانی‌زبان‌ها», never
  «آلمانی … به کار می‌برد».
- **A term is named before it is used**, with its Persian grammar name the
  first time (the mark does this on the page; in a title or a caption,
  write it yourself: «*Perfekt* (گذشتهٔ نقلی)»).
- **No knowledge the reader has not been given.** A sentence may build only
  on what the page has already said, a term the reader can open, or what
  everyone knows. "The second part of the verb" needs the page to have said
  that the verb has two parts.
- **One idea in a sentence**, in the order the reader needs it: the rule
  first, then the example.
- **Concrete beats abstract.** Point at the example instead of describing
  it: «در *Ich habe gearbeitet.* کلمهٔ *habe* در جای دوم است».

Before you finish, reread every Persian sentence and ask:

1. Who or what is the subject of this sentence? Could it be read two ways?
2. Is every term in it named, with its Persian grammar name, before or
   where it is used?
3. Would a reader with no grammar background understand exactly this, and
   nothing else?
4. Does it carry one idea? Would two sentences be clearer?
5. Is there a more common word for any word in it?
6. Does the German example show what the sentence says?

## 3. One name for each term: the glossary

Each grammar term has one name, used in every node and every explanation.
The one source of that name is the glossary, `content/glossary.yaml`, which
also holds the term's plain explanation in English and Persian (format:
`content/README.md`, "Terms and the glossary").

- **A term goes by its German name, with its Persian grammar name beside
  it.** The name is the one the learner meets in German books and in the
  exam: *Dativ*, *Perfekt*, *Partizip II*, *Modalverb*, *Nebensatz*. It
  stands in asterisks in Persian, as German does everywhere:
  `fa: "*Perfekt*"`. Where Persian grammar has a name for the term, the
  entry gives it as its `equivalent`: `fa: گذشتهٔ نقلی`. The page shows
  both at the first mention, «*Perfekt* (گذشتهٔ نقلی)», and the name alone
  after that. A term that Persian grammar has no name for (the *da(r)-*
  words) has no equivalent.
- **"Persian grammar" means what the reader met at school**: Persian
  grammar itself, and the Persian names that English and Arabic lessons use
  for the same thing («حرف تعریف»، «ضمیر انعکاسی»، «صفت ملکی»،
  «جملهٔ موصولی»). Where two names exist, take the one that fits the German
  term and that the reader recognises: «قید مقدار» for *Gradwort*, «صفت
  اشاره» for *Demonstrativartikel*, «ضمیر انعکاسی» rather than «ضمیر
  مشترک», which names only «خود». A translation of the German name, or a
  name only German textbooks use, is not an equivalent: *Satzklammer*,
  *Wechselpräposition*, *Negativartikel*, *Nullartikel*, *n-Deklination*,
  *Modalpartikel*, *gemischtes Verb*, *Konjunktiv I* and *Position 2* have
  none, and the text says in words what they are («جای دوم»).
- **The everyday terms stay Persian only**: فعل، اسم، فاعل، مفعول، مفرد،
  جمع. Everyone knows them, so they need neither a German name nor an
  equivalent.
- **English** keeps its usual name where English has one (verb, modal verb,
  infinitive, main clause) and uses the German name where it has none or
  already uses German (*Dativ*, *Perfekt*). An English `equivalent` is given
  only where an everyday English term exists: "present perfect" for
  *Perfekt*.
- **Mark the term** in a text that may hold a mark (a rule and its points,
  the reason of a mistake, the explanation of a question, an exam part's
  explanations): «*helfen* با [[dativ]] می‌آید». Where a mark is not allowed
  (a title, a chapter name, a table heading, a caption, the label of a slot),
  write the name as plain text. In a caption, which is a sentence, give the
  equivalent at its first mention: «*Dativ* (حالت مفعول باواسطه)».
- **A title or a chapter name names a term the same way**: the German name
  first, the equivalent in brackets after it, never the Persian name first
  and never «حالت *Dativ*». Only the term the node or chapter is about gets
  the brackets; a term it just mentions goes by its name, or by its plain
  Persian name where that is shorter and clearer, mostly a word that
  describes another: «فعل‌های باقاعده»، «فعل‌های جداشدنی». A term with no
  equivalent may take a short plain description after a colon. A title fits
  in about two lines on a phone, so a long list of words ends early with «…».

  | Not | But |
  |---|---|
  | گذشتهٔ نقلی (*Perfekt*) با *sein* | *Perfekt* (گذشتهٔ نقلی) با *sein* |
  | ضمیرهای شخصی در حالت *Dativ* | *Personalpronomen* (ضمیر شخصی) در *Dativ* |
  | پرسش با واژهٔ پرسشی (*W-Frage*) | *W-Frage*: سؤال با کلمهٔ پرسشی |
  | *Präsens* (زمان حال): فعل‌های *regelmäßig* | *Präsens* (زمان حال): فعل‌های باقاعده |

  A table heading names the term alone, «*Dativ*», since the title and the
  rule above it have named it. A diagram's label holds no German, so it
  names a term by its equivalent alone («جملهٔ پیرو») or, where there is
  none, in plain words («جای دوم»). English titles use the
  glossary's English name (separable verb, *Perfekt*) without an
  equivalent. The other words of a title, a heading or a label are the
  everyday words of §1 and the app's words below: «کلمه»، «سؤال»، «جواب»،
  «آخر جمله».
- **A German name inside a Persian sentence** is used like a Persian noun:
  «با *Dativ* می‌آید». The plural takes «ها», joined with a half-space:
  «*Modalverb*‌ها», or in a mark `[[modalverb]]‌ها`. Not at the first mention,
  where the page puts the equivalent in brackets after the name and «ها»
  would follow the bracket: write «هر [[modalverb]]» there.
- **A term the glossary lacks is added to it first**, in the chapter that
  needs it, with its German name from the books and its Persian grammar
  name as the equivalent. Its explanation:
  - meets the bar above ("Clear to a reader with no grammar background"), in
    at most three short sentences;
  - gives one German example in asterisks, with its translation in
    brackets;
  - compares with Persian (in `fa`) or English (in `en`) where the
    comparison really holds, and says plainly where German differs;
  - names another term in words, with its equivalent in brackets
    («*Akkusativ* (حالت مفعولی)»), never with a mark; better still, it says
    what is meant without the other term.

A noun is named by its article when the article is the point: «*Küche* با
*die* می‌آید».

### The app

| English | Persian | Not |
|---|---|---|
| topic | موضوع | |
| test (of a topic) | آزمون | امتحان |
| exam (the Goethe exam) | امتحان | آزمون |
| mock exam; official mock exam | امتحان آزمایشی؛ امتحان آزمایشی رسمی | آزمون آزمایشی |
| checkpoint | آزمون مرور | |
| question | سؤال | پرسش |
| answer | جواب | پاسخ |
| right / wrong (an answer, a statement) | درست / غلط | نادرست |
| word | کلمه | واژه |
| example; the solved example (*Beispiel*) of an exam part | مثال؛ نمونهٔ حل‌شده | |
| answer key; answer sheet | کلید جواب؛ برگهٔ جواب | پاسخ‌نامه، پاسخ‌برگ |
| multiple choice (a kind of question) | چندگزینه‌ای | |
| mistake | اشتباه | خطا |
| practice task (a part of a node) | تمرین | |
| task (*Aufgabe* of Schreiben or Sprechen) | تکلیف | |
| part (*Teil*) | بخش | |
| module (Lesen, Hören, Schreiben, Sprechen) | مهارت | |
| points (of a part) | امتیاز | نمره |
| score (out of 100) | نمره | امتیاز |
| pass; passed | قبول شدن؛ قبول شدید | |
| done (a topic) | تمام‌شده | |
| recording, audio file | فایل صوتی | فایل شنیداری |
| partner (in Sprechen) | هم‌صحبت | هم‌گروهی |
| AI assistant | دستیار هوش مصنوعی | |
| progress; backup | پیشرفت؛ پشتیبان | |
| export; import | خروجی گرفتن؛ وارد کردن | |
| level | سطح | |

### Words for what explanations say again and again

| What | Write | Not |
|---|---|---|
| a place (where something is or goes) | جا: «یک جا لازم دارد»، «جایی»، «کجا» | مکان |
| place as a part of the sentence, beside time | مکان: «زمان پیش از مکان»، «*nicht* پیش از مکان» | جا |
| a place in the order of the sentence | جای اول، [[position-2]] (on its own «جای دوم»)، آخر جمله | جایگاه اول، پایان جمله |
| the ending of a verb | [[endung]] | پایانه |
| the ending of another word (an adjective, an article) | آخر: «آخرش عوض می‌شود»، «با *-en* تمام می‌شود» | پایانه، شناسه |
| a human being | آدم، کسی | شخص |
| grammatical person (*ich*, *du*, *er*) | شخص: «سوم‌شخص مفرد» | |
| formal *Sie* | *Sie* رسمی | *Sie* مؤدبانه |
| *Abend*, *abends* | شب: «امشب»، «هر شب»، «شب‌ها»; beside *Nacht*, «سر شب» | عصر |
| the other way round | برعکس | |
| the opposite of a word | متضاد: «متضاد *an* کلمهٔ *aus* است» | برعکس |

A German word glossed in brackets in an explanation gets the same gloss on
every page, so look at how other nodes gloss it first. The gloss may differ
from the translation of an example, which does not change, where another
word reads better.

## 4. Spelling

- **Persian letters**: «ی» (U+06CC) and «ک» (U+06A9), never the Arabic «ي»
  or «ك». An Arabic keyboard writes those; the check rejects them.
- **Persian digits**: ۰ ۱ ۲ ۳ ۴ ۵ ۶ ۷ ۸ ۹, never 0–9 or the Arabic ٠–٩.
  Percent is «٪»: «۹۰٪». The time is «ساعت ۱۰» or «۱۴:۳۰». A number inside
  German keeps its Latin digits: *um 8 Uhr*.
- **Half-space** (U+200C, نیم‌فاصله) joins, without a space and without
  running the letters together:
  - the prefixes «می» and «نمی»: «می‌کنم», «نمی‌دانم»;
  - the plural «ها» and what follows it: «کلمه‌ها», «موضوع‌های»,
    «فعل‌هایی»;
  - «تر» and «ترین»: «کوتاه‌تر», «مهم‌ترین»;
  - the endings after a final «ه»: «خانه‌ام», «جمله‌ای»;
  - the parts of a compound: «تمام‌شده», «جست‌وجو», «گفت‌وگو», «به‌زودی»,
    «به‌صورت», «هم‌صحبت», «سوم‌شخص».

  The check rejects a space after «می»/«نمی» and before «ها»; the rest is
  for the writer.
- **Ezafe after a silent «ه»** is «ـهٔ» (the sign U+0654): «همهٔ موضوع‌ها»,
  «جملهٔ کوتاه». After «ا» or «و» it is «ی»: «دانشجوی», «صدای».
- **Punctuation** is Persian: «،» «؛» «؟», and «» for quotation marks.
  Inside German, German punctuation stays: *Wie geht's?*
- **Tanwin** only in the words that always have it: «مثلاً», «تقریباً»,
  «اصلاً», «فوراً».
- **Hamza** as in «مؤدبانه», «تأکید», «مسئله».

## 5. German inside Persian

A Persian page runs right to left; German must stay left to right.

- **In content**, every piece of German stands in asterisks: `*Dativ*`,
  `*in der Küche*`, a level `*B1*`, a name in Latin letters `*Tobias*`. The
  check rejects a Latin letter outside asterisks. A name that has a usual
  Persian spelling is written in Persian: «آنا», «تام», «برلین».
- **In the app's strings**, German and any other Latin text (a product name,
  a command, a version) is wrapped in `german()` in `strings.fa.ts`, which
  keeps it left to right. `pnpm test:unit` rejects Latin letters or digits
  outside it. A string that is Latin only, such as an answer *Richtig*,
  needs nothing.
- **In the start-folder instructions** (`src/start-files/folder/instructions-fa.html`),
  a command, a file name or an address goes in `<code>`, and any other Latin
  word in `<bdi>`.
- **A German sentence or half sentence is set off on the page.** In an
  explanation (a rule, a point, the reason of a mistake, the explanation of
  an answer or a term, an exam part's texts, a caption), German in asterisks
  with three words or more, or two words or more that end with `.` `!` `?`
  `…` or hold a comma, shows on a quiet tint, so its edges are clear:
  *Ich denke an die Reise.*, *…, ob das Wetter gut ist.*, *sich freuen auf*.
  A word or a short term (*es gab*, *Partizip II*, *Ich denke*) stays plain.
  So put a whole German sentence, with its end mark, in one pair of
  asterisks, and the Persian punctuation that follows it outside them
  (docs/design-direction.md, "Right to left").
- **A German word is quoted in its dictionary form**, lower case unless it
  is a noun: «*die Kinder* چند نفرند», even at the start of a Persian
  sentence. A German sentence keeps its capital: *Ich wohne in Berlin.*
- **Persian punctuation between German pieces**: «*an*، *auf* و *in*».
- **A grammar term is its German name from the glossary** (§3), with its
  Persian grammar name in brackets at the first mention: «*Dativ* (حالت
  مفعول باواسطه)», not the other way round.
- **The meaning of a vocabulary word** is plain text with no Latin letter at
  all, marked or not: it is shown as written and asked as a prompt.
  Synonyms are separated by «،»; a clarification is in brackets:
  «پسر (فرزند)».

## 6. When Persian under a review record changes

Explanations may change freely. A vocabulary word's meaning, a question's
prompt or an answer key are part of the review: changing one of them means a
new blind review of that question (`content/README.md`, "Review before
publishing"), recorded honestly.
