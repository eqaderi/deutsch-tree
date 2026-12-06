/**
 * Generates the audio of the content: `pnpm audio:generate`.
 *
 *   pnpm audio:generate                          the real content: Azure's voices, and Piper's for a Piper voice
 *   pnpm audio:generate --voices mia,harper      only these voices (the month's free characters are for them)
 *   pnpm audio:generate --content <folder> ...   another content folder
 *   pnpm audio:generate --silent                 a silent file for each item (fixture content only)
 *   pnpm audio:generate ... --redo <key>,<key>   say these items again (a slip of the voice)
 *   pnpm audio:generate ... --force              say everything again (a voice changed)
 *
 * Azure's voices (Mia, Harper, Klaus) need the key and the region of the
 * Speech resource in AZURE_SPEECH_KEY and AZURE_SPEECH_REGION (README,
 * "Audio"); neither is ever printed. A Piper voice (Thorsten) needs
 * `--piper-voices` (or PIPER_VOICES), the folder of its `.onnx` and
 * `.onnx.json` files; `--piper` (or PIPER) is the piper command and
 * `--ffmpeg` (or FFMPEG) the ffmpeg command, both the name on the PATH by
 * default. Only the engines of the voices that have something to say are
 * needed.
 *
 * What one person says is said in both voices a learner may choose; a line
 * of a dialogue in its speaker's voice only. Only what is new or changed is
 * said; a file that no content needs any more is removed. When a voice
 * engine refuses (Azure's free characters of the month are used up, or it
 * keeps asking to slow down), the run stops, keeps every file made and
 * removes nothing; run it again later and it goes on. Exits with status 1
 * when the content has errors or the run stopped.
 */
import path from 'node:path'
import { parseArgs } from 'node:util'
import { audioFile, VOICE_IDS, VOICES, type VoiceId } from '../content-model/audio.ts'
import { formatErrors } from '../content-pipeline/index.ts'
import { azureVoice } from './azure.ts'
import { generateAudio, type Synthesiser } from './generate.ts'
import { piperVoice, silentVoice } from './piper.ts'

const { values } = parseArgs({
  options: {
    content: { type: 'string', default: process.env.CONTENT_DIR ?? 'content' },
    voices: { type: 'string' },
    'piper-voices': { type: 'string', default: process.env.PIPER_VOICES },
    piper: { type: 'string', default: process.env.PIPER ?? 'piper' },
    ffmpeg: { type: 'string', default: process.env.FFMPEG ?? 'ffmpeg' },
    silent: { type: 'boolean', default: false },
    force: { type: 'boolean', default: false },
    redo: { type: 'string' },
  },
})

const voices = values.voices?.split(',').map((voice) => voice.trim())
const unknown = voices?.filter((voice) => !(VOICE_IDS as readonly string[]).includes(voice)) ?? []
if (unknown.length > 0) {
  console.error(`No such voice: ${unknown.join(', ')}. The voices are ${VOICE_IDS.join(', ')}.`)
  process.exit(1)
}
if (values.silent && path.resolve(values.content) === path.resolve('content')) {
  console.error('--silent is for fixture content; the real content is spoken by its voices.')
  process.exit(1)
}

/** Each engine is set up when it is first needed, so a run with nothing for Piper needs no Piper. */
const engines: Record<'azure' | 'piper', () => Synthesiser> = {
  azure: once(() => {
    const key = process.env.AZURE_SPEECH_KEY
    const region = process.env.AZURE_SPEECH_REGION
    if (!key || !region) {
      throw new Error('Azure needs AZURE_SPEECH_KEY and AZURE_SPEECH_REGION (README, "Audio").')
    }
    return azureVoice({ key, region })
  }),
  piper: once(() => {
    const folder = values['piper-voices']
    if (!folder) throw new Error('Name the folder of the Piper voice files: --piper-voices <folder> (or PIPER_VOICES).')
    return piperVoice({ piper: values.piper, voices: folder, ffmpeg: values.ffmpeg })
  }),
}

/** The characters given to Azure in this run: what its free tier counts. */
let azureCharacters = 0
const synthesise: Synthesiser = values.silent
  ? silentVoice
  : async (said) => {
      const { engine } = VOICES[said.voice]
      const mp3 = await engines[engine]()(said)
      if (engine === 'azure') azureCharacters += said.text.length
      return mp3
    }

const report = await generateAudio(values.content, synthesise, {
  force: values.force,
  redo: values.redo?.split(',').map((key) => key.trim()),
  voices: voices as VoiceId[] | undefined,
  onMade: (item, done, total) =>
    console.log(`${done}/${total} ${audioFile(item.key)}  ${item.voice}  ${item.node}  "${item.text}"`),
})

if (report.errors.length > 0) {
  console.log(formatErrors(report.errors))
  process.exitCode = 1
} else {
  console.log(
    `Audio: ${report.made.length} made, ${report.kept.length} unchanged, ${report.removed.length} removed (${values.content}/audio).`,
  )
  if (azureCharacters > 0) console.log(`Characters given to Azure: ${azureCharacters}.`)
  if (report.stopped) {
    console.log(`Stopped: ${report.stopped}\nEvery file made is kept; run the command again to go on.`)
    process.exitCode = 1
  }
}

function once<T>(make: () => T): () => T {
  let made: { value: T } | undefined
  return () => {
    made ??= { value: make() }
    return made.value
  }
}
