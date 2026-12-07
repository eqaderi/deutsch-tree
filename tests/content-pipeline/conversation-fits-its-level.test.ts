import { expect, test } from 'vitest'
import { compileContent } from '../../src/content-pipeline/index.ts'
import {
  CONVERSATION_COMING_SOON,
  changeReviewedNode,
  conversationNode,
  conversationProblemsWith,
  fixtureContentWith,
  problemsWithAnotherConversation,
} from './fixture.ts'

/**
 * A conversation is written for its level (`conversation-fits-its-level.ts`):
 * a published one has the size of its level, and its items are written in
 * three languages below B1 and in German only in B1. Each test breaks the
 * fixture's published conversation (A1, seven lines, four items), or adds a
 * conversation to another fixture chapter. The other rules of a
 * conversation are in conversation-rules.test.ts.
 */

// --- The size ---

const A1_LATER = 'nodes/conversation/conversation-fixture-later.yaml'

test('a published conversation with fewer or more lines than its level has is rejected', async () => {
  expect(await problemsWithAnotherConversation({ chapter: 'fixture-later', level: 'A1', lines: 5 })).toEqual([
    { file: A1_LATER, where: 'lines', message: 'an A1 conversation has 6 to 10 lines, this one has 5' },
  ])
  expect(await problemsWithAnotherConversation({ chapter: 'fixture-later', level: 'A1', lines: 11 })).toEqual([
    { file: A1_LATER, where: 'lines', message: 'an A1 conversation has 6 to 10 lines, this one has 11' },
  ])
  expect(await problemsWithAnotherConversation({ chapter: 'fixture-later', level: 'A1', lines: 10 })).toEqual([])
})

test('a published conversation with another number of items than its level has is rejected', async () => {
  expect(await problemsWithAnotherConversation({ chapter: 'fixture-later', level: 'A1', items: 3 })).toEqual([
    { file: A1_LATER, where: 'items', message: 'an A1 conversation has 4 items, this one has 3' },
  ])
  expect(await problemsWithAnotherConversation({ chapter: 'fixture-later', level: 'A1', items: 5 })).toEqual([
    { file: A1_LATER, where: 'items', message: 'an A1 conversation has 4 items, this one has 5' },
  ])
})

test('the size grows with the level: 10 to 14 lines and 5 items in A2, 14 to 20 lines and 6 items in B1', async () => {
  const A2 = 'nodes/conversation/conversation-fixture-nouns.yaml'
  const B1 = 'nodes/conversation/conversation-fixture-unwritten.yaml'
  expect(await problemsWithAnotherConversation({ chapter: 'fixture-nouns', level: 'A2', lines: 12, items: 5 })).toEqual(
    [],
  )
  expect(await problemsWithAnotherConversation({ chapter: 'fixture-nouns', level: 'A2', lines: 9, items: 4 })).toEqual([
    { file: A2, where: 'lines', message: 'an A2 conversation has 10 to 14 lines, this one has 9' },
    { file: A2, where: 'items', message: 'an A2 conversation has 5 items, this one has 4' },
  ])
  expect(
    await problemsWithAnotherConversation({ chapter: 'fixture-unwritten', level: 'B1', lines: 20, items: 6 }),
  ).toEqual([])
  expect(
    await problemsWithAnotherConversation({ chapter: 'fixture-unwritten', level: 'B1', lines: 21, items: 7 }),
  ).toEqual([
    { file: B1, where: 'lines', message: 'a B1 conversation has 14 to 20 lines, this one has 21' },
    { file: B1, where: 'items', message: 'a B1 conversation has 6 items, this one has 7' },
  ])
})

test('a conversation that is coming soon may still be growing: its size is not checked', async () => {
  expect(
    await problemsWithAnotherConversation({ chapter: 'fixture-later', lines: 2, items: 1, status: 'coming-soon' }),
  ).toEqual([])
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

// --- The language of an item ---

test('an item of an A1 conversation that is written in German only is rejected', async () => {
  const problems = await conversationProblemsWith((node) => {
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
