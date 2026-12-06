/**
 * The slower switch of a conversation's page (spec #248): set, the page
 * plays its recording and its play buttons at three quarters of the speed,
 * with the pitch kept, so the voices stay the same. The choice is remembered
 * on this device. It is a setting of the device, like the language: it has
 * its own storage key and is not part of the learner's progress.
 *
 * Only a conversation's page reads it. Every other page plays at the speed
 * of its recordings (`PlaybackSpeed` in `PlayButton.tsx`).
 */
import { useState } from 'react'

/** Where the choice is kept in the browser's storage. */
export const SLOWER_KEY = 'deutsch-tree.conversation-slower'

/** The speed of a conversation played slower, as a part of the speed of its recordings. */
export const SLOWER_SPEED = 0.75

function wasSlower(): boolean {
  try {
    return localStorage.getItem(SLOWER_KEY) !== null
  } catch {
    // Storage can be switched off. The switch is then off again on the next visit.
    return false
  }
}

export function useSlower(): { slower: boolean; setSlower: (slower: boolean) => void } {
  const [slower, setSlower] = useState(wasSlower)
  return {
    slower,
    setSlower: (next) => {
      try {
        if (next) localStorage.setItem(SLOWER_KEY, 'yes')
        else localStorage.removeItem(SLOWER_KEY)
      } catch {
        // See wasSlower.
      }
      setSlower(next)
    },
  }
}
