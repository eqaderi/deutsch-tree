import type { Pattern } from '../content-model/index.ts'
import { useLanguage } from '../language/index.tsx'
import { German, RichText } from './German.tsx'

/**
 * A sentence pattern: its slots in a row, in the order of the German
 * sentence, so the row reads left to right on a Persian page too. Each slot
 * shows its German and, under it, what it is in the reader's language. Its
 * colour comes from its role (`--role-…` in styles.css) and only supports
 * the words: the label always says what the slot is.
 */
export function PatternView({ pattern }: { pattern: Pattern }) {
  const { language, direction } = useLanguage()
  return (
    <ol className="pattern" dir="ltr">
      {pattern.slots.map((slot, index) => (
        <li key={index} className={`slot role-${slot.role}`}>
          <German className="slot-de">{slot.de}</German>
          <span className="slot-label" lang={language} dir={direction}>
            <RichText parts={slot.label[language]} />
          </span>
        </li>
      ))}
    </ol>
  )
}
