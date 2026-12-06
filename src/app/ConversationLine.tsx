/**
 * One line of a conversation as every step of its page shows it (spec #248):
 * who says it, and what. The read step also marks the conversation's new
 * words where they stand in the line.
 */
import type { ReactNode } from 'react'
import { type ConversationLine, wordsFoundIn } from '../content-model/index.ts'
import { German } from './German.tsx'

interface SpokenLineProps {
  line: ConversationLine
  /** The new words of the conversation, as they stand in its lines. Each one in this line is marked. */
  newWords?: readonly string[]
}

/** One line of a conversation: who says it, and what. German, so left to right on every page. */
export function SpokenLine({ line, newWords = [] }: SpokenLineProps) {
  return (
    <German>
      <span className="transcript-speaker">{line.speaker}</span> {withNewWords(line.de, newWords)}
    </German>
  )
}

/**
 * The German of a line with its new words marked. A new word is found by
 * the function the content check finds it by (`wordsFoundIn` in the content
 * model), so the page marks exactly what the check accepts: a whole word,
 * whatever its capitals, and *Stock* is not marked inside *Stockwerk*.
 */
function withNewWords(text: string, newWords: readonly string[]): ReactNode {
  const parts: ReactNode[] = []
  let from = 0
  for (const { index, found } of wordsFoundIn(text, newWords)) {
    if (index > from) parts.push(text.slice(from, index))
    parts.push(
      <mark key={index} className="new-word">
        {found}
      </mark>,
    )
    from = index + found.length
  }
  if (from < text.length) parts.push(text.slice(from))
  return parts
}
