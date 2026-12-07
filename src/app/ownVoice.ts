/**
 * The learner's own voice: one short recording of what they just said, to
 * hear beside the voice of the app. It is made with the browser's own
 * recorder and held in the page's memory only. Nothing is uploaded, nothing
 * is written to storage, and it is gone when the line it belongs to leaves
 * the screen.
 *
 * The microphone is asked for when the learner presses to record, and let
 * go as soon as the recording ends, so the browser's sign that a page
 * listens goes out between two recordings (and a phone plays loudly again).
 *
 * A browser that cannot record (`canRecord`), or a page that is not served
 * safely, offers nothing: the pages that use this work as they did.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { stopPlaying } from './PlayButton.tsx'

/** The longest recording, in milliseconds: a line is one or two sentences. Then it stops by itself. */
export const LONGEST_RECORDING = 30_000

export type OwnVoiceState =
  /** Nothing recorded yet. */
  | 'idle'
  /** The browser is asking the learner for the microphone. */
  | 'asking'
  | 'recording'
  /** A recording is there to hear: `address`. */
  | 'recorded'
  /** The learner, or the browser's settings, said no to the microphone. */
  | 'refused'
  /** There is no microphone, or the recording came out empty. */
  | 'failed'

export interface OwnVoice {
  state: OwnVoiceState
  /** Where the page plays the last recording from. It stays while a new one is made, and is gone with the component. */
  address: string | undefined
  /** Starts a recording, in place of whatever plays on the page. Call it from the learner's own press. */
  start: () => void
  /** Ends the recording that is running. */
  stop: () => void
}

/** Whether this browser, on this page, can record at all. */
export function canRecord(): boolean {
  return (
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function'
  )
}

/** A refusal: by the learner at the browser's question, or by a setting of the browser or the device. */
function isRefusal(problem: unknown): boolean {
  return problem instanceof DOMException && (problem.name === 'NotAllowedError' || problem.name === 'SecurityError')
}

export function useOwnVoice(): OwnVoice {
  const [state, setState] = useState<OwnVoiceState>('idle')
  const [address, setAddress] = useState<string | undefined>(undefined)
  /** What is running now. Ending it lets the microphone go. */
  const running = useRef<{ end: () => void; drop: () => void } | null>(null)
  const addressRef = useRef<string | undefined>(undefined)
  /** Goes up with every start, so that an answer of the browser that comes late is not taken for the newest. */
  const turn = useRef(0)

  // A line that leaves the screen takes its recording with it.
  useEffect(
    () => () => {
      turn.current += 1
      running.current?.drop()
      if (addressRef.current) URL.revokeObjectURL(addressRef.current)
    },
    [],
  )

  const start = () => {
    if (!canRecord() || state === 'asking' || state === 'recording') return
    // The microphone would record the voice of the app.
    stopPlaying()
    turn.current += 1
    const mine = turn.current
    setState('asking')
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        const release = () => {
          for (const track of stream.getTracks()) track.stop()
        }
        if (mine !== turn.current) {
          release()
          return
        }
        let recorder: MediaRecorder
        try {
          recorder = new MediaRecorder(stream)
        } catch (problem) {
          release()
          throw problem
        }
        const parts: Blob[] = []
        let dropped = false
        const longest = setTimeout(() => recorder.state !== 'inactive' && recorder.stop(), LONGEST_RECORDING)
        const finish = (next: OwnVoiceState) => {
          clearTimeout(longest)
          release()
          running.current = null
          if (!dropped) setState(next)
        }
        recorder.addEventListener('dataavailable', (event) => {
          if (event.data.size > 0) parts.push(event.data)
        })
        recorder.addEventListener('error', () => finish('failed'))
        recorder.addEventListener('stop', () => {
          if (dropped || parts.length === 0) {
            finish('failed')
            return
          }
          const recording = new Blob(parts, { type: recorder.mimeType })
          if (addressRef.current) URL.revokeObjectURL(addressRef.current)
          addressRef.current = URL.createObjectURL(recording)
          setAddress(addressRef.current)
          finish('recorded')
        })
        running.current = {
          end: () => recorder.state !== 'inactive' && recorder.stop(),
          drop: () => {
            dropped = true
            if (recorder.state !== 'inactive') recorder.stop()
            else release()
            clearTimeout(longest)
          },
        }
        try {
          recorder.start()
        } catch (problem) {
          running.current.drop()
          running.current = null
          throw problem
        }
        setState('recording')
      })
      .catch((problem: unknown) => {
        if (mine === turn.current) setState(isRefusal(problem) ? 'refused' : 'failed')
      })
  }

  const stop = useCallback(() => running.current?.end(), [])
  return { state, address, start, stop }
}
