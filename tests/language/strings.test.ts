import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { persianProblem } from '../../src/content-pipeline/persian-texts.ts'
import { allStrings } from '../../src/language/index.tsx'

/**
 * The type checker already rejects a language that lacks a string. These
 * tests cover what it cannot see: open lists such as the level names, and
 * strings left empty.
 */

/** The path of every string in a language, for example "kinds.grammar". */
function paths(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix]
  return Object.entries(value).flatMap(([key, inner]) => paths(inner, prefix ? `${prefix}.${key}` : key))
}

function emptyStrings(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return value.trim() === '' ? [prefix] : []
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, inner]) => emptyStrings(inner, prefix ? `${prefix}.${key}` : key))
}

/**
 * The argument given to every Persian string that is a function. As a number
 * it is 7 (formatted by the string, so in Persian digits); as text it is a
 * Persian word, standing for a title or a level that the string only places.
 */
const ARGUMENT = { valueOf: () => 7, toString: () => 'نام' }

/** Every Persian string with its path, a function's with ARGUMENT for each parameter. */
function persianStrings(value: unknown = allStrings.fa, prefix = ''): Array<{ path: string; text: string }> {
  if (typeof value === 'string') return [{ path: prefix, text: value }]
  if (typeof value === 'function') {
    return persianStrings(value(...Array.from({ length: value.length }, () => ARGUMENT)), prefix)
  }
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, inner]) => persianStrings(inner, prefix ? `${prefix}.${key}` : key))
}

/**
 * The text with what stands between U+2066 and U+2069 (German or a name,
 * kept left to right by `german()`) in asterisks, as content marks German.
 */
function markedAsInContent(text: string): string {
  return text.replace(/⁦([^⁩]*)⁩/g, '*$1*')
}

/**
 * The bookish words of the register table in content/persian-style.md, §1:
 * its first column, each cell split at «،» and without an English note in
 * brackets («صورت (of a word or a verb)» is «صورت»).
 */
async function bookishWordsInTheStyleGuide(): Promise<string[]> {
  const guide = await readFile(new URL('../../content/persian-style.md', import.meta.url), 'utf8')
  const lines = guide.split('\n').map((line) => line.trim())
  const header = lines.indexOf('| Bookish (avoid) | Everyday |')
  const end = lines.findIndex((line, index) => index > header && !line.startsWith('|'))
  // After the header comes the |---|---| line, then one row per word.
  return lines
    .slice(header + 2, end)
    .flatMap((row) => (row.split('|')[1] ?? '').replace(/\(.*?\)/g, '').split('،'))
    .map((word) => word.trim())
    .filter((word) => word !== '')
}

describe('interface strings', () => {
  it('offers English, Persian and simple German', () => {
    expect(Object.keys(allStrings).sort()).toEqual(['de', 'en', 'fa'])
  })

  it.each(['fa', 'de'] as const)('%s has every string that English has, and no other', (language) => {
    expect(paths(allStrings[language]).sort()).toEqual(paths(allStrings.en).sort())
  })

  it.each(['en', 'fa', 'de'] as const)('%s has no empty string', (language) => {
    expect(emptyStrings(allStrings[language])).toEqual([])
  })

  it('holds Persian to content/persian-style.md as content is: Latin text marked, Persian letters, digits and half-spaces', () => {
    // A string that is Latin only, such as an answer *Richtig*, needs nothing.
    const problems = persianStrings()
      .filter(({ text }) => /\p{Script=Arabic}/u.test(text))
      .map(({ path, text }) => [path, persianProblem(markedAsInContent(text))])
      .filter(([, problem]) => problem !== undefined)
    expect(problems).toEqual([])
  })

  it('reads the bookish words from the register table of content/persian-style.md', async () => {
    // A known sample, so that a change to the table's form fails here rather than emptying the list.
    expect(await bookishWordsInTheStyleGuide()).toEqual(
      expect.arrayContaining([
        'پاسخ',
        'آغاز کردن',
        'آغاز',
        'نخست',
        'پس از',
        'اکنون',
        'صورت',
        'رویداد',
        'دشوار',
        'برگزیدن',
        'فرهنگ لغت',
      ]),
    )
  })

  it('uses the everyday words of content/persian-style.md, not the bookish ones it replaces', async () => {
    // The bookish column of the register table (§1), and the words of the "Not" column of the app
    // table (§3) that are wrong in every sense; that column also holds words, such as «امتحان»,
    // that are right in another sense.
    const avoided = [
      ...(await bookishWordsInTheStyleGuide()),
      'واژگان',
      'نادرست',
      'آزمون آزمایشی',
      'فایل شنیداری',
      'هم‌گروهی',
      'خطا',
    ]
    // A word counts where it starts a word, so «واژه‌ها» and «تازه‌ترین» are caught too, and «می‌مانند» is not «مانند».
    const found = persianStrings().flatMap(({ path, text }) =>
      avoided
        .filter((word) => new RegExp(`(?<![\\p{L}\\p{M}\\u200C])${word}`, 'u').test(text))
        .map((word) => `${path}: ${word}`),
    )
    expect(found).toEqual([])
  })

  it('writes numbers in Persian digits in Persian, and in Latin digits otherwise', () => {
    expect(allStrings.fa.number(1234)).toBe('۱۲۳۴')
    expect(allStrings.fa.topicCount(12)).toBe('۱۲ موضوع')
    expect(allStrings.en.number(1234)).toBe('1234')
    expect(allStrings.de.topicCount(12)).toBe('12 Themen')
  })
})
