import { describe, expect, it } from 'vitest'
import { isGermanSentence } from '../../src/language/german-sentence.ts'

/**
 * German quoted inside a Persian explanation is set off from the Persian when
 * it is a sentence or half a sentence, and left as it is when it is a word or
 * a short term (content/persian-style.md, §5).
 */
describe('a German part of an explanation', () => {
  it.each([
    'Ich denke an die Reise.',
    '…, ob das Wetter gut ist.',
    'sich freuen auf',
    'Ich habe gestern Tee gemacht.',
    'Kommst du?',
    'Ich habe …',
    'nicht ..., sondern',
  ])('is a sentence or half a sentence: %s', (de) => {
    expect(isGermanSentence(de)).toBe(true)
  })

  it.each(['es gab', 'Partizip II', 'Ich denke', 'dass', 'Hallo!', '… gegessen', 'haben/sein'])(
    'is a word or a short term: %s',
    (de) => {
      expect(isGermanSentence(de)).toBe(false)
    },
  )
})
