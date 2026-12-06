import { rm } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from 'vitest'
import { compileContent } from '../../src/content-pipeline/index.ts'
import {
  CONVERSATION,
  CONVERSATION_COMING_SOON,
  changeNode,
  changeReviewedNode,
  conversationNode,
  fixtureContentWith,
  PUBLISHED,
} from './fixture.ts'

/**
 * What the checks refuse in a conversation, one test per rule. Each breaks
 * the fixture's published conversation (seven lines, four items, Anna and
 * Tom), or adds a conversation to another fixture chapter. The review of a
 * conversation has its own file (conversation-review.test.ts).
 */
const ID = 'conversation-fixture-basics'

/** The problems of the fixture content with its published conversation changed, as place and message. */
async function problemsWith(change: Parameters<typeof changeReviewedNode>[0]) {
  const content = await fixtureContentWith({ [CONVERSATION]: changeReviewedNode(change) })
  const { report } = await compileContent(content, { requireAudio: false })
  return report.errors.map(({ where, message }) => ({ where, message }))
}

/** The problems of the fixture content with one more conversation, of `chapter`, as place and message. */
async function problemsWithAnother(options: Parameters<typeof conversationNode>[0]) {
  const file = `nodes/conversation/conversation-${options.chapter}.yaml`
  const content = await fixtureContentWith({ [file]: () => conversationNode(options) })
  const { report } = await compileContent(content, { requireAudio: false })
  return report.errors.map(({ file, where, message }) => ({ file, where, message }))
}

// --- The chapter ---

test('a conversation whose chapter does not exist is rejected', async () => {
  const problems = await problemsWithAnother({ chapter: 'fixture-nowhere', status: 'coming-soon' })

  expect(problems).toEqual([
    {
      file: 'nodes/conversation/conversation-fixture-nowhere.yaml',
      where: 'chapter',
      message: 'points nowhere: there is no chapter "fixture-nowhere" in chapters.yaml',
    },
  ])
})

test('a conversation of an exam-part chapter is rejected: the exam parts have their own tasks', async () => {
  const problems = await problemsWithAnother({ chapter: 'fixture-exam-lesen', level: 'B1', status: 'coming-soon' })

  expect(problems).toEqual([
    {
      file: 'nodes/conversation/conversation-fixture-exam-lesen.yaml',
      where: 'chapter',
      message:
        '"fixture-exam-lesen" is an exam-part chapter: only a chapter of grammar, vocabulary or phrases ends with a conversation',
    },
  ])
})

test('a conversation of another level than its chapter is rejected', async () => {
  const content = await fixtureContentWith({
    [CONVERSATION_COMING_SOON]: changeNode((node) => {
      node.level = 'B1'
    }),
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: CONVERSATION_COMING_SOON,
      node: 'conversation-fixture-set-phrases',
      where: 'level',
      message: 'is B1, but its chapter "fixture-set-phrases" is a chapter of B2',
    },
  ])
})

test('a conversation of a chapter of grammar, of vocabulary and of phrases is accepted', async () => {
  // The fixture has one in a grammar chapter and one in a phrases chapter; this one ends the vocabulary chapter.
  expect(await problemsWithAnother({ chapter: 'fixture-words' })).toEqual([])
})

test('the id of a conversation is made from its chapter’s', async () => {
  const content = await fixtureContentWith({
    'nodes/conversation/conversation-neighbours.yaml': () =>
      conversationNode({ chapter: 'fixture-words', status: 'coming-soon' }).replace(
        'id: conversation-fixture-words',
        'id: conversation-neighbours',
      ),
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: 'nodes/conversation/conversation-neighbours.yaml',
      node: 'conversation-neighbours',
      where: 'id',
      message: 'the id of the conversation of the chapter "fixture-words" is "conversation-fixture-words"',
    },
  ])
})

test('a second conversation of a chapter is rejected: it has the id of the first', async () => {
  const content = await fixtureContentWith({
    [`nodes/second/${ID}.yaml`]: () => conversationNode({ chapter: 'fixture-basics', status: 'coming-soon' }),
  })

  const { report } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: `nodes/second/${ID}.yaml`,
      node: ID,
      where: 'id',
      message: `duplicated node id: "${ID}" is also the id of ${CONVERSATION}`,
    },
  ])
})

test('a conversation has no order and no prerequisites of its own: it is the last node of its chapter', async () => {
  const problems = await problemsWith((node) => {
    node.order = 1
    node.prerequisites = ['grammar-001']
  })

  expect(problems).toEqual([
    { where: 'order', message: 'a conversation has no order: it is the last node of its chapter' },
    { where: 'prerequisites', message: 'a conversation has no prerequisites of its own: it builds on its chapter' },
  ])
})

// --- The speakers ---

test('a conversation with three speakers is rejected', async () => {
  const problems = await problemsWith((node) => {
    node.speakers.push({ name: 'Frau Keller', voice: 'harper' })
    node.lines[6].speaker = 'Frau Keller'
  })

  expect(problems).toEqual([{ where: 'speakers', message: 'a conversation has exactly 2 speakers, this one has 3' }])
})

test('a conversation with one speaker is rejected', async () => {
  const problems = await problemsWith((node) => {
    node.speakers.pop()
    for (const line of node.lines) line.speaker = 'Anna'
  })

  expect(problems).toEqual([{ where: 'speakers', message: 'a conversation has exactly 2 speakers, this one has 1' }])
})

test('two speakers in one voice are rejected: the learner could not tell them apart', async () => {
  const problems = await problemsWith((node) => {
    node.speakers[1].voice = 'mia'
  })

  expect(problems).toEqual([
    {
      where: 'speakers[1].voice',
      message: 'is also the voice of Anna: the two speakers of a conversation are told apart by their voices',
    },
  ])
})

test('a voice other than mia and klaus is rejected: a conversation is spoken in these two', async () => {
  const problems = await problemsWith((node) => {
    // The fixture's Tom speaks in klaus. Thorsten is a voice of the content, but of no conversation.
    node.speakers[1].voice = 'thorsten'
  })

  expect(problems).toEqual([
    {
      where: 'speakers[1].voice',
      message: '"thorsten" is no voice of a conversation: its two speakers speak in mia and klaus, one each',
    },
  ])
})

test('a speaker who says nothing is rejected', async () => {
  const problems = await problemsWith((node) => {
    for (const line of node.lines) line.speaker = 'Anna'
  })

  expect(problems).toEqual([{ where: 'speakers[1]', message: 'Tom says nothing: no line names this speaker' }])
})

// --- The lines ---

test('a line with no speaker is rejected', async () => {
  const problems = await problemsWith((node) => {
    delete node.lines[2].speaker
  })

  expect(problems).toEqual([{ where: 'lines[2].speaker', message: 'is missing: a line names the speaker who says it' }])
})

test('a line of somebody who is not a speaker of the conversation is rejected', async () => {
  const problems = await problemsWith((node) => {
    node.lines[2].speaker = 'Anne'
  })

  expect(problems).toEqual([
    {
      where: 'lines[2].speaker',
      message: '"Anne" is not a speaker of this conversation; its speakers are Anna, Tom',
    },
  ])
})

test('a line with a translation missing is rejected', async () => {
  const problems = await problemsWith((node) => {
    delete node.lines[0].fa
    delete node.lines[3].en
  })

  expect(problems).toEqual([
    { where: 'lines[0].fa', message: 'is missing; this text is needed in fa' },
    { where: 'lines[3].en', message: 'is missing; this text is needed in en' },
  ])
})

// --- The size by level ---

const A1_LATER = 'nodes/conversation/conversation-fixture-later.yaml'

test('a published conversation with fewer or more lines than its level has is rejected', async () => {
  expect(await problemsWithAnother({ chapter: 'fixture-later', level: 'A1', lines: 5 })).toEqual([
    { file: A1_LATER, where: 'lines', message: 'an A1 conversation has 6 to 10 lines, this one has 5' },
  ])
  expect(await problemsWithAnother({ chapter: 'fixture-later', level: 'A1', lines: 11 })).toEqual([
    { file: A1_LATER, where: 'lines', message: 'an A1 conversation has 6 to 10 lines, this one has 11' },
  ])
  expect(await problemsWithAnother({ chapter: 'fixture-later', level: 'A1', lines: 10 })).toEqual([])
})

test('a published conversation with another number of items than its level has is rejected', async () => {
  expect(await problemsWithAnother({ chapter: 'fixture-later', level: 'A1', items: 3 })).toEqual([
    { file: A1_LATER, where: 'items', message: 'an A1 conversation has 4 items, this one has 3' },
  ])
  expect(await problemsWithAnother({ chapter: 'fixture-later', level: 'A1', items: 5 })).toEqual([
    { file: A1_LATER, where: 'items', message: 'an A1 conversation has 4 items, this one has 5' },
  ])
})

test('the size grows with the level: 10 to 14 lines and 5 items in A2, 14 to 20 lines and 6 items in B1', async () => {
  const A2 = 'nodes/conversation/conversation-fixture-nouns.yaml'
  const B1 = 'nodes/conversation/conversation-fixture-unwritten.yaml'
  expect(await problemsWithAnother({ chapter: 'fixture-nouns', level: 'A2', lines: 12, items: 5 })).toEqual([])
  expect(await problemsWithAnother({ chapter: 'fixture-nouns', level: 'A2', lines: 9, items: 4 })).toEqual([
    { file: A2, where: 'lines', message: 'an A2 conversation has 10 to 14 lines, this one has 9' },
    { file: A2, where: 'items', message: 'an A2 conversation has 5 items, this one has 4' },
  ])
  expect(await problemsWithAnother({ chapter: 'fixture-unwritten', level: 'B1', lines: 20, items: 6 })).toEqual([])
  expect(await problemsWithAnother({ chapter: 'fixture-unwritten', level: 'B1', lines: 21, items: 7 })).toEqual([
    { file: B1, where: 'lines', message: 'a B1 conversation has 14 to 20 lines, this one has 21' },
    { file: B1, where: 'items', message: 'a B1 conversation has 6 items, this one has 7' },
  ])
})

test('a conversation that is coming soon may still be growing: its size is not checked', async () => {
  expect(await problemsWithAnother({ chapter: 'fixture-later', lines: 2, items: 1, status: 'coming-soon' })).toEqual([])
})

test('a conversation of a level that has no conversations cannot be published', async () => {
  const content = await fixtureContentWith({
    [CONVERSATION_COMING_SOON]: () => conversationNode({ chapter: 'fixture-set-phrases', level: 'B2' }),
  })

  const { report } = await compileContent(content, { requireAudio: false })

  expect(report.errors.map(({ where, message }) => ({ where, message }))).toEqual([
    {
      where: 'status',
      message: 'a conversation of level B2 cannot be published: conversations are written for A1, A2 and B1',
    },
  ])
})

// --- The items ---

test('an item of a choice whose answer is none of its options has no right answer', async () => {
  const problems = await problemsWith((node) => {
    node.items[1].answer = 'Aus Hamburg'
  })

  expect(problems).toEqual([
    { where: 'items[1].answer', message: 'no correct answer: "Aus Hamburg" is not one of the options' },
  ])
})

test('an item of a choice whose answer stands twice among its options has two right answers', async () => {
  const problems = await problemsWith((node) => {
    node.items[1].options[2] = { en: 'From Bremen in the north', fa: 'از برمن در شمال', de: 'Aus Bremen' }
  })

  expect(problems).toEqual([
    { where: 'items[1].answer', message: '2 correct answers: "Aus Bremen" is in the options 2 times' },
  ])
})

test('a statement with two answers, or with none, is rejected', async () => {
  expect(
    await problemsWith((node) => {
      node.items[0].answer = [true, false]
    }),
  ).toEqual([{ where: 'items[0].answer', message: '2 correct answers: a richtig-falsch question has exactly one' }])
  expect(
    await problemsWith((node) => {
      delete node.items[0].answer
    }),
  ).toEqual([{ where: 'items[0].answer', message: 'no correct answer: the question states none' }])
})

test('a choice with another number of options than three is rejected', async () => {
  const problems = await problemsWith((node) => {
    node.items[1].options.pop()
  })

  expect(problems).toEqual([{ where: 'items[1].options', message: 'a choice of a conversation has exactly 3 options' }])
})

test('an item whose deciding line does not exist is rejected', async () => {
  expect(
    await problemsWith((node) => {
      node.items[3].line = 8
    }),
  ).toEqual([{ where: 'items[3].line', message: 'there is no line 8: the conversation has 7 lines' }])
  expect(
    await problemsWith((node) => {
      delete node.items[3].line
    }),
  ).toEqual([{ where: 'items[3].line', message: 'is missing: an item names the line that decides it, by its number' }])
})

test('an item of an A1 conversation that is written in German only is rejected', async () => {
  const problems = await problemsWith((node) => {
    node.items[0].prompt = 'Anna und Tom wohnen im selben Haus.'
    node.items[1].options[1] = 'Aus Porto'
  })

  expect(problems).toEqual([
    {
      where: 'items[0].prompt',
      message: 'is German only: an item of an A1 conversation is written in en, fa and de',
    },
    {
      where: 'items[1].options[1]',
      message: 'is German only: an item of an A1 conversation is written in en, fa and de',
    },
  ])
})

test('an item of a B1 conversation that is written in three languages is rejected: it is German only, as in the exam', async () => {
  const file = 'nodes/conversation/conversation-fixture-unwritten.yaml'
  const content = await fixtureContentWith({
    [file]: () => conversationNode({ chapter: 'fixture-unwritten', level: 'B1', lines: 14, items: 6 }),
  })
  const changed = await fixtureContentWith({
    [file]: () =>
      changeReviewedNode((node) => {
        node.items[0].prompt = { en: 'Anna says it.', fa: 'آنا این را می‌گوید.', de: 'Anna sagt es.' }
      })(conversationNode({ chapter: 'fixture-unwritten', level: 'B1', lines: 14, items: 6 })),
  })

  expect((await compileContent(content, { requireAudio: false })).report.errors).toEqual([])
  const { report } = await compileContent(changed, { requireAudio: false })
  expect(report.errors.map(({ where, message }) => ({ where, message }))).toEqual([
    {
      where: 'items[0].prompt',
      message: 'is written in three languages: an item of a B1 conversation is German only, as in the exam',
    },
  ])
})

test('an item with a text that lacks a language is rejected', async () => {
  const problems = await problemsWith((node) => {
    delete node.items[2].prompt.fa
    delete node.items[2].explanation.de
  })

  expect(problems).toEqual([
    {
      where: 'items[2].prompt',
      message: 'is a text of an item: German alone (B1), or the same in en, fa and de (A1 and A2)',
    },
    { where: 'items[2].explanation.de', message: 'is missing; this text is needed in de' },
  ])
})

test('two items of a conversation with the same id are rejected', async () => {
  const problems = await problemsWith((node) => {
    node.items[3].id = 'i1'
  })

  expect(problems).toEqual([{ where: 'items[3].id', message: 'duplicated item id: "i1" is also the id of items[0]' }])
})

// --- The new words ---

test('a new word that stands in no line is rejected', async () => {
  const problems = await problemsWith((node) => {
    node.newWords[0].word = 'Zimmer'
  })

  expect(problems).toEqual([
    {
      where: 'newWords[0].word',
      message:
        '"Zimmer" stands in no line: a new word is a word that the conversation uses, written as it stands there',
    },
  ])
})

test('more than six new words are rejected', async () => {
  const problems = await problemsWith((node) => {
    for (const word of ['Kaffee', 'gern', 'jetzt', 'schon', 'hier']) {
      node.newWords.push({ word, meaning: { en: 'a word', fa: 'یک کلمه' }, definition: 'ein Wort' })
    }
  })

  expect(problems).toEqual([{ where: 'newWords', message: 'a conversation gives at most 6 new words' }])
})

test('a new word needs its meaning in English and Persian and its definition in simple German', async () => {
  const missing = await problemsWith((node) => {
    delete node.newWords[0].meaning.fa
    delete node.newWords[1].definition
  })
  const circular = await problemsWith((node) => {
    node.newWords[0].definition = 'ein Stock in einem Haus'
  })

  expect(missing).toEqual([
    { where: 'newWords[0].meaning.fa', message: 'is missing; this text is needed in fa' },
    { where: 'newWords[1].definition', message: 'Invalid input: expected string, received undefined' },
  ])
  expect(circular).toEqual([
    {
      where: 'newWords[0].definition',
      message: 'uses the word "Stock" itself; the definition says what the word means to a learner who reads in German',
    },
  ])
})

// --- A published conversation ---

test('a published conversation without its lines, its items, its speakers or its setting is rejected', async () => {
  const content = await fixtureContentWith({
    [CONVERSATION_COMING_SOON]: changeNode((node) => {
      node.status = 'published'
    }),
  })

  const { report } = await compileContent(content)

  expect(report.errors.map(({ where, message }) => ({ where, message }))).toEqual([
    { where: 'setting', message: 'is required for a published node' },
    { where: 'speakers', message: 'is required for a published node' },
    { where: 'lines', message: 'is required for a published node' },
    { where: 'items', message: 'is required for a published node' },
  ])
})

test('a published conversation with a recording missing is rejected, and the file is named', async () => {
  const content = await fixtureContentWith({})
  // Tom's first line, in Klaus's voice.
  await rm(path.join(content, 'audio', '4c1c7eee447c6651.mp3'))

  const { report, bundle } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: CONVERSATION,
      node: ID,
      where: 'lines[1]',
      message:
        'has no audio for "Ja, im zweiten Stock. Ich heiße Tom." in the voice klaus (audio/4c1c7eee447c6651.mp3): run pnpm audio:generate',
    },
  ])
  expect(bundle).toBeNull()
})

test('a line with a number that the voice would misread is rejected, as in a listening text', async () => {
  const content = await fixtureContentWith({
    [CONVERSATION]: changeReviewedNode((node) => {
      node.lines[4].de = 'Ich komme aus Porto. Ich lerne seit 3.5.2025 Deutsch.'
    }),
  })

  const { report } = await compileContent(content, { requireAudio: false })

  expect(report.errors.map(({ where, message }) => ({ where, message }))).toEqual([
    {
      where: 'lines[4]',
      message: 'holds a number that the voice would misread ("3.5.2025"): write it in words',
    },
  ])
})

// --- The Persian ---

test('German outside asterisks in the Persian of a conversation is rejected', async () => {
  const problems = await problemsWith((node) => {
    node.setting.fa = 'آنا و Tom جلوی خانه‌شان همدیگر را می‌بینند.'
    node.items[0].prompt.fa = 'آنا و Tom در یک خانه زندگی می‌کنند.'
    node.items[1].options[0].fa = 'از Bremen'
    node.items[2].explanation.fa = 'آنا می‌گوید Ich wohne im ersten Stock.'
  })

  const unmarked = (german: string) =>
    `German outside asterisks: "${german}". A Persian page shows it in the wrong order; write *${german}*`
  expect(problems).toEqual([
    { where: 'setting.fa', message: unmarked('Tom') },
    { where: 'items[0].prompt.fa', message: unmarked('Tom') },
    { where: 'items[1].options[0].fa', message: unmarked('Bremen') },
    { where: 'items[2].explanation.fa', message: unmarked('Ich') },
  ])
})

test('the Persian of a line and of a new word is plain text: a Latin letter in it is rejected', async () => {
  const problems = await problemsWith((node) => {
    node.lines[3].fa = 'من اهل *Bremen* هستم. تو چطور؟'
    node.newWords[0].meaning.fa = 'طبقه (Stock)'
  })

  expect(problems).toEqual([
    {
      where: 'lines[3].fa',
      message:
        'Latin letters in the translation of a line: "Bremen". A translation is plain text, shown as it is written, so German in it reads in the wrong order on a Persian page; write the translation in Persian only',
    },
    {
      where: 'newWords[0].meaning.fa',
      message:
        'Latin letters in a meaning: "Stock". A meaning is plain text, shown as it is written, so German in it reads in the wrong order on a Persian page; write the meaning in Persian only',
    },
  ])
})

test('Persian of a conversation that is spelt against the style guide is rejected', async () => {
  const problems = await problemsWith((node) => {
    // An Arabic ي in place of the Persian ی, and a space after «می».
    node.lines[0].fa = 'سلام، من آنا هستم. تو هم این‌جا زندگي می‌کنی؟'
    node.items[3].prompt.fa = 'تام می خواهد امروز با آنا قهوه بخورد.'
  })

  expect(problems.map(({ where }) => where)).toEqual(['items[3].prompt.fa', 'lines[0].fa'])
  expect(problems[1]?.message).toContain('ي')
})

// --- Explanations ---

test('the explanation of an item may mark a term in English and Persian, and is kept to three sentences', async () => {
  const marked = await fixtureContentWith({
    [CONVERSATION]: changeNode((node) => {
      node.items[0].explanation.en = 'Tom answers *Ja*: this is a [[umlaut]].'
    }),
  })
  const long = await problemsWith((node) => {
    node.items[0].explanation.en = 'One. Two. Three. Four.'
  })
  const inAPrompt = await problemsWith((node) => {
    node.items[0].prompt.en = 'Anna and Tom live in the same [[umlaut]].'
  })

  const { report } = await compileContent(marked, { requireAudio: false })
  expect(report.errors.map(({ where }) => where)).not.toContain('items[0].explanation.en')
  expect(long).toEqual([
    {
      where: 'items[0].explanation.en',
      message: expect.stringContaining('4 sentences in one paragraph'),
    },
  ])
  expect(inAPrompt).toEqual([
    { where: 'items[0].prompt.en', message: expect.stringContaining('a term mark is allowed only in') },
  ])
})

// --- The keys ---

test('a key that the schema does not know is rejected, in the conversation, in a line and in an item', async () => {
  const problems = await problemsWith((node) => {
    node.place = 'vor dem Haus'
    node.lines[0].note = 'slowly'
    node.items[0].hint = 'the second line'
  })

  expect(problems).toEqual([
    { where: 'lines[0]', message: 'Unrecognized key: "note"' },
    { where: 'items[0]', message: 'Unrecognized key: "hint"' },
    { where: undefined, message: 'Unrecognized key: "place"' },
  ])
})

test('the sections of a conversation in a node of another kind are rejected', async () => {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.setting = { en: 'At home.', fa: 'در خانه.', de: 'Zu Hause.' }
      node.names = ['Bremen']
    }),
  })

  const { report } = await compileContent(content)

  expect(report.errors.map(({ where, message }) => ({ where, message }))).toEqual([
    { where: 'setting', message: 'only a conversation node has this' },
    { where: 'names', message: 'only a conversation node has this' },
  ])
})
