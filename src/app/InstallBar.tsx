import { useLanguage } from '../language/index.tsx'
import { useInstallRecommendation } from './install.ts'

/**
 * A slim bar at the top of a browser tab: installing is recommended, and how
 * to do it in this browser. Never shown in the installed app, nor in a
 * browser that cannot install it. See install.ts.
 */
export function InstallBar() {
  const { strings } = useLanguage()
  const { steps, install, notNow } = useInstallRecommendation()
  if (!steps) return null

  return (
    <aside className="install-bar" aria-label={strings.installBar}>
      <div className="wrap">
        <p>
          {strings.installWhy}
          {steps === 'ios' && <> {strings.installStepsIos}</>}
          {steps === 'mac' && <> {strings.installStepsMac}</>}
        </p>
        <div className="install-bar-actions">
          {steps === 'prompt' && (
            <button type="button" className="btn btn-small" onClick={install}>
              {strings.install}
            </button>
          )}
          <button type="button" className="btn btn-quiet btn-small" onClick={notNow}>
            {strings.notNow}
          </button>
        </div>
      </div>
    </aside>
  )
}
