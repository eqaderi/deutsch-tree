import type { Pattern } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { German } from './German.tsx'

/**
 * A sentence pattern: its slots in a row, in the order of the German
 * sentence, so the row reads left to right on a Persian page too. Each slot
 * shows its German and, under it, the label of its role in the reader's
 * language (`patternRoles` in the strings). Its colour comes from the same
 * role (`--role-…` in styles.css) and only supports the words: the label
 * always says what the slot is. A role looks and reads the same on every page.
 */
export function PatternView({ pattern }: { pattern: Pattern }) {
  const { language, direction, strings } = useLanguage()
  return (
    <ol className="pattern" dir="ltr">
      {pattern.slots.map((slot, index) => (
        <li key={index} className={`slot role-${slot.role}`}>
          <German className="slot-de">{slot.de}</German>
          <span className="slot-label" lang={language} dir={direction}>
            {strings.patternRoles[slot.role]}
          </span>
        </li>
      ))}
    </ol>
  )
}
