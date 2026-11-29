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

Texts written before this version of the guide (nodes not yet rewritten, and
`strings.fa.ts`) still use the old, more bookish register and the old
Persian grammar terms. They change chapter by chapter and in one pass over
the strings; do not fix them piecemeal in an unrelated change.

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
  by its name in the glossary (§3) and mark it (`[[dativ]]`), so the reader
  can open its plain explanation where it stands. Do not explain the term
  again in every node, and do not paraphrase it instead of naming it. Where
  German works like Persian, say so in one short sentence: «ساخت *Perfekt*
  شبیه «رفته‌ام» است». Where it works differently, say that plainly: «در
  *Nebensatz* فعل به آخر می‌رود، مثل فارسی». Compare only where the
  comparison really holds; a forced one misleads.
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

## 3. One name for each term: the glossary

Each grammar term has one name, used in every node and every explanation.
The one source of that name is the glossary, `content/glossary.yaml`, which
also holds the term's plain explanation in English and Persian (format:
`content/README.md`, "Terms and the glossary").

- **A term goes by its German name**, the one the learner meets in German
  books and in the exam: *Dativ*, *Perfekt*, *Partizip II*, *Modalverb*,
  *Nebensatz*. In Persian it stands in asterisks, as German does
  everywhere: `fa: "*Dativ*"`.
- **Persian keeps its own name only for the terms everyone knows from daily
  life and school**: فعل، اسم، فاعل، مفعول، مفرد، جمع. The academic Persian
  terms go, as names and in brackets: no «شناسه», «صفت مفعولی»,
  «فعل وجهی», «ادات», «متمم», «قاب جمله», «جملهٔ پیرو»، «گذشتهٔ نقلی» or
  «حالت مفعولی». An explanation may mention the old Persian name once, as a
  help for a reader who remembers it: «در فارسی به این‌ها حرف صدادار
  می‌گویند».
- **Mark the term** in a text that may hold a mark (a rule and its points,
  the reason of a mistake, the explanation of a question, an exam part's
  explanations): «*helfen* با [[dativ]] می‌آید». Where a mark is not allowed
  (a title, a chapter name, a table heading, a caption, the label of a slot),
  write the glossary's name as plain text: «*Dativ*».
- **A German name inside a Persian sentence** is used like a Persian noun:
  «با *Dativ* می‌آید», with no head word such as «حالت» before it. Add one
  only where the sentence is unclear without it. The plural takes «ها»,
  joined with a half-space: «*Modalverb*‌ها», or in a mark
  `[[modalverb]]‌ها`.
- **A term the glossary lacks is added to it first**, in the chapter that
  needs it, with its German name from the books. Its explanation:
  - is plain words a reader with no grammar background understands, in at
    most three short sentences;
  - gives one German example in asterisks;
  - compares with Persian (in `fa`) or English (in `en`) where the
    comparison really holds, and says plainly where German differs;
  - names another term in words (*Akkusativ*), never with a mark.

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
- **A German word is quoted in its dictionary form**, lower case unless it
  is a noun: «*die Kinder* چند نفرند», even at the start of a Persian
  sentence. A German sentence keeps its capital: *Ich wohne in Berlin.*
- **Persian punctuation between German pieces**: «*an*، *auf* و *in*».
- **A grammar term is its German name from the glossary** (§3), not a
  Persian term with the German in brackets: «با *Dativ* می‌آید», not
  «با حالت مفعول باواسطه (*Dativ*) می‌آید».
- **The meaning of a vocabulary word** is plain text with no Latin letter at
  all, marked or not: it is shown as written and asked as a prompt.
  Synonyms are separated by «،»; a clarification is in brackets:
  «پسر (فرزند)».

## 6. When Persian under a review record changes

Explanations may change freely. A vocabulary word's meaning, a question's
prompt or an answer key are part of the review: changing one of them means a
new blind review of that question (`content/README.md`, "Review before
publishing"), recorded honestly.
