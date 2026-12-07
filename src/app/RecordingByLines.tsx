/**
 * The recording of a conversation with its place in it: which line plays,
 * and the way to any other line. A conversation is ten to twenty lines, and
 * a learner who missed one wants that one again, not the whole talk.
 *
 * Under the button that plays and stops the recording stand:
 *
 *   - a slider with one step for each line. Let go on a line, it plays the
 *     recording from that line on;
 *   - a button at each end of it, one line back and one line forward. Back
 *     says the line that plays once more; pressed again within the line's
 *     first moments (`BACK_REPEATS_AFTER`), it goes to the line before, as
 *     the back button of a music player does;
 *   - "Line 4 of 12" in words.
 *
 * A recording that is stopped stays at its line, and goes on from the start
 * of that line. Played to its end, it starts at the first line again.
 *
 * The lines are one file each, so the place is a line and never a moment
 * inside one. The sound belongs to the step (`useSound`), which also marks
 * the line that plays in the text, when the learner has asked for the text.
 * A listening task of the exam is played with `PlayRecording`, which has
 * none of this: in the exam nobody can go back.
 */
import { useEffect, useRef, useState } from 'react'
import type { HeardLine } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { PlayFailed, PlayIcon, type Sound } from './PlayButton.tsx'

/**
 * How long a line has to have played, in seconds of its recording, for
 * "back" to say that line again. Before that, "back" goes to the line before.
 */
export const BACK_REPEATS_AFTER = 1.5

interface RecordingByLinesProps {
  /** The lines in the order they are said. */
  lines: ReadonlyArray<Pick<HeardLine, 'audio'>>
  /** The sound of the recording, which the step holds. */
  sound: Sound
}

export function RecordingByLines({ lines, sound }: RecordingByLinesProps) {
  const { strings } = useLanguage()
  /** The line the slider is held at, until it is let go. */
  const [held, setHeld] = useState<number | undefined>(undefined)

  const pieces = lines.map((line) => line.audio)
  const isPlaying = sound.state === 'playing'
  const last = lines.length - 1
  const place = Math.min(held ?? sound.place ?? 0, last)
  const playFrom = (line: number) => {
    setHeld(undefined)
    sound.play(pieces, Math.max(0, Math.min(line, last)))
  }

  // The browser says once that the slider was let go (or moved by a key): then the recording plays from there.
  // React's own "change" comes with every step of a drag, which only moves the place on the page.
  const slider = useRef<HTMLInputElement>(null)
  const letGo = useRef(playFrom)
  letGo.current = playFrom
  useEffect(() => {
    const input = slider.current
    if (!input) return
    const play = () => letGo.current(Number(input.value) - 1)
    input.addEventListener('change', play)
    return () => input.removeEventListener('change', play)
  }, [])

  return (
    <div className="recording-by-lines">
      <p className="recording">
        <button
          type="button"
          className="btn btn-recording"
          onClick={isPlaying ? sound.stop : () => playFrom(sound.place ?? 0)}
        >
          <PlayIcon playing={isPlaying} />
          {isPlaying ? strings.stopRecording : strings.playRecording}
        </button>
        {sound.state === 'failed' && <PlayFailed />}
      </p>
      {/* The recording is German and runs as its text does: from left to right on every page. */}
      <div className="recording-place" dir="ltr">
        <button
          type="button"
          className="play recording-step"
          aria-label={strings.lineBack}
          disabled={!isPlaying && place === 0}
          onClick={() => playFrom(isPlaying && sound.elapsed() > BACK_REPEATS_AFTER ? place : place - 1)}
        >
          <StepIcon back />
        </button>
        <input
          ref={slider}
          type="range"
          className="recording-slider"
          min={1}
          max={lines.length}
          step={1}
          value={place + 1}
          aria-label={strings.recordingPlace}
          aria-valuetext={strings.lineOf(place + 1, lines.length)}
          onChange={(event) => {
            // Held at another line, the recording is silent until the slider is let go.
            sound.stop()
            setHeld(Number(event.target.value) - 1)
          }}
        />
        <button
          type="button"
          className="play recording-step"
          aria-label={strings.lineForward}
          disabled={place >= last}
          onClick={() => playFrom(place + 1)}
        >
          <StepIcon />
        </button>
      </div>
      <p className="secondary recording-line">{strings.lineOf(place + 1, lines.length)}</p>
    </div>
  )
}

/** One line forward: the play symbol before a bar. One line back: its mirror. */
function StepIcon({ back = false }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {back ? (
        <>
          <rect x="2.5" y="3" width="2" height="10" rx="0.75" />
          <path d="M13.5 3v10L5.8 8z" />
        </>
      ) : (
        <>
          <path d="M2.5 3v10L10.2 8z" />
          <rect x="11.5" y="3" width="2" height="10" rx="0.75" />
        </>
      )}
    </svg>
  )
}
