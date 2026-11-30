import { useLanguage } from '../language/index.tsx'
import { switchToNewVersion, useNewVersion } from './newVersion.ts'

/**
 * One line at the bottom of every page once a newer version of the app has
 * been downloaded: "A new version is ready · Reload". Only Reload switches to
 * it, so a test or an exam is never interrupted.
 */
export function UpdateLine() {
  const { strings } = useLanguage()
  const ready = useNewVersion()
  if (!ready) return null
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
