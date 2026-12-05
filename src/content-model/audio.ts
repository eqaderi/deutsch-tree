/**
 * Audio in the content model: the voices German is spoken in, and what a
 * piece of German that the learner can hear carries in the compiled bundle.
 *
 * The voices were chosen by ear on ticket #246 (2026-12-05), from Azure's
 * MAI-Voice-2.1 voices, which replaced the Piper voices of tickets #5, #27
 * and #41 and spec #39: Mia is the female voice (in place of Piper's
 * Kerstin), Klaus the male one (in place of Thorsten), and Harper the third
 * voice of the radio discussion of three people in Hören, Teil 4 (in place
 * of Eva K). Azure's free tier says about 500,000 characters a month and
 * each choosable voice is about 306,000, so Klaus is made in the month after
 * Mia; until then the male voice is still Piper's Thorsten. The learner
 * chooses the female or the male voice for everything that one person says
 * (`CHOOSABLE_VOICES`); a dialogue keeps its speakers' voices.
 */
import { z } from 'zod'

export const VOICE_IDS = ['mia', 'thorsten', 'harper', 'klaus'] as const
/** A voice by name. A content field that names who speaks takes one of these (`voiceSchema`). */
export type VoiceId = (typeof VOICE_IDS)[number]

/** For a content field that says who speaks a line: `voice: mia`. */
export const voiceSchema = z.enum(VOICE_IDS)

/**
 * The voices a learner may choose for everything one person says (examples,
 * words, phrases, mistakes): the main voice first, then the second. The
 * choice is part of the learner's progress (`voice`). Every such piece of
 * German has a file in each of them. When Klaus's files are made, he takes
 * Thorsten's place here and in `FORMER_VOICES`.
 */
export const CHOOSABLE_VOICES = ['mia', 'thorsten'] as const
export type ChoosableVoice = (typeof CHOOSABLE_VOICES)[number]

/**
 * The main voice: the one a piece of German is filed under first, and the
 * voice of a dialogue line whose speaker the text gives no voice.
 */
export const DEFAULT_VOICE: ChoosableVoice = 'mia'

/** What a learner hears who has chosen nothing: the female voice. */
export const STARTING_VOICE: ChoosableVoice = 'mia'

/**
 * A voice a learner could choose before, and the voice of the same kind that
 * says it now: progress saved with "kerstin" (the female Piper voice before
 * ticket #246) means Mia.
 */
export const FORMER_VOICES: Readonly<Record<string, ChoosableVoice>> = { kerstin: 'mia' }

/** A voice of Azure's Speech service, asked over its REST interface (`src/audio/azure.ts`). */
export interface AzureVoice {
  engine: 'azure'
  /** The voice's name in Azure: `de-DE-Mia:MAI-Voice-2.1`. */
  name: string
}

/** A Piper voice, said on the maintainer's computer (`src/audio/piper.ts`). */
export interface PiperVoice {
  engine: 'piper'
  /** The Piper voice model, as the files `<model>.onnx` and `<model>.onnx.json` are named. */
  model: string
  /** Of a model with many speakers: the number Piper gives the one that speaks (`piper --speaker`). */
  speaker?: number
}

export type Voice = AzureVoice | PiperVoice
/** Which engine says a voice: each has its own respellings (`src/audio/pronunciations.ts`). */
export type VoiceEngine = Voice['engine']

/**
 * The voices. Mia, Harper and Klaus are Azure's MAI-Voice-2.1 voices, made
 * on the free tier (F0) of the project's Speech resource (README, "Audio").
 * Thorsten is Piper's Thorsten (medium), CC0, until Klaus replaces him.
 * Changing a voice's model or name keeps its audio keys: regenerate with
 * `--force`.
 */
export const VOICES: Readonly<Record<VoiceId, Voice>> = {
  mia: { engine: 'azure', name: 'de-DE-Mia:MAI-Voice-2.1' },
  thorsten: { engine: 'piper', model: 'de_DE-thorsten-medium' },
  harper: { engine: 'azure', name: 'de-DE-Harper:MAI-Voice-2.1' },
  klaus: { engine: 'azure', name: 'de-DE-Klaus:MAI-Voice-2.1' },
}

/**
 * One file of German: what the voice says, which voice says it, and the key
 * of the file that holds it.
 */
export interface SpokenFile {
  /** A hash of the voice and the words its engine is given, so the same words in the same voice are one file. */
  key: string
  voice: VoiceId
  /**
   * The text as it is said: numbers written as words, abbreviations in full.
   * It may differ from the text shown. Each voice's engine is given it with
   * its own respellings (`respeltFor` in `src/audio/speakable.ts`).
   */
  text: string
}

/** A line of a dialogue: said only in the voice of its speaker, whatever the learner chose. */
export interface SpokenLine extends SpokenFile {
  byVoice?: never
}

/**
 * German that one person says (an example, a word, a phrase, a mistake):
 * `key` and `voice` are those of the main voice, and `byVoice` holds the key
 * of the same text in each voice the learner may choose. A play button plays
 * the learner's choice (`keyFor`).
 */
export interface SpokenInEachVoice extends SpokenFile {
  voice: ChoosableVoice
  byVoice: Readonly<Record<ChoosableVoice, string>>
}

/**
 * German that the learner can hear. The pipeline attaches one as `audio` to
 * every piece of German that has a play button; whatever carries one is
 * generated by `pnpm audio:generate` and checked for its files.
 */
export type Spoken = SpokenLine | SpokenInEachVoice

/** The key a play button plays: of the learner's chosen voice when the learner may choose, else of the speaker's. */
export function keyFor(audio: Spoken, chosen: ChoosableVoice): string {
  return audio.byVoice?.[chosen] ?? audio.key
}

/** The folder of the audio files, inside the content folder and inside the site's `content/` folder. */
export const AUDIO_FOLDER = 'audio'

/** Where the audio of a key lives, relative to the content folder: "audio/<key>.mp3". */
export function audioFile(key: string): string {
  return `${AUDIO_FOLDER}/${key}.mp3`
}
