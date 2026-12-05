import { expect, test } from 'vitest'
import { azureVoice, VoiceRefused } from '../../src/audio/azure.ts'

/**
 * The Azure voice engine with a stand-in for Azure: no request leaves the
 * machine. The stand-in answers each request with the next of `answers` and
 * keeps what it was asked, so a test reads back the voice, the text and the
 * headers that Azure would have got.
 */
const KEY = 'test-key-0123456789'

interface Answer {
  status: number
  body?: string
  headers?: Record<string, string>
}

function standIn(answers: Answer[]) {
  const asked: { url: string; headers: Record<string, string>; body: string }[] = []
  const waited: number[] = []
  // A clock that moves only when the engine waits: requests take no time.
  let clock = 1_000_000
  const engine = azureVoice({
    key: KEY,
    region: 'swedencentral',
    fetch: async (url, init) => {
      asked.push({
        url: String(url),
        headers: Object.fromEntries(new Headers(init?.headers).entries()),
        body: String(init?.body),
      })
      const answer = answers.shift() ?? { status: 200, body: 'mp3' }
      return new Response(answer.body ?? (answer.status === 200 ? 'mp3' : ''), {
        status: answer.status,
        headers: answer.headers,
      })
    },
    wait: async (ms) => {
      waited.push(ms)
      clock += ms
    },
    now: () => clock,
  })
  return { engine, asked, waited }
}

test('a text is asked of Azure in the voice that says it, as mono MP3 at 48 kbit/s, and the MP3 comes back', async () => {
  const { engine, asked } = standIn([{ status: 200, body: 'the mp3 bytes' }])

  const mp3 = await engine({ voice: 'mia', text: 'Ich wohne in Berlin.' })

  expect(new TextDecoder().decode(mp3)).toBe('the mp3 bytes')
  expect(asked).toHaveLength(1)
  const [request] = asked
  expect(request?.url).toBe('https://swedencentral.tts.speech.microsoft.com/cognitiveservices/v1')
  expect(request?.headers['ocp-apim-subscription-key']).toBe(KEY)
  expect(request?.headers['content-type']).toBe('application/ssml+xml')
  expect(request?.headers['x-microsoft-outputformat']).toBe('audio-24khz-48kbitrate-mono-mp3')
  expect(request?.body).toContain("<voice name='de-DE-Mia:MAI-Voice-2.1'>Ich wohne in Berlin.</voice>")
  expect(request?.body).toContain("xml:lang='de-DE'")
})

test('each Azure voice is asked by its own name', async () => {
  const { engine, asked } = standIn([])

  await engine({ voice: 'klaus', text: 'Guten Tag!' })
  await engine({ voice: 'harper', text: 'Guten Tag!' })

  expect(asked.map((request) => request.body.match(/name='([^']+)'/)?.[1])).toEqual([
    'de-DE-Klaus:MAI-Voice-2.1',
    'de-DE-Harper:MAI-Voice-2.1',
  ])
})

test('the text is escaped for SSML, so a quotation or an ampersand is said and not read as markup', async () => {
  const { engine, asked } = standIn([])

  await engine({ voice: 'mia', text: "Er sagt: „Tom & Lisa“ <kommen> 'heute'." })

  expect(asked[0]?.body).toContain('Er sagt: „Tom &amp; Lisa“ &lt;kommen&gt; &apos;heute&apos;.')
})

test('when Azure asks to slow down, the engine waits as long as it was told and asks again', async () => {
  const { engine, asked, waited } = standIn([
    { status: 429, headers: { 'Retry-After': '7' } },
    { status: 429 },
    { status: 200, body: 'mp3' },
  ])

  const mp3 = await engine({ voice: 'mia', text: 'Hallo!' })

  expect(new TextDecoder().decode(mp3)).toBe('mp3')
  expect(asked).toHaveLength(3)
  expect(waited[0]).toBe(7000)
  expect(waited[1]).toBeGreaterThan(0)
})

test('texts are asked one after the other no faster than the free tier allows, about 20 a minute', async () => {
  const { engine, asked, waited } = standIn([])

  for (const text of ['Eins.', 'Zwei.', 'Drei.']) await engine({ voice: 'mia', text })

  expect(asked).toHaveLength(3)
  expect(waited).toHaveLength(2)
  for (const ms of waited) expect(ms).toBeGreaterThanOrEqual(60_000 / 20)
})

test('a request that hangs is given up after half a minute and asked again', async () => {
  let tries = 0
  const engine = azureVoice({
    key: KEY,
    region: 'swedencentral',
    fetch: (_url, init) => {
      tries += 1
      if (tries > 1) return Promise.resolve(new Response('mp3'))
      // Never answers; only the engine's time limit ends it.
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('timed out')))
      })
    },
    wait: async () => {},
    timeoutMs: 20,
  })

  const mp3 = await engine({ voice: 'mia', text: 'Hallo!' })

  expect(new TextDecoder().decode(mp3)).toBe('mp3')
  expect(tries).toBe(2)
})

test('when Azure keeps asking to slow down, the engine gives up and says so', async () => {
  const { engine, asked } = standIn(Array.from({ length: 50 }, () => ({ status: 429 })))

  await expect(engine({ voice: 'mia', text: 'Hallo!' })).rejects.toThrow(VoiceRefused)
  expect(asked.length).toBeGreaterThan(1)
  expect(asked.length).toBeLessThan(50)
})

test('a refusal for the free quota or the key stops at once, without asking again', async () => {
  for (const status of [401, 403]) {
    const { engine, asked } = standIn([{ status, body: 'Out of call volume quota' }])

    await expect(engine({ voice: 'mia', text: 'Hallo!' })).rejects.toThrow(VoiceRefused)
    expect(asked).toHaveLength(1)
  }
})

test('a refusal names the status and never holds the key', async () => {
  const { engine } = standIn([{ status: 403, body: `quota used up for ${KEY}` }])

  const error = await engine({ voice: 'mia', text: 'Hallo!' }).catch((caught: Error) => caught)

  expect(String(error)).toContain('403')
  expect(String(error)).not.toContain(KEY)
})

test('an empty answer is no recording', async () => {
  const { engine } = standIn([{ status: 200, body: '' }])

  await expect(engine({ voice: 'mia', text: 'Hallo!' })).rejects.toThrow(VoiceRefused)
})

test('a voice that Piper says is not asked of Azure', async () => {
  const { engine, asked } = standIn([])

  await expect(engine({ voice: 'thorsten', text: 'Hallo!' })).rejects.toThrow(/thorsten/)
  expect(asked).toEqual([])
})

test('a region that is not a plain name is refused before anything is asked', () => {
  expect(() => azureVoice({ key: KEY, region: 'evil.example.com/x' })).toThrow(/region/)
})
