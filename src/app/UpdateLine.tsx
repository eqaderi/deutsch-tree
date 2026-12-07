import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { useLanguage } from '../language/index.tsx'
import { pageOpened, switchToNewVersion, useBottomLine } from './newVersion.ts'

/** The app's mark: its icon, public/icons/icon.svg, from where the page lies, like every file of the site. */
const MARK = 'icons/icon.svg'

/**
 * One line at the bottom of every page, about the copy of the app that the
 * device keeps for offline use. It says one thing at a time:
 *
 * - "A new version is ready · Reload", once a newer version of the app has
 *   been downloaded. Only Reload switches to it, so a test or an exam is
 *   never interrupted.
 * - "Saving for offline use: 42%", with the app's mark, while the app is
 *   downloaded, the first time or as a new version. The app is usable
 *   meanwhile. A screen reader announces the words when the line appears;
 *   the percentage stands beside them, outside what is announced.
 * - "Ready for offline use", once, when the first download has ended, until
 *   the learner opens another page.
 */
export function UpdateLine() {
  const { strings } = useLanguage()
  const line = useBottomLine()
  const { pathname } = useLocation()
  const shownOn = useRef(pathname)
  useEffect(() => {
    if (shownOn.current === pathname) return
    shownOn.current = pathname
    pageOpened()
  }, [pathname])

  if (!line) return null
  if (line.says === 'new-version') {
    return (
      <div className="update-line" role="status">
        <p>
          {strings.newVersionReady}
          <span aria-hidden="true">{strings.newVersionThen}</span>
          <button type="button" className="text-button" onClick={switchToNewVersion}>
            {strings.reload}
          </button>
        </p>
      </div>
    )
  }
  return (
    <div className="update-line offline-line">
      <p>
        <img className="offline-mark" src={MARK} alt="" />
        <span>
          <span role="status">{line.says === 'saving' ? strings.savingForOffline : strings.readyForOffline}</span>
          {line.says === 'saving' && strings.savingForOfflinePercent(line.percent)}
        </span>
      </p>
    </div>
  )
}
