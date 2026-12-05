import { NavLink } from 'react-router'
import { useLanguage } from '../language/index.tsx'

/**
 * The way to the pages beside the tree, on every page: search, all grammar
 * at a glance, the learner's weak points, and their progress.
 */
export function ReferenceLinks() {
  const { strings } = useLanguage()
  return (
    <nav className="reference-links" aria-label={strings.reference}>
      <NavLink to="/search">
        <span>{strings.search}</span>
      </NavLink>
      <NavLink to="/overview">
        <span>{strings.allGrammar}</span>
      </NavLink>
      <NavLink to="/weak-points">
        <span>{strings.weakPoints}</span>
      </NavLink>
      <NavLink to="/progress">
        <span>{strings.progress}</span>
      </NavLink>
    </nav>
  )
}
