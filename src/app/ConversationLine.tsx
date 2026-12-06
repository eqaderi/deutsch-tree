/**
 * One line of a conversation as every step of its page shows it (spec #248):
 * who says it, and what. The read step also marks the conversation's new
 * words where they stand in the line.
 */
import type { ReactNode } from 'react'
import type { ConversationLine } from '../content-model/index.ts'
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
 * The German of a line with its new words marked. A new word is found as the
 * content check finds it (`usesWord` in the content model): as a whole word,
 * whatever its capitals, so *Stock* is not marked inside *Stockwerk*.
 */
function withNewWords(text: string, newWords: readonly string[]): ReactNode {
  if (newWords.length === 0) return text
  // The longest first, so that a word that begins another one does not take its place.
  const letters = [...newWords]
    .sort((one, other) => other.length - one.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const found = new RegExp(`(?<!\\p{L})(?:${letters.join('|')})(?!\\p{L})`, 'giu')
  const parts: ReactNode[] = []
  let from = 0
  for (const match of text.matchAll(found)) {
    if (match.index > from) parts.push(text.slice(from, match.index))
    parts.push(
      <mark key={match.index} className="new-word">
        {match[0]}
      </mark>,
    )
    from = match.index + match[0].length
  }
  if (from < text.length) parts.push(text.slice(from))
  return parts
}
