import { type ReactNode, useId, useRef, useState } from 'react'
import type {
  GermanMarkedText,
  GlossaryTerm,
  RichText as RichTextParts,
  RulePoint,
  TermPart,
} from '../content-model/index.ts'
import { matchPart, pointParts } from '../content-model/rich-text.ts'
import { useLanguage } from '../language/index.tsx'
import { plainText, RichText } from './German.tsx'
import { useGlossaryEntry } from './glossary.ts'

/** One text of the rule, numbered in reading order, and the block that holds it (0 is the main point, then each point with its lines). */
interface NumberedText {
  parts: RichTextParts
  text: number
  block: number
}

/** A point of the rule with its texts numbered: its text, then the label and the text of each line. */
interface NumberedPoint {
  text: NumberedText
  lines: { label?: NumberedText; text: NumberedText }[]
}

/**
 * The texts of the rule, each numbered once, in reading order: the main
 * point, then each point's text and the label and text of each of its lines.
 * The page shows them in this structure and finds the first marks in
 * `inOrder`, so both follow the one order given here.
 */
function numberedRule(
  rule: RichTextParts,
  points: RulePoint[],
): { lead: NumberedText; points: NumberedPoint[]; inOrder: NumberedText[] } {
  const inOrder: NumberedText[] = []
  const numbered = (parts: RichTextParts, block: number): NumberedText => {
    const text = { parts, text: inOrder.length, block }
    inOrder.push(text)
    return text
  }
  const lead = numbered(rule, 0)
  const numberedPoints = points.map((point, index): NumberedPoint => {
    const block = index + 1
    const { text, lines } = pointParts(point)
    return {
      text: numbered(text, block),
      lines: lines.map((line) => ({
        ...(line.label && { label: numbered(line.label, block) }),
        text: numbered(line.text, block),
      })),
    }
  })
  return { lead, points: numberedPoints, inOrder }
}

/** Where a term is first marked: its block, its text and the part within that text. */
interface FirstMark {
  term: string
  block: number
  text: number
  part: number
}

/** The first mark of each term across the texts of the rule, in reading order. */
function firstMarks(texts: NumberedText[]): FirstMark[] {
  const seen = new Set<string>()
  const marks: FirstMark[] = []
  for (const { parts, text, block } of texts) {
    parts.forEach((part, index) => {
      const term = matchPart(part, { text: () => undefined, german: () => undefined, term: ({ term }) => term })
      if (term === undefined || seen.has(term)) return
      seen.add(term)
      marks.push({ term, block, text, part: index })
    })
  }
  return marks
}

/**
 * The text of a grammar rule: its main point as a lead, then its points as a
 * list. A point may have lines, drawn as a small tree under it: a nested list,
 * each line with its label first, then an arrow the page adds, then its text.
 * The first mention of each term is a button that opens the term's
 * explanation from the glossary right after the paragraph or point that holds
 * it (after a point's last line), and closes it again. Each term opens on its
 * own. A later mention of the term is its name only.
 */
export function ExplainedRule({ rule, points = [] }: { rule: RichTextParts; points?: RulePoint[] }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const baseId = useId()
  // Each term's button, so that closing its explanation from inside hands the focus back to it.
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const numbered = numberedRule(rule, points)
  const marks = firstMarks(numbered.inOrder)

  const toggle = (term: string) =>
    setOpen((before) => {
      const after = new Set(before)
      if (!after.delete(term)) after.add(term)
      return after
    })
  const explanationId = (term: string) => `${baseId}-term-${term}`
  const close = (term: string) => {
    toggle(term)
    buttons.current.get(term)?.focus()
  }

  /** One text of the rule, with its first mentions as buttons. */
  const shown = ({ parts, text }: NumberedText): ReactNode => {
    const here = marks.filter((mark) => mark.text === text)
    const termAt = (term: TermPart, index: number) =>
      here.some((mark) => mark.part === index) ? (
        <TermButton
          key={index}
          term={term}
          open={open.has(term.term)}
          controls={explanationId(term.term)}
          onToggle={() => toggle(term.term)}
          buttonRef={(button) => {
            if (button) buttons.current.set(term.term, button)
            else buttons.current.delete(term.term)
          }}
        />
      ) : undefined
    return <RichText parts={parts} termAt={termAt} prose />
  }

  /** The explanations of the terms first named in a block, to follow it. */
  const explanationsAfter = (block: number) =>
    marks
      .filter((mark) => mark.block === block)
      .map((mark) => (
        <TermExplanation
          key={mark.term}
          id={explanationId(mark.term)}
          term={mark.term}
          open={open.has(mark.term)}
          onClose={() => close(mark.term)}
        />
      ))

  return (
    <>
      {/* The main point, as a lead; then the details, one point each. */}
      <p className="rule">{shown(numbered.lead)}</p>
      {explanationsAfter(0)}
      {numbered.points.length > 0 && (
        <ul className="rule-points">
          {numbered.points.map(({ text, lines }, index) => (
            <li key={index}>
              {shown(text)}
              {lines.length > 0 && (
                <ul className="rule-lines">
                  {lines.map((line, lineIndex) => (
                    <li key={lineIndex}>
                      {line.label && (
                        <>
                          <span className="rule-line-label">{shown(line.label)}</span>
                          <span className="rule-line-arrow flip" aria-hidden="true">
                            →
                          </span>{' '}
                        </>
                      )}
                      <span className="rule-line-text">{shown(line.text)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {explanationsAfter(index + 1)}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/**
 * A term as its first mention and its explanation show it: `shown` (its name,
 * or the form the text gives it), then its equivalent in the reader's
 * language in parentheses, where the glossary has one: «*Perfekt* (گذشتهٔ
 * نقلی)». The parentheses take the direction of the page, so they read
 * right in Persian with German inside.
 */
function withEquivalent(shown: GermanMarkedText, entry: GlossaryTerm): GermanMarkedText {
  return entry.equivalent ? [...shown, ' (', ...entry.equivalent, ')'] : shown
}

/**
 * The first mention of a term: it shows as the text shows it, followed by
 * the term's equivalent, and opens or closes the term's explanation. It is
 * named by the term's name; where it shows more than the name, the name
 * starts with what it shows, so that the name holds what the button shows.
 */
function TermButton({
  term,
  open,
  controls,
  onToggle,
  buttonRef,
}: {
  term: TermPart
  open: boolean
  controls: string
  onToggle: () => void
  buttonRef: (button: HTMLButtonElement | null) => void
}) {
  const { strings } = useLanguage()
  const entry = useGlossaryEntry(term.term)
  // The pipeline lets no mark through without its entry; without one, the mark is plain text.
  if (!entry) return <RichText parts={term.text ?? [term.term]} />
  const shown = withEquivalent(term.text ?? entry.name, entry)
  const [shownText, name] = [plainText(shown), plainText(entry.name)]
  return (
    <button
      ref={buttonRef}
      type="button"
      className="term"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={shownText === name ? strings.termMeaning(name) : strings.termMeaningShown(shownText, name)}
      onClick={onToggle}
    >
      <RichText parts={shown} />
    </button>
  )
}

/**
 * A term's explanation from the glossary, in the page, starting with the
 * term's name and its equivalent, with a close button (an ×) at the top end
 * corner of the card. It stays hidden until its term is opened.
 */
function TermExplanation({
  id,
  term,
  open,
  onClose,
}: {
  id: string
  term: string
  open: boolean
  onClose: () => void
}) {
  const { strings } = useLanguage()
  const entry = useGlossaryEntry(term)
  if (!entry) return null
  return (
    <div id={id} className="term-explanation" hidden={!open}>
      <div className="term-explanation-head">
        <dfn>
          <RichText parts={withEquivalent(entry.name, entry)} />
        </dfn>
        <button
          type="button"
          className="term-explanation-close"
          aria-label={strings.closeTermExplanationOf(plainText(entry.name))}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
      <p>
        <RichText parts={entry.explanation} prose />
      </p>
    </div>
  )
}

/** The × of a close button. Its button carries the name. */
function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
    </svg>
  )
}
