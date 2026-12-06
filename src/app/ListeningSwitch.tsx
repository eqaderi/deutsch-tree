import { useLanguage } from '../language/index.tsx'

interface ListeningSwitchProps {
  /** The listening questions are asked. */
  on: boolean
  onChange: (on: boolean) => void
  /** What the switch is named. Left out: "Listening questions", as above a round or a session. */
  label?: string
}

/**
 * The switch for the listening questions, above a round or a session that
 * can ask by ear. A learner without sound, or in a quiet place, switches it
 * off and is asked what is written only. It holds for the round or the
 * session it stands above, and for the next ones of the same visit; a new
 * visit asks by ear again.
 *
 * What switching does is the learning engine's (`askable`, `roundAsking`):
 * this is only the control.
 *
 * The page of a conversation has the same switch under a name of its own
 * (`label`): switched off, the page shows the text where the recording was.
 */
export function ListeningSwitch({ on, onChange, label }: ListeningSwitchProps) {
  const { strings } = useLanguage()
  return (
    <label className="check listening-switch">
      <input
        type="checkbox"
        role="switch"
        aria-checked={on}
        checked={on}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label ?? strings.listeningQuestions}</span>
    </label>
  )
}
