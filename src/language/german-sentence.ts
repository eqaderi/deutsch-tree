/**
 * Whether a German part of an explanation (the text between asterisks) is a
 * sentence or half a sentence, which a Persian page sets off from the text
 * around it, or a word or short term, which it leaves as it is
 * (content/persian-style.md, §5; docs/design-direction.md, "Right to left").
 *
 * The rule, kept simple on purpose: the part has three words or more, or it
 * has two words or more and ends with a sentence mark (. ! ? …) or holds a
 * comma. A word is a stretch between spaces with a letter or digit in it,
 * so "…" and "," alone are no words. So *Ich denke an die Reise.* and
 * *sich freuen auf* are set off; *es gab*, *Partizip II*, *Ich denke* and
 * *Hallo!* are not.
 */
export function isGermanSentence(de: string): boolean {
  const words = de.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length
  if (words >= 3) return true
  return words >= 2 && (/[.!?…]$/.test(de.trim()) || de.includes(','))
}
