import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from 'vitest'
import { generateAudio, type Synthesiser } from '../../src/audio/generate.ts'
import {
  CONVERSATION,
  changeNode,
  changeReviewedNode,
  fixtureContentWith,
  PUBLISHED,
  VOCABULARY,
} from '../content-pipeline/fixture.ts'

/**
 * The command that generates audio, run on a copy of the fixture content
 * with a stand-in for the voice engines. The stand-in "says" a text by
 * writing its voice and its words, so a test can read back which file holds
 * what. Given `refuseAfter`, it says that many texts and then refuses, as
 * Azure does when the month's free characters are used up.
 */
function fakeVoice({ refuseAfter = Number.POSITIVE_INFINITY } = {}) {
  const said: Said[] = []
  const synthesise: Synthesiser = async (item) => {
    if (said.length >= refuseAfter) throw new Error('403 Forbidden: out of call volume quota')
    said.push(item)
    return new TextEncoder().encode(`${item.voice}: ${item.text}`)
  }
  return { said, synthesise }
}
type Said = Parameters<Synthesiser>[0]

/** A copy of the fixture content with no audio at all, as before the first run. */
async function contentWithoutAudio(edits: Record<string, (text: string) => string> = {}): Promise<string> {
  const dir = await fixtureContentWith({ ...edits, 'audio/.keep': () => 'placeholder' })
  await rm(path.join(dir, 'audio'), { recursive: true, force: true })
  return dir
}

/** Changes a file of a content folder in place, as a maintainer does between two runs. */
async function editIn(dir: string, file: string, edit: (text: string) => string) {
  const target = path.join(dir, file)
  await writeFile(target, edit(await readFile(target, 'utf8')))
}

const audioFiles = async (dir: string) => (await readdir(path.join(dir, 'audio'))).sort()
const fileText = (dir: string, key: string) => readFile(path.join(dir, 'audio', `${key}.mp3`), 'utf8')

test('the first run says every example and word of the published nodes once in each voice, and writes one file for each', async () => {
  const dir = await contentWithoutAudio()
  const { said, synthesise } = fakeVoice()

  const report = await generateAudio(dir, synthesise)

  expect(report.errors).toEqual([])
  const texts = said.map((item) => item.text)
  expect(texts).toContain('Ich wohne in Berlin.')
  expect(texts).toContain('der Tisch')
  expect(texts).toContain('Das Essen steht auf dem Tisch.')
  expect(texts).toContain('Guten Tag, Frau Test!')
  // German that stands in several places is said once in each voice.
  const voiced = said.map((item) => `${item.voice}: ${item.text}`)
  expect(new Set(voiced).size).toBe(voiced.length)
  expect(report.made).toHaveLength(said.length)
  expect(await audioFiles(dir)).toEqual(report.made.map((key) => `${key}.mp3`).sort())
  expect(await fileText(dir, '16af11d6bd373d3d')).toBe('thorsten: Ich wohne in Berlin.')
  expect(await fileText(dir, '8300469c1218c061')).toBe('mia: Ich wohne in Berlin.')
})

test('what one person says is said in both voices a learner may choose; a line of a conversation only in its speaker’s', async () => {
  const dir = await contentWithoutAudio()
  const { said, synthesise } = fakeVoice()

  await generateAudio(dir, synthesise)

  const voicesOf = (text: string) => said.filter((item) => item.text === text).map((item) => item.voice)
  expect(voicesOf('Ich wohne in Berlin.')).toEqual(['mia', 'thorsten'])
  expect(voicesOf('der Tisch')).toEqual(['mia', 'thorsten'])
  expect(voicesOf('Guten Tag!')).toEqual(['mia', 'thorsten'])
  expect(voicesOf('Hallo Jonas, schön, dich zu sehen! Wie war dein Urlaub?')).toEqual(['mia'])
  // The keys were worked out with `printf 'mia\n<text>' | shasum -a 256`.
  expect(await fileText(dir, '8300469c1218c061')).toBe('mia: Ich wohne in Berlin.')
})

test('a "coming soon" node has no page yet, so nothing of it is said, and the files of a node set back are removed', async () => {
  const dir = await contentWithoutAudio()
  await generateAudio(dir, fakeVoice().synthesise)
  const before = await audioFiles(dir)
  await editIn(
    dir,
    VOCABULARY,
    changeNode((node) => {
      node.status = 'coming-soon'
    }),
  )
  const { said, synthesise } = fakeVoice()

  const report = await generateAudio(dir, synthesise)

  expect(said).toEqual([])
  expect(report.removed).toContain('a22a5e6927988b84') // "der Tisch"
  expect(await audioFiles(dir)).toEqual(before.filter((file) => !report.removed.includes(file.replace('.mp3', ''))))
})

test('each line of a conversation is said in the voice of its speaker', async () => {
  const dir = await contentWithoutAudio()

  await generateAudio(dir, fakeVoice().synthesise)

  // The first two lines of the fixture listening part: Lena (Mia), then Jonas (Thorsten).
  expect(await fileText(dir, 'ac9b408fcdda3b12')).toBe('mia: Hallo Jonas, schön, dich zu sehen! Wie war dein Urlaub?')
  expect(await fileText(dir, '9d0cd9a15da89407')).toBe(
    'thorsten: Danke, sehr gut. Ich war zwei Wochen am Meer, in Kiel.',
  )
})

test('every line of a conversation node is said once, in the voice of its speaker: one file per line', async () => {
  const dir = await contentWithoutAudio()
  const { said, synthesise } = fakeVoice()

  await generateAudio(dir, synthesise)

  // The fixture conversation: Anna speaks in Mia's voice and Tom in Klaus's, in turn, seven lines.
  const lines = [
    'Hallo, ich bin Anna. Wohnst du auch hier?',
    'Ja, im zweiten Stock. Ich heiße Tom.',
    'Ich wohne im ersten Stock. Woher kommst du, Tom?',
    'Ich komme aus Bremen. Und du?',
    'Ich komme aus Porto. Ich lerne jetzt Deutsch.',
    'Du sprichst schon sehr gut! Trinken wir morgen einen Kaffee?',
    'Gern! Bis morgen, Tom.',
  ]
  expect(said.filter((item) => lines.includes(item.text))).toEqual(
    lines.map((text, index) => ({ voice: index % 2 === 0 ? 'mia' : 'klaus', text })),
  )
  // The keys were worked out with `printf '<voice>\n<text>' | shasum -a 256`.
  expect(await fileText(dir, '61ebdf54f60e6b28')).toBe('mia: Hallo, ich bin Anna. Wohnst du auch hier?')
  expect(await fileText(dir, '4c1c7eee447c6651')).toBe('klaus: Ja, im zweiten Stock. Ich heiße Tom.')
})

test('a changed line of a conversation gets a new file, and the old one is removed', async () => {
  const dir = await contentWithoutAudio()
  await generateAudio(dir, fakeVoice().synthesise)
  // A changed line needs a new review before anything is said; the record is brought up to date here.
  await editIn(
    dir,
    CONVERSATION,
    changeReviewedNode((node) => {
      node.lines[6].de = 'Sehr gern! Bis morgen.'
    }),
  )
  const { said, synthesise } = fakeVoice()

  const report = await generateAudio(dir, synthesise)

  expect(said).toEqual([{ voice: 'mia', text: 'Sehr gern! Bis morgen.' }])
  expect(report.removed).toEqual(['ba9031f90d49481b']) // "Gern! Bis morgen, Tom." in Mia's voice
})

test('a second run says nothing when no text changed', async () => {
  const dir = await contentWithoutAudio()
  const first = await generateAudio(dir, fakeVoice().synthesise)
  const { said, synthesise } = fakeVoice()

  const report = await generateAudio(dir, synthesise)

  expect(said).toEqual([])
  expect(report.made).toEqual([])
  expect(report.kept).toHaveLength(first.made.length)
})

test('a changed example gets new audio, its old file is removed, and nothing else is said again', async () => {
  const dir = await contentWithoutAudio()
  await generateAudio(dir, fakeVoice().synthesise)
  await editIn(
    dir,
    PUBLISHED,
    changeNode((node) => {
      node.examples[0].de = 'Ich wohne in Hamburg.'
    }),
  )
  const { said, synthesise } = fakeVoice()

  const report = await generateAudio(dir, synthesise)

  expect(said.map((item) => `${item.voice}: ${item.text}`)).toEqual([
    'mia: Ich wohne in Hamburg.',
    'thorsten: Ich wohne in Hamburg.',
  ])
  expect(report.removed).toEqual(['16af11d6bd373d3d', '8300469c1218c061'])
  expect(await audioFiles(dir)).not.toContain('16af11d6bd373d3d.mp3')
})

test('a number is said as words, and the same words with digits or in letters are one file', async () => {
  const dir = await contentWithoutAudio({
    [VOCABULARY]: changeNode((node) => {
      node.words[0].example.de = 'Der Tisch ist 85 Jahre alt.'
      node.words[1].example.de = 'Der Tisch ist fünfundachtzig Jahre alt.'
    }),
  })
  const { said, synthesise } = fakeVoice()

  await generateAudio(dir, synthesise)

  const spokenTwice = said.filter((item) => item.text.includes('Jahre alt'))
  expect(spokenTwice.map((item) => `${item.voice}: ${item.text}`)).toEqual([
    'mia: Der Tisch ist fünfundachtzig Jahre alt.',
    'thorsten: Der Tisch ist fünfundachtzig Jahre alt.',
  ])
})

test('--force says everything again, and --redo says only the files named', async () => {
  const dir = await contentWithoutAudio()
  const first = await generateAudio(dir, fakeVoice().synthesise)

  const again = fakeVoice()
  await generateAudio(dir, again.synthesise, { force: true })
  expect(again.said).toHaveLength(first.made.length)

  const one = fakeVoice()
  const report = await generateAudio(dir, one.synthesise, { redo: ['16af11d6bd373d3d'] })
  expect(one.said.map((item) => item.text)).toEqual(['Ich wohne in Berlin.'])
  expect(report.made).toEqual(['16af11d6bd373d3d'])
})

test('content with errors gets no audio, and the errors are reported', async () => {
  const dir = await contentWithoutAudio({
    [PUBLISHED]: (text) => text.replace('kind: grammar', 'kind: grammer'),
  })
  const { said, synthesise } = fakeVoice()

  const report = await generateAudio(dir, synthesise)

  expect(said).toEqual([])
  expect(report.errors).toHaveLength(1)
})

test('a word Piper misreads is respelt in what Piper is given, Azure gets the plain word, and each file is that of the words given', async () => {
  const dir = await contentWithoutAudio({
    [VOCABULARY]: changeNode((node) => {
      node.words[0].example.de = 'Ich bin wieder fit.'
    }),
  })
  const { said, synthesise } = fakeVoice()

  await generateAudio(dir, synthesise)

  expect(said.filter((item) => item.text.includes('wieder')).map((item) => `${item.voice}: ${item.text}`)).toEqual([
    'mia: Ich bin wieder fit.',
    'thorsten: Ich bin wieder fitt.',
  ])
  // The key of the words given (`printf 'thorsten\nIch bin wieder fitt.' | shasum -a 256`), so a
  // changed respelling gives the item a new file and the old one is removed.
  expect(await fileText(dir, '5c1b4f582d1d97bc')).toBe('thorsten: Ich bin wieder fitt.')
  expect(await fileText(dir, 'f6ad56fda545f724')).toBe('mia: Ich bin wieder fit.')
})

test('when the voice engine refuses, the run stops: every file made so far is kept and nothing is removed', async () => {
  const dir = await contentWithoutAudio()
  await mkdir(path.join(dir, 'audio'))
  await writeFile(path.join(dir, 'audio', '0000000000000000.mp3'), 'a file no content needs')
  const { said, synthesise } = fakeVoice({ refuseAfter: 3 })

  const report = await generateAudio(dir, synthesise)

  expect(report.stopped).toMatch(/403 Forbidden/)
  expect(report.made).toHaveLength(3)
  expect(said).toHaveLength(3)
  expect(report.removed).toEqual([])
  expect(await audioFiles(dir)).toEqual(['0000000000000000.mp3', ...report.made.map((key) => `${key}.mp3`)].sort())
})

test('a run after a stop says only what is still missing, and then removes what no content needs', async () => {
  const dir = await contentWithoutAudio()
  await mkdir(path.join(dir, 'audio'))
  await writeFile(path.join(dir, 'audio', '0000000000000000.mp3'), 'a file no content needs')
  const all = (await generateAudio(await contentWithoutAudio(), fakeVoice().synthesise)).made
  const first = await generateAudio(dir, fakeVoice({ refuseAfter: 3 }).synthesise)
  const { said, synthesise } = fakeVoice()

  const report = await generateAudio(dir, synthesise)

  expect(report.stopped).toBeUndefined()
  expect(said).toHaveLength(all.length - 3)
  expect(report.made.filter((key) => first.made.includes(key))).toEqual([])
  expect(report.kept.sort()).toEqual([...first.made].sort())
  expect(report.removed).toEqual(['0000000000000000'])
})

test('a run can be limited to some voices: the others are neither said nor counted as made', async () => {
  const dir = await contentWithoutAudio()
  const { said, synthesise } = fakeVoice()

  await generateAudio(dir, synthesise, { voices: ['mia', 'harper'] })

  expect(said.length).toBeGreaterThan(0)
  expect(new Set(said.map((item) => item.voice))).toEqual(new Set(['mia', 'harper']))
})
