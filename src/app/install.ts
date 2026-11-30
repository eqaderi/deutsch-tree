/**
 * Whether a browser tab recommends installing the app, and with which steps.
 *
 * - Never once the app is installed: it then runs in its own window
 *   (`display-mode: standalone`, or `navigator.standalone` on iOS).
 * - Chrome, Edge and Android offer their own install: they fire
 *   `beforeinstallprompt`, kept here so that the Install button can open it.
 * - Safari has no such event, so its steps are written out: on an iPhone or
 *   iPad (whose Safari says it is a Mac, but has a touch screen), and on a Mac.
 * - Any other browser gets no recommendation.
 *
 * "Not now" hides it for 7 days on this device. Its date is a setting of the
 * device, like the language: its own storage key, never part of the progress.
 */
import { useSyncExternalStore } from 'react'

export type InstallSteps = 'prompt' | 'ios' | 'mac'

const NOT_NOW_KEY = 'deutsch-tree.install-not-now'
const NOT_NOW_FOR = 7 * 24 * 60 * 60 * 1000

/** The event Chrome fires when it can install the site. Not in TypeScript's DOM types. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

interface State {
  /** The browser's own install, kept until it is used. */
  prompt: InstallPromptEvent | null
  /** The app was installed from this tab. */
  installed: boolean
  /** When the learner last said "Not now", in milliseconds; null if never. */
  notNowAt: number | null
}

let state: State = { prompt: null, installed: false, notNowAt: readNotNow() }
const listeners = new Set<() => void>()

function change(next: Partial<State>): void {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
}

// Listened to as soon as the app loads: Chrome may fire it before the page has rendered.
window.addEventListener('beforeinstallprompt', (event) => {
  // Keeps Chrome's own small banner away: the bar offers the install instead.
  event.preventDefault()
  change({ prompt: event as InstallPromptEvent })
})
window.addEventListener('appinstalled', () => change({ prompt: null, installed: true }))

function readNotNow(): number | null {
  try {
    const saved = localStorage.getItem(NOT_NOW_KEY)
    const time = saved === null ? Number.NaN : Date.parse(saved)
    return Number.isNaN(time) ? null : time
  } catch {
    // Storage can be switched off. The bar then comes back on the next visit.
    return null
  }
}

function runsInstalled(): boolean {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return standalone || window.matchMedia('(display-mode: standalone)').matches
}

/** Safari's steps for this device, or null for any other browser. */
function safariSteps(): InstallSteps | null {
  const agent = navigator.userAgent
  // Every other browser on Apple's systems names itself in its user agent; Safari does not.
  const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|Chrome|Chromium|Edg\/|Firefox|OPR\//.test(agent)
  if (otherBrowser || !/Version\/.*Safari\//.test(agent)) return null
  if (/iPhone|iPad|iPod/.test(agent)) return 'ios'
  if (/Macintosh/.test(agent)) return navigator.maxTouchPoints > 0 ? 'ios' : 'mac'
  return null
}

function stepsFor(current: State): InstallSteps | null {
  if (current.installed || runsInstalled()) return null
  if (current.notNowAt !== null && Date.now() - current.notNowAt < NOT_NOW_FOR) return null
  if (current.prompt) return 'prompt'
  return safariSteps()
}

export function useInstallRecommendation(): {
  /** The steps to show, or null when the bar is not shown. */
  steps: InstallSteps | null
  /** Opens the browser's own install (steps "prompt"). */
  install: () => void
  notNow: () => void
} {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
  )
  return {
    steps: stepsFor(current),
    install: () => {
      const { prompt } = state
      if (!prompt) return
      // The browser lets its prompt be used once.
      change({ prompt: null })
      void prompt.prompt()
    },
    notNow: () => {
      const now = Date.now()
      try {
        localStorage.setItem(NOT_NOW_KEY, new Date(now).toISOString())
      } catch {
        // See readNotNow.
      }
      change({ notNowAt: now })
    },
  }
}
