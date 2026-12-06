/**
 * The Azure voice engine: says a text in one of Azure's voices (`VOICES`,
 * engine "azure") through the REST interface of Azure's Speech service, and
 * gives back the MP3 in the format of ticket #5: mono, 48 kbit/s (Azure's
 * `audio-24khz-48kbitrate-mono-mp3`), so no ffmpeg is needed.
 *
 * The project's Speech resource is on the free tier (F0): about 500,000
 * characters a month, and about 20 requests a minute. The engine asks no
 * faster than that (one request every 3.1 s), and when Azure still answers
 * 429 it waits as long as Azure says (or a little longer each time) and asks
 * again, and gives up after a few tries. A request that takes more than half
 * a minute is given up and asked again too. A refusal of
 * the key or of the month's quota (401, 403) stops at once. Either way it
 * throws `VoiceRefused`, and `generateAudio` stops the run with every file
 * made so far kept; the next run goes on from there.
 *
 * The key and the region come from the caller (cli.ts reads them from
 * AZURE_SPEECH_KEY and AZURE_SPEECH_REGION). The key is sent in a header and
 * never put in an error, a log or a file.
 */
import { VOICES } from '../content-model/audio.ts'
import type { Synthesiser } from './generate.ts'

export interface AzureSetup {
  /** The key of the Speech resource. */
  key: string
  /** Its region, as Azure names it: "swedencentral". */
  region: string
  /** How a request is sent: `fetch`, or a stand-in in tests. */
  fetch?: (url: string, init: RequestInit) => Promise<Response>
  /** How the engine waits before it asks again: a timer, or a stand-in in tests. */
  wait?: (ms: number) => Promise<void>
  /** The time in milliseconds, to keep the requests apart: `Date.now`, or a stand-in in tests. */
  now?: () => number
  /** How long a request may take before it is given up and asked again: half a minute. */
  timeoutMs?: number
}

/** Azure refused to say a text, for good or after asking again: the run stops here. */
export class VoiceRefused extends Error {
  override name = 'VoiceRefused'
}

/** The output format of ticket #5: MP3, 48 kbit/s, mono. */
const OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3'
/** How often a text is asked for in all when Azure says to slow down or fails for a moment. */
const TRIES = 6
/** The wait before asking again when Azure does not say how long: 5 s, then twice as long each time, at most a minute. */
const FIRST_WAIT_MS = 5_000
const LONGEST_WAIT_MS = 60_000
/** The free tier's 20 requests a minute, with a little to spare. */
const GAP_MS = 3_100

export function azureVoice({
  key,
  region,
  fetch: send = fetch,
  wait = sleep,
  now = Date.now,
  timeoutMs = 30_000,
}: AzureSetup): Synthesiser {
  if (!/^[a-z0-9]+$/.test(region)) throw new Error(`The Azure region must be a name such as "swedencentral".`)
  const url = `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`
  /** When the next request may be sent. */
  let nextAt = 0
  const sendInTurn = async (request: RequestInit) => {
    const early = nextAt - now()
    if (early > 0) await wait(early)
    nextAt = now() + GAP_MS
    return send(url, { ...request, signal: AbortSignal.timeout(timeoutMs) })
  }

  return async ({ voice, text }) => {
    const said = VOICES[voice]
    if (said.engine !== 'azure') throw new Error(`The voice ${voice} is not an Azure voice.`)
    const request: RequestInit = {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': OUTPUT_FORMAT,
        'User-Agent': 'deutsch-tree-audio',
      },
      body: `<speak version='1.0' xml:lang='de-DE'><voice name='${said.name}'>${escapeXml(text)}</voice></speak>`,
    }

    let lastProblem = ''
    for (let tried = 1; tried <= TRIES; tried += 1) {
      const answer = await sendInTurn(request).catch((error: Error) => error)
      if (answer instanceof Response && answer.ok) {
        const mp3 = new Uint8Array(await answer.arrayBuffer())
        if (mp3.length === 0) throw new VoiceRefused(`Azure gave an empty recording for "${text}" (${voice}).`)
        return mp3
      }
      if (answer instanceof Response) {
        const detail = withoutKey((await answer.text().catch(() => '')).trim().slice(0, 200), key)
        lastProblem = `${answer.status} ${answer.statusText}${detail ? `: ${detail}` : ''}`.trim()
        if (!(answer.status === 429 || answer.status >= 500)) {
          throw new VoiceRefused(`Azure refused "${text}" (${voice}): ${lastProblem}${hintFor(answer.status)}`)
        }
        if (tried < TRIES) await wait(waitBefore(answer, tried))
      } else {
        lastProblem = withoutKey(answer.message, key)
        if (tried < TRIES) await wait(waitBefore(undefined, tried))
      }
    }
    throw new VoiceRefused(`Azure kept refusing "${text}" (${voice}) after ${TRIES} tries: ${lastProblem}`)
  }
}

/** As long as Azure asked for (Retry-After, in seconds), else 5 s doubled for each try before, at most a minute. */
function waitBefore(answer: Response | undefined, tried: number): number {
  const asked = Number(answer?.headers.get('Retry-After'))
  if (Number.isFinite(asked) && asked > 0) return Math.min(asked * 1000, LONGEST_WAIT_MS)
  return Math.min(FIRST_WAIT_MS * 2 ** (tried - 1), LONGEST_WAIT_MS)
}

function hintFor(status: number): string {
  if (status === 401)
    return ' (is AZURE_SPEECH_KEY the key of the Speech resource, and AZURE_SPEECH_REGION its region?)'
  if (status === 403) return ' (the free characters of this month may be used up: run again next month)'
  return ''
}

function withoutKey(text: string, key: string): string {
  return key ? text.replaceAll(key, '<key>') : text
}

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
