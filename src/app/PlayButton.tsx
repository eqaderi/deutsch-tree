/**
 * The play buttons of German. They play the stored audio files
 * (`content/audio/<key>.mp3`), never the browser's own speech, so the voice
 * is the same on every device. Nothing is downloaded until the learner
 * presses one, and one piece plays at a time on the whole page.
 *
 * `PlayButton` takes the `audio` that the content pipeline attached to a
 * piece of German (`Spoken`): an example, a word, a line of a conversation.
 * What one person says plays in the voice the learner chose (`voice` in the
 * progress, `VoiceSwitch.tsx`); a line of a conversation in its speaker's.
 * `PlayRecording` plays the lines of a heard text one after the other, each
 * in its speaker's voice, as the recording of a listening task.
 * A listening question, where the German is heard and not shown, has the
 * same `PlayButton` with the word on it (`worded`).
 *
 * Everything plays at the speed of its recording, unless the page gives
 * another one (`PlaybackSpeed`): the page of a conversation, set to slower.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { audioFile, keyFor, type Spoken } from '../content-model/audio.ts'
import type { HeardExample, HeardLine } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { German } from './German.tsx'
import { useProgress } from './progress.ts'

type State = 'idle' | 'playing' | 'failed'

/** The silence between two lines of a recording, in milliseconds, so that one speaker does not run into the next. */
const PAUSE_BETWEEN_LINES = 350

/** The one sound playing on the page, so that pressing another button stops it. */
let playing: { stop: () => void } | null = null

/** Stops whatever plays on the page. A recording of the learner's voice starts in silence (`ownVoice.ts`). */
export function stopPlaying(): void {
  playing?.stop()
}

/**
 * What the learner recorded of their own voice (`ownVoice.ts`): no file of
 * the content, but an address in the page's memory. It plays like every
 * other piece, one sound at a time.
 */
export interface OwnRecording {
  address: string
}

/** What a sound can play: German of the content, or the learner's own recording. */
export type Playable = Spoken | OwnRecording

/**
 * The speed at which the play buttons under it play, as a part of the speed
 * of the recordings: 1 everywhere, unless a page says otherwise. The page of
 * a conversation does, for its slower switch (`conversationSpeed.ts`).
 */
export const PlaybackSpeed = createContext(1)

/** Sets the speed of a sound. The pitch is kept, so a slower voice is still the same voice. */
function playAt(sound: HTMLAudioElement, speed: number): void {
  // A new file starts at the default speed of its element, so both are set.
  sound.defaultPlaybackRate = speed
  sound.playbackRate = speed
  sound.preservesPitch = true
}

/** A sound that a component plays: whether it plays now, and how to start and stop it. */
export interface Sound {
  state: State
  /**
   * Where the sound stands among the pieces it was given, counted from 0:
   * the piece that plays now, or the one it was stopped in. Undefined before
   * the first piece has started and after the last one has ended.
   */
  place: number | undefined
  /**
   * Plays the pieces one after the other, in place of whatever plays on the
   * page: all of them, or those from the place `from` on.
   */
  play: (pieces: readonly Playable[], from?: number) => void
  /** Stops it. The same function on every render. */
  stop: () => void
  /** How long the piece that plays now has played, in seconds of its recording. 0 while nothing plays. */
  elapsed: () => number
}

/**
 * Plays pieces of German one after the other, in one audio element (a phone
 * lets a page that the learner touched once play the next file in it).
 *
 * A page that plays by itself what the learner did not press (the partner's
 * line in the speak step of a conversation) calls `play` from the handler of
 * the learner's own press, so that a phone lets it play.
 */
export function useSound(): Sound {
  const [state, setState] = useState<State>('idle')
  const [place, setPlace] = useState<number | undefined>(undefined)
  const { voice } = useProgress()
  const stopRef = useRef<(() => void) | null>(null)

  // A page that is left stops what it plays.
  useEffect(() => () => stopRef.current?.(), [])

  // The speed of the page. A sound that plays while it changes takes the new speed at once.
  const speed = useContext(PlaybackSpeed)
  const speedRef = useRef(speed)
  const soundRef = useRef<HTMLAudioElement | null>(null)
  useEffect(() => {
    speedRef.current = speed
    if (soundRef.current) playAt(soundRef.current, speed)
  }, [speed])

  const play = (pieces: readonly Playable[], from = 0) => {
    playing?.stop()
    const sound = new Audio()
    let pause: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const self = {
      stop: () => {
        stopped = true
        clearTimeout(pause)
        sound.pause()
        if (playing === self) playing = null
        stopRef.current = null
        if (soundRef.current === sound) soundRef.current = null
        setState((current) => (current === 'playing' ? 'idle' : current))
      },
    }
    // Stopping a file that is still loading makes it fail; that is no failure to show.
    const fail = () => {
      if (stopped) return
      self.stop()
      setState('failed')
    }
    const playPiece = (index: number) => {
      const piece = pieces[index]
      if (!piece) {
        self.stop()
        return
      }
      setPlace(index)
      sound.src =
        'address' in piece
          ? piece.address
          : new URL(`content/${audioFile(keyFor(piece, voice))}`, document.baseURI).href
      playAt(sound, speedRef.current)
      sound.play().catch(fail)
    }
    let at = from
    sound.addEventListener('ended', () => {
      at += 1
      if (at >= pieces.length) {
        // Played to its end, it stands nowhere: the next play starts at the first piece.
        setPlace(undefined)
        self.stop()
      } else pause = setTimeout(() => playPiece(at), PAUSE_BETWEEN_LINES)
    })
    sound.addEventListener('error', fail)
    playing = self
    stopRef.current = self.stop
    soundRef.current = sound
    setState('playing')
    playPiece(from)
  }

  const stop = useCallback(() => stopRef.current?.(), [])
  const elapsed = useCallback(() => soundRef.current?.currentTime ?? 0, [])
  return { state, place, play, stop, elapsed }
}

interface PlayButtonProps {
  audio: Spoken
  /**
   * The button says in words what it does, where the German it plays is not
   * on the page beside it: the button of a listening question. Left out, it
   * is the round button with the play symbol, named for a screen reader.
   */
  worded?: boolean
}

/** Plays one piece of German, in the voice the learner chose, as often as they like. */
export function PlayButton({ audio, worded = false }: PlayButtonProps) {
  return <SoundButton sound={useSound()} pieces={[audio]} worded={worded} />
}

interface SoundButtonProps {
  /** The sound that the button starts and stops. Its owner may start it too. */
  sound: Sound
  /** What the button plays, one piece after the other. */
  pieces: readonly Playable[]
  worded?: boolean
  /** What a worded button says while nothing plays, where "Listen" is not it: "Hear yourself". */
  label?: string
}

/**
 * The play button of a sound that its owner holds (`useSound`): it shows
 * whether the sound plays, also when the owner started it, and stops it.
 */
export function SoundButton({ sound, pieces, worded = false, label }: SoundButtonProps) {
  const { strings } = useLanguage()
  const { state, play, stop } = sound

  const isPlaying = state === 'playing'
  const name = isPlaying ? strings.stopListening : (label ?? strings.listen)
  return (
    <>
      <button
        type="button"
        className={worded ? 'btn btn-recording' : 'play'}
        aria-label={worded ? undefined : name}
        onClick={isPlaying ? stop : () => play(pieces)}
      >
        <PlayIcon playing={isPlaying} />
        {worded && name}
      </button>
      {state === 'failed' && <PlayFailed />}
    </>
  )
}

interface PlayRecordingProps {
  /** The lines in the order they are said: those of a heard text, or of a conversation. */
  lines: ReadonlyArray<Pick<HeardLine, 'audio'>>
  /**
   * How often the recording may be played, as in the exam (a mock exam's
   * Hören). Each start counts, also one that is stopped; one that fails to
   * play is given back. Unlimited when absent.
   */
  plays?: number
}

/** The recording of a heard text: every line, in order, each in the voice of its speaker. */
export function PlayRecording({ lines, plays }: PlayRecordingProps) {
  const { strings } = useLanguage()
  const { state, play, stop } = useSound()
  const [started, setStarted] = useState(0)

  // A play that failed to start is no play.
  useEffect(() => {
    if (state === 'failed') setStarted((count) => Math.max(0, count - 1))
  }, [state])

  const isPlaying = state === 'playing'
  const left = plays === undefined ? undefined : Math.max(0, plays - started)
  return (
    <p className="recording">
      <button
        type="button"
        className="btn btn-recording"
        disabled={!isPlaying && left === 0}
        onClick={
          isPlaying
            ? stop
            : () => {
                setStarted((count) => count + 1)
                play(lines.map((line) => line.audio))
              }
        }
      >
        <PlayIcon playing={isPlaying} />
        {isPlaying ? strings.stopRecording : strings.playRecording}
      </button>
      {left !== undefined && <span className="secondary plays-left">{strings.playsLeft(left)}</span>}
      {state === 'failed' && <PlayFailed />}
    </p>
  )
}

export function PlayIcon({ playing: isPlaying }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {isPlaying ? <rect x="3.5" y="3.5" width="9" height="9" rx="1.5" /> : <path d="M5 2.8v10.4L13.2 8z" />}
    </svg>
  )
}

export function PlayFailed() {
  const { strings } = useLanguage()
  return (
    <span role="status" className="play-failed">
      {strings.audioFailed}
    </span>
  )
}

/**
 * An example as every page shows it: its play button, the German, and the
 * translation in the learner's language. Its parent element takes the
 * classes `example heard`.
 */
export function SpokenExample({ example }: { example: HeardExample }) {
  const { language } = useLanguage()
  return (
    <>
      <PlayButton audio={example.audio} />
      <German>{example.de}</German>
      {/* A learner reading in German needs no translation. */}
      {language !== 'de' && <small>{example[language]}</small>}
    </>
  )
}
