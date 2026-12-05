import { useLanguage } from '../language/index.tsx'

interface ListeningSwitchProps {
  /** The listening questions are asked. */
  on: boolean
  onChange: (on: boolean) => void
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
 */
export function ListeningSwitch({ on, onChange }: ListeningSwitchProps) {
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
      <span>{strings.listeningQuestions}</span>
    </label>
  )
}
