/**
 * Review records were once one fingerprint of the whole pool. `pnpm
 * review:migrate` turns such a record into a round per question, but only
 * where it still holds: a record of an older pool stays a record of nothing
 * that is asked now.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from 'vitest'
import { parse } from 'yaml'
import { compileContent } from '../../src/content-pipeline/index.ts'
import { migrateReviewRecords } from '../../src/content-pipeline/review.ts'
import { changeNode, fixtureContentWith, PUBLISHED } from './fixture.ts'

/** The record the fixture's published node had in the old form, written by the old command. */
const OLD_RECORD = { reviewer: 'Fixture reviewer', date: '2026-01-01', pool: '85af6dcc5459a89c' }

test('a record in the old form that still fits the pool becomes one round that covers every question', async () => {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.review = OLD_RECORD
    }),
  })

  const migrated = await migrateReviewRecords(content)

  expect(migrated).toEqual({ stillValid: ['grammar-001'], noLongerValid: [] })
  const record = parse(await readFile(path.join(content, PUBLISHED), 'utf8')).review
  expect(record).toEqual([
    {
      reviewer: 'Fixture reviewer',
      date: '2026-01-01',
      questions: expect.objectContaining({ q1: expect.any(String) }),
    },
  ])
  expect(Object.keys(record[0].questions)).toHaveLength(19)
  expect((await compileContent(content)).report).toMatchObject({ ok: true, errors: [] })
})

test('a record in the old form of a pool that has changed since stays without effect', async () => {
  const content = await fixtureContentWith({
    [PUBLISHED]: changeNode((node) => {
      node.review = OLD_RECORD
      node.questions[1].prompt = 'Du ___ in Bonn.'
    }),
  })

  const migrated = await migrateReviewRecords(content)

  expect(migrated).toEqual({ stillValid: [], noLongerValid: ['grammar-001'] })
  expect((await compileContent(content)).report.errors).toEqual([
    expect.objectContaining({ node: 'grammar-001', message: expect.stringContaining('19 questions') }),
  ])
})
