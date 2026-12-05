import { expect, test } from 'vitest'
import { bundleFiles, compileContent } from '../../src/content-pipeline/index.ts'
import { fixtureContent, fixtureContentWith } from './fixture.ts'

const CHAPTERS = 'chapters.yaml'

/** The line of the fixture's first chapter, as its file writes it in Persian. */
const FIRST_LINE_FA = '    fa: حالا می‌توانید فعل‌های آزمایشی را با *ich* و *du* به کار ببرید.\n'

test('a chapter without its "you can now" line in one language is refused', async () => {
  const content = await fixtureContentWith({
    [CHAPTERS]: (text) => text.replace(FIRST_LINE_FA, ''),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.errors).toEqual([
    { file: CHAPTERS, where: '[0].youCanNow.fa', message: 'is missing; this text is needed in fa' },
  ])
  expect(bundle).toBeNull()
})

test('a chapter without a "you can now" line at all is refused', async () => {
  const content = await fixtureContentWith({
    [CHAPTERS]: (text) => text.replace(/ {2}youCanNow:\n(?: {4}.*\n){3}/, ''),
  })

  const { report, bundle } = await compileContent(content)

  expect(report.errors).toEqual([
    {
      file: CHAPTERS,
      where: '[0].youCanNow',
      message: 'is missing: every chapter says what the learner can do after it, in en, fa and de',
    },
  ])
  expect(bundle).toBeNull()
})

test('the lines are compiled for the progress page, by chapter, with their German marked', async () => {
  const { report, bundle } = await compileContent(fixtureContent)

  expect(report.errors).toEqual([])
  expect(bundle?.progressPage.youCanNow['fixture-basics']).toEqual({
    en: ['You can now use the fixture verbs with ', { de: 'ich' }, ' and ', { de: 'du' }, '.'],
    fa: ['حالا می‌توانید فعل‌های آزمایشی را با ', { de: 'ich' }, ' و ', { de: 'du' }, ' به کار ببرید.'],
    de: ['Du kannst jetzt die Test-Verben mit ', { de: 'ich' }, ' und ', { de: 'du' }, ' benutzen.'],
  })
  expect(Object.keys(bundle?.progressPage.youCanNow ?? {})).toEqual(bundle?.index.chapters.map(({ id }) => id))
})

test('the lines are in the file of the progress page, and the index that every page loads has none', async () => {
  const { bundle } = await compileContent(fixtureContent)
  if (!bundle) throw new Error('the fixture content must compile')

  const files = new Map(bundleFiles(bundle).map((file) => [file.path, file.json]))

  expect(JSON.parse(files.get('progress-page.json') ?? '')).toEqual(bundle.progressPage)
  expect(files.get('index.json')).not.toContain('You can now')
  expect(bundle.index.chapters[0]).toEqual({
    id: 'fixture-basics',
    level: 'A1',
    kind: 'grammar',
    title: { en: ['Fixture basics'], fa: ['مبانی آزمایشی'], de: ['Test-Grundlagen'] },
  })
})

test('the file of the progress page says how many words are in scope: the words of the vocabulary nodes', async () => {
  const { bundle } = await compileContent(fixtureContent)

  // vocabulary-fixture-home holds fourteen words, and vocabulary-fixture-family, which is coming soon, three.
  expect(bundle?.progressPage.wordsInScope).toBe(17)
})

test('a Persian line with German outside asterisks, or spelt against the style guide, is rejected', async () => {
  const unmarked = await fixtureContentWith({
    [CHAPTERS]: (text) => text.replace('را با *ich* و *du* به', 'را با ich و *du* به'),
  })
  const misspelt = await fixtureContentWith({
    [CHAPTERS]: (text) =>
      text.replace('حالا می‌توانید فعل‌های آزمایشی را با *ich*', 'حالا می توانید فعل‌های آزمایشی را با *ich*'),
  })

  expect((await compileContent(unmarked)).report.errors).toEqual([
    {
      file: CHAPTERS,
      where: '[0].youCanNow.fa',
      message: 'German outside asterisks: "ich". A Persian page shows it in the wrong order; write *ich*',
    },
  ])
  expect((await compileContent(misspelt)).report.errors).toEqual([
    { file: CHAPTERS, where: '[0].youCanNow.fa', message: expect.stringContaining('می') },
  ])
})
