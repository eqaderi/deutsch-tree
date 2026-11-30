/**
 * Builds a book zip from a learner's own exam book. Run once per book.
 *
 *   node src/pack-builder/cli.ts --exam <exams.pdf> --key <answer-key.pdf> --audio <folder> --name "<pack name>"
 *   node src/pack-builder/cli.ts --folder <pack folder>
 *
 * The first builds the book and writes it as `<out>/<id>.zip`; the second
 * writes a pack folder that is already built as the same zip. Exits with
 * status 1, and writes nothing, when the book's files do not add up.
 * docs/private-packs.md explains the options and the profile file.
 */
import { parseArgs } from 'node:util'
import { PACKS_FOLDER } from '../content-model/pack.ts'
import { buildPack, formatReport } from './index.ts'
import { readProfileFile } from './profile.ts'
import { zipPackFolder } from './write-book-zip.ts'

const USAGE = `Builds a book zip from your own exam book.

  pnpm pack:build --exam <exams.pdf> --key <answer-key.pdf> --audio <folder> --name "<pack name>"
  pnpm pack:build --folder <pack folder>

The first builds the book; the second takes a pack folder that is already
built. Both write the book as one zip, <out>/<id>.zip.

  --exam <file>      the book's exams as one PDF with a text layer (none needed with a layout)
  --key <file>       the book's answer key as a PDF with a text layer
  --audio <folder>   the folder with the book's recordings
  --name <text>      the pack's name, as the app shows it

  --profile <file>   what is special about this book (see docs/private-packs.md)
  --id <text>        the pack's id, which names the zip; default: the name in lower case with hyphens

  --folder <folder>  a pack folder that is already built, instead of the four inputs above

  --out <folder>     where the zip is written; default: ${PACKS_FOLDER}
  --replace          replace a zip that already has this name`

function usage(problem: string): never {
  console.error(`${problem}\n\n${USAGE}`)
  process.exit(2)
}

const { values } = (() => {
  try {
    return parseArgs({
      options: {
        exam: { type: 'string' },
        key: { type: 'string' },
        audio: { type: 'string' },
        name: { type: 'string' },
        profile: { type: 'string' },
        id: { type: 'string' },
        folder: { type: 'string' },
        out: { type: 'string', default: PACKS_FOLDER },
        replace: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    })
  } catch (error) {
    return usage((error as Error).message)
  }
})()

if (values.help) {
  console.log(USAGE)
  process.exit(0)
}

if (values.folder !== undefined) {
  const others = ['exam', 'key', 'audio', 'name', 'profile', 'id'] as const
  const given = others.filter((option) => values[option] !== undefined).map((option) => `--${option}`)
  if (given.length > 0) usage(`--folder takes a pack that is already built; leave out ${given.join(', ')}`)

  const { problems, zipFile } = await zipPackFolder(values.folder, { outDir: values.out, replace: values.replace })
  if (zipFile) {
    console.log(`Book zip written to ${zipFile}`)
  } else {
    console.error([`No zip was written. ${problems.length} problem(s):`, ...problems.map((p) => `  - ${p}`)].join('\n'))
    process.exitCode = 1
  }
} else {
  const { exam, key, audio, name } = values
  if (!exam || !key || !audio || !name) {
    const missing = Object.entries({ exam, key, audio, name })
      .filter(([, value]) => !value)
      .map(([option]) => `--${option}`)
    usage(`Missing: ${missing.join(', ')}`)
  }

  const profile = values.profile
    ? await readProfileFile(values.profile).catch((error: Error) =>
        usage(`The profile ${values.profile} cannot be read: ${error.message}`),
      )
    : undefined

  const { report, written } = await buildPack({
    examPdf: exam,
    answerKeyPdf: key,
    audioDir: audio,
    name,
    outDir: values.out,
    id: values.id,
    profile,
    replace: values.replace,
    zip: true,
  })

  const text = formatReport(report, written)
  if (report.ok) console.log(text)
  else console.error(text)
  process.exitCode = report.ok ? 0 : 1
}
