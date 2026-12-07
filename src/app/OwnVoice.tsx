/**
 * "Record yourself": where the learner says German aloud (their line in the
 * speak step of a conversation, the sentence of "say it in German"), one
 * quiet button records what they say. The recording then stands there with
 * its own play button, "Hear yourself", so that they hear what they said
 * beside the voice of the app, and "Record again" takes its place with a
 * new one.
 *
 * It is offered and never demanded, and it changes nothing: no answer, no
 * mark, no progress. The recording stays in the page's memory and is gone
 * when this component is (`ownVoice.ts`). Give the component a `key`, or a
 * parent with one, that changes with the sentence.
 *
 * A browser that cannot record shows nothing here.
 */
import { useLanguage } from '../language/index.tsx'
import { canRecord, useOwnVoice } from './ownVoice.ts'
import { PlaybackSpeed, SoundButton, useSound } from './PlayButton.tsx'

export function OwnVoice() {
  // Whether the browser can record does not change while the page is open.
  return canRecord() ? <Recorder /> : null
}

function Recorder() {
  const { strings } = useLanguage()
  const { state, address, start, stop } = useOwnVoice()
  const recording = state === 'recording'
  const busy = recording || state === 'asking'
  const said = recording
    ? strings.recordingNow
    : state === 'refused'
      ? strings.microphoneRefused
      : state === 'failed'
        ? strings.recordingFailed
        : ''
  return (
    <div className="own-voice">
      {address && !busy && <HearYourself address={address} />}
      <button
        type="button"
        className="btn btn-quiet own-voice-record"
        disabled={state === 'asking'}
        onClick={recording ? stop : start}
      >
        <RecordIcon recording={recording} />
        {recording ? strings.stopRecordingYourself : address ? strings.recordAgain : strings.recordYourself}
      </button>
      {/* Always on the page, so that a screen reader says when the recording runs and when it did not work. */}
      <span role="status" className={recording ? 'own-voice-status' : 'own-voice-status own-voice-problem'}>
        {said}
      </span>
    </div>
  )
}

/** The play button of the learner's recording. It plays as it was said, whatever speed the page plays the app's voice at. */
function HearYourself({ address }: { address: string }) {
  return (
    <PlaybackSpeed value={1}>
      <HearYourselfButton address={address} />
    </PlaybackSpeed>
  )
}

function HearYourselfButton({ address }: { address: string }) {
  const { strings } = useLanguage()
  return <SoundButton sound={useSound()} pieces={[{ address }]} worded label={strings.hearYourself} />
}

/** A dot while there is something to record, the stop square while the recording runs. */
function RecordIcon({ recording }: { recording: boolean }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {recording ? <rect x="3.5" y="3.5" width="9" height="9" rx="1.5" /> : <circle cx="8" cy="8" r="5" />}
    </svg>
  )
}
