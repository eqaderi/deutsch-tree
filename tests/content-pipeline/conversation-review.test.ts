import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from 'vitest'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { blindPool, type ReviewSheet, recordReview } from '../../src/content-pipeline/review.ts'
import {
  CONVERSATION,
  changeNode,
  conversationNode,
  fixtureContent,
  fixtureContentWith,
  withoutReviewRecord,
} from './fixture.ts'
import { answered } from './review-sheet.ts'

/**
 * The blind review of a conversation: the sheet holds its lines with their
 * speakers and its items without answers, as for a Hören part, and the talk
 * decides every item, so a changed line or item asks for a new review of
 * them all.
 */
const ID = 'conversation-fixture-basics'

/** What a careful reviewer answers to the fixture conversation, from its lines. Written out here, not read from the node file. */
const RIGHT = { i1: true, i2: 'Aus Bremen', i3: false, i4: false }
const BY = { reviewer: 'Second fixture reviewer', date: '2026-12-06' }

test('the review sheet of a conversation holds its lines with their speakers, and its items without answers and explanations', async () => {
  const sheet = await blindPool(fixtureContent, ID)

  expect(sheet).toMatchObject({ node: ID, level: 'A1', topic: 'Fixture conversation with a new neighbour' })
  expect(sheet.tasks).toHaveLength(1)
  const [text] = sheet.tasks?.[0]?.texts ?? []
  // Where the people are stands above the lines, as the learner reads it before listening.
  expect(text).toMatchObject({ title: 'Anna und Tom treffen sich vor ihrem Haus. Sie sind neue Nachbarn.' })
  if (!text || !('lines' in text)) throw new Error('the sheet has no lines')
  expect(text.lines).toHaveLength(7)
  expect(text.lines.slice(0, 2)).toEqual([
    { speaker: 'Anna', text: 'Hallo, ich bin Anna. Wohnst du auch hier?' },
    { speaker: 'Tom', text: 'Ja, im zweiten Stock. Ich heiße Tom.' },
  ])

  expect(sheet.questions.map((entry) => entry.id)).toEqual(['i1', 'i2', 'i3', 'i4'])
  expect(sheet.questions[0]).toEqual({
    id: 'i1',
    question: {
      task: 'conversation',
      type: 'richtig-falsch',
      prompt: {
        en: 'Anna and Tom live in the same house.',
        fa: 'آنا و تام در یک خانه زندگی می‌کنند.',
        de: 'Anna und Tom wohnen im selben Haus.',
      },
    },
    answerFormat: expect.stringContaining('according to the conversation'),
    answer: null,
    objection: null,
  })
  // The options of a choice stand in an order of their own, not as written, where the right one comes first.
  const options = optionsOn(sheet, 'i2').map((option) => (option as { de: string }).de)
  expect([...options].sort()).toEqual(['Aus Berlin', 'Aus Bremen', 'Aus Porto'])
  expect(options).not.toEqual(['Aus Bremen', 'Aus Porto', 'Aus Berlin'])

  // Nothing that gives an answer away: no explanation, no deciding line, no translation of a line, no voice.
  const text_ = JSON.stringify(sheet)
  expect(text_).not.toContain('That is tomorrow, not today')
  expect(text_).not.toContain('"line"')
  expect(text_).not.toContain('Do you live here too?')
  expect(text_).not.toContain('klaus')
})

test('the sheet of a conversation asks for an objection to any line that is not natural everyday German or is above its level', async () => {
  const sheet = await blindPool(fixtureContent, ID)

  expect(sheet.instructions).toMatch(/^This is one conversation of a German course/)
  expect(sheet.instructions).toContain('any line that is not natural everyday German or that is above level A1')
  expect(sheet.instructions).toContain('heard, not read')
})

test('a review of a conversation with no disagreement is recorded, and the conversation can then be published', async () => {
  const content = await fixtureContentWith({ [CONVERSATION]: withoutReviewRecord })
  expect((await compileContent(content)).report.errors).toEqual([
    { file: CONVERSATION, node: ID, where: 'review', message: expect.stringContaining('needs a review record') },
  ])
  const sheet = answered(await blindPool(content, ID), RIGHT)

  const result = await recordReview(content, ID, [sheet], BY)

  expect(result.disagreements).toEqual([])
  expect(Object.keys(result.record?.[0]?.questions ?? {})).toEqual(['i1', 'i2', 'i3', 'i4'])
  expect(await readFile(path.join(content, CONVERSATION), 'utf8')).toContain('reviewer: Second fixture reviewer')
  expect((await compileContent(content)).report).toMatchObject({ ok: true, errors: [] })
})

test('an item that the reviewer answers otherwise than the key is a disagreement, and nothing is recorded', async () => {
  const content = await fixtureContentWith({ [CONVERSATION]: withoutReviewRecord })
  const sheet = answered(await blindPool(content, ID), { ...RIGHT, i2: 'Aus Porto', i4: true })

  const result = await recordReview(content, ID, [sheet], BY)

  expect(result.record).toBeNull()
  expect(result.disagreements).toEqual([
    { question: 'i2', problem: 'the reviewer answered "Aus Porto", the key says "Aus Bremen"' },
    { question: 'i4', problem: 'the reviewer answered true, the key says false' },
  ])
})

test('an objection to a line is a disagreement', async () => {
  const content = await fixtureContentWith({ [CONVERSATION]: withoutReviewRecord })
  const sheet = answered(await blindPool(content, ID), RIGHT, { i1: 'Line 6 is not what a neighbour would say.' })

  const result = await recordReview(content, ID, [sheet], BY)

  expect(result.disagreements).toEqual([
    { question: 'i1', problem: 'the reviewer objects: Line 6 is not what a neighbour would say.' },
  ])
})

/** The review problem of the fixture conversation after `change`, or none. */
async function reviewProblemAfter(change: Parameters<typeof changeNode>[0]): Promise<string | undefined> {
  const content = await fixtureContentWith({ [CONVERSATION]: changeNode(change) })
  const { report } = await compileContent(content, { requireAudio: false })
  expect(report.errors.filter((problem) => problem.where !== 'review')).toEqual([])
  return report.errors[0]?.message
}

const EVERY_ITEM = '4 questions (i1, i2, i3, i4) changed after the review'

test('a changed line asks for a new review of every item: the talk decides them all', async () => {
  const problem = await reviewProblemAfter((node) => {
    node.lines[6].de = 'Sehr gern! Bis morgen, Tom.'
  })

  expect(problem).toContain(EVERY_ITEM)
  expect(problem).toContain(`pnpm review:pool ${ID} --only i1,i2,i3,i4`)
})

test('a changed item asks for a new review of every item', async () => {
  expect(
    await reviewProblemAfter((node) => {
      node.items[2].prompt.de = 'Anna wohnt im dritten Stock.'
    }),
  ).toContain(EVERY_ITEM)
  // The key of one item.
  expect(
    await reviewProblemAfter((node) => {
      node.items[3].answer = true
    }),
  ).toContain(EVERY_ITEM)
  // An option of a choice.
  expect(
    await reviewProblemAfter((node) => {
      node.items[1].options[2] = { en: 'From Bonn', fa: 'از بن', de: 'Aus Bonn' }
    }),
  ).toContain(EVERY_ITEM)
})

test('a line given to the other speaker asks for a new review', async () => {
  expect(
    await reviewProblemAfter((node) => {
      node.lines[6].speaker = 'Tom'
    }),
  ).toContain(EVERY_ITEM)
})

test('another voice for a speaker asks for no new review', async () => {
  expect(
    await reviewProblemAfter((node) => {
      // A conversation has two voices, mia and klaus: the two speakers change theirs.
      node.speakers[0].voice = 'klaus'
      node.speakers[1].voice = 'mia'
    }),
  ).toBeUndefined()
})

test('a changed translation of a line asks for no new review', async () => {
  expect(
    await reviewProblemAfter((node) => {
      node.lines[0].en = 'Hi, I am Anna. Do you live here as well?'
      node.lines[0].fa = 'سلام، من آنا هستم. تو هم همین‌جا زندگی می‌کنی؟'
    }),
  ).toBeUndefined()
})

test('a changed list of names asks for no new review', async () => {
  expect(
    await reviewProblemAfter((node) => {
      node.names = ['Bremen', 'Porto', 'Tom']
    }),
  ).toBeUndefined()
})

test('a changed meaning of a new word asks for no new review, and neither does a changed explanation or deciding line', async () => {
  expect(
    await reviewProblemAfter((node) => {
      node.newWords[0].meaning = { en: 'storey', fa: 'طبقهٔ ساختمان' }
      node.items[0].explanation.en = 'Tom answers *Ja* when Anna asks whether he lives here too.'
      node.items[0].line = 1
    }),
  ).toBeUndefined()
})

test('the items of a B1 conversation stand on the sheet in German, and its record is written the same way', async () => {
  const FILE = 'nodes/conversation/conversation-fixture-unwritten.yaml'
  const content = await fixtureContentWith({
    [FILE]: () => conversationNode({ chapter: 'fixture-unwritten', level: 'B1', lines: 14, items: 6 }),
  })

  const sheet = await blindPool(content, 'conversation-fixture-unwritten')

  expect(sheet.questions[0]?.question).toEqual({
    task: 'conversation',
    type: 'richtig-falsch',
    prompt: 'Anna sagt Satz eins.',
  })
  expect(sheet.instructions).toContain('above level B1')
  expect([...optionsOn(sheet, 'i2')].sort()).toEqual(['Anna', 'Niemand', 'Tom'])
})

/** The options of a choice as the sheet shows them. */
function optionsOn(sheet: ReviewSheet, id: string): unknown[] {
  const question = sheet.questions.find((entry) => entry.id === id)?.question
  return Array.isArray(question?.options) ? question.options : []
}

test('a conversation is reviewed whole: a sheet with only some of its items is not recorded', async () => {
  const content = await fixtureContentWith({ [CONVERSATION]: withoutReviewRecord })
  const whole = answered(await blindPool(content, ID), RIGHT)
  const part = answered(await blindPool(content, ID, ['i3']), RIGHT)

  // Every item on one sheet, and one of them answered again on a second sheet: recorded.
  expect((await recordReview(content, ID, [whole], BY)).disagreements).toEqual([])
  // The second sheet alone holds one item, so the answer on it does not stand.
  const result = await recordReview(content, ID, [whole, part], BY)

  expect(result.record).toBeNull()
  expect(result.disagreements).toEqual([
    {
      question: 'i3',
      problem: `a conversation is reviewed whole, and the sheet with this answer does not hold every item as it is now; get them all answered with "pnpm review:pool ${ID}"`,
    },
  ])
})

test('the answers of a sheet do not stand for the other items once one item has changed', async () => {
  const content = await fixtureContentWith({ [CONVERSATION]: withoutReviewRecord })
  const before = answered(await blindPool(content, ID), RIGHT)
  const changed = await fixtureContentWith({
    [CONVERSATION]: (text) =>
      withoutReviewRecord(text).replace('de: Anna wohnt im zweiten Stock.', 'de: Anna wohnt im dritten Stock.'),
  })
  // A second reviewer answers only the changed item.
  const again = answered(await blindPool(changed, ID, ['i3']), RIGHT)

  const result = await recordReview(changed, ID, [before, again], BY)

  expect(result.record).toBeNull()
  expect(result.disagreements.map(({ question }) => question)).toEqual(['i1', 'i2', 'i3', 'i4'])
  expect(result.disagreements[0]?.problem).toContain('a conversation is reviewed whole')
})
