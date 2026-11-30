import type { Locator } from '@playwright/test'
import { readsLeftToRight } from './direction.ts'
import { expect, test } from './test.ts'

// In the fixture, grammar-102 "Fixture plurals" ends its points with a point that has lines: in English
// "Two forms are common:", in Persian «دو شکل جمع رایج‌تر است:». Two lines have a label, and the last
// line, which has none, marks the term "plural". The points before it have no lines.

/** The points of the rule in `rule`, without the lines nested in them. */
const pointsOf = (rule: Locator) => rule.getByRole('list').first().locator(':scope > li')

/**
 * How the tree of a list of lines is drawn: the side of its vertical line,
 * that line's colour, and whether each line has a tick of the same colour
 * reaching into it.
 */
async function treeOf(lines: Locator) {
  return lines.evaluate((list) => {
    const style = getComputedStyle(list)
    const left = Number.parseFloat(style.borderLeftWidth)
    const right = Number.parseFloat(style.borderRightWidth)
    const probe = document.body.appendChild(document.createElement('div'))
    probe.style.color = 'var(--track)'
    const track = getComputedStyle(probe).color
    probe.remove()
    const ticks = [...list.children].map((line) => {
      const tick = getComputedStyle(line, '::before')
      return tick.content !== 'none' && Number.parseFloat(tick.width) > 0 && tick.backgroundColor === track
    })
    return {
      side: left > 0 && right === 0 ? 'left' : right > 0 && left === 0 ? 'right' : 'none',
      colour: left > 0 ? style.borderLeftColor : style.borderRightColor,
      track,
      ticks,
    }
  })
}

/** The box of the first row of an inline text, which may wrap onto more rows. */
const firstRowOf = (text: Locator) =>
  text.evaluate((element) => {
    const { x, y, width, height } = element.getClientRects()[0] ?? element.getBoundingClientRect()
    return { x, y, width, height }
  })

/** The box of the words `words` where they stand in `container`, on one row. */
const boxOfWords = (container: Locator, words: string) =>
  container.evaluate((element, words) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent?.indexOf(words) ?? -1
      if (at < 0) continue
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + words.length)
      const { x, y, width, height } = range.getBoundingClientRect()
      return { x, y, width, height }
    }
    throw new Error(`no text "${words}"`)
  }, words)

const weightOf = (text: Locator) => text.evaluate((element) => Number(getComputedStyle(element).fontWeight))

test('in English, a point shows its lines nested under it, each label before its text, with the tree on the left', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-102')
  const rule = page.getByRole('region', { name: 'Rule' })
  const points = pointsOf(rule)

  // Points without lines show as they always have: a text, with no list in it.
  await expect(points).toHaveCount(4)
  await expect(points.nth(0)).toHaveText('Learn each noun together with its plural, as in der Tisch, die Tische.')
  await expect(points.nth(2)).toHaveText('Many words from other languages end in -s, as in Autos.')
  await expect(points.nth(0).getByRole('list')).toHaveCount(0)

  // The point's lines are a list nested in it, read with each label before its text; the arrow is not read.
  const point = points.nth(3)
  await expect(point).toMatchAriaSnapshot(`
    - listitem:
      - text: "Two forms are common:"
      - list:
        - listitem: "Mostly masculine -e, as in der Hund, die Hunde."
        - listitem: "Mostly feminine -en, as in die Frau, die Frauen."
        - listitem:
          - text: Each
          - button "What plural means"
          - text: is also in the table below.
  `)
  const lines = point.getByRole('list')
  const line = lines.getByRole('listitem').first()
  const label = line.getByText('Mostly masculine', { exact: true })
  const text = line.getByText('-e, as in der Hund, die Hunde.')

  // The label stands before its text, a little bolder, with an arrow pointing on into the text.
  const [labelBox, textBox] = [await firstRowOf(label), await firstRowOf(text)]
  expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(textBox.x)
  expect(await weightOf(label)).toBeGreaterThan(await weightOf(text))
  await expect(line.locator('[aria-hidden="true"]')).toHaveText('→')

  // The lines hang under the point's text, set in from its start, with the tree on the left.
  const [pointBox, linesBox] = [await boxOfWords(point, 'Two forms are common:'), await lines.boundingBox()]
  expect(linesBox?.y ?? 0).toBeGreaterThanOrEqual(pointBox.y + pointBox.height - 1)
  expect(labelBox.x).toBeGreaterThan(pointBox.x)
  const tree = await treeOf(lines)
  expect(tree.side).toBe('left')
  expect(tree.colour).toBe(tree.track)
  expect(tree.ticks).toEqual([true, true, true])
})

test('in Persian, the tree stands on the right, each label before its text, and the German keeps reading left to right', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-102')
  await page.getByRole('button', { name: 'فارسی' }).click()
  const rule = page.getByRole('region', { name: 'قاعده' })
  const point = pointsOf(rule).nth(2)
  await expect(point.getByText('دو شکل جمع رایج‌تر است:')).toBeVisible()

  const lines = point.getByRole('list')
  await expect(lines.getByRole('listitem')).toHaveCount(3)
  const line = lines.getByRole('listitem').first()
  const label = line.getByText('بیشتر اسم‌های مذکر', { exact: true })
  const text = line.getByText('-e، مثل der Hund, die Hunde.')
  const german = line.locator('[lang="de"]').filter({ hasText: 'der Hund, die Hunde' })

  // Right to left: the label stands on the right of its text, and the arrow points left, into the text.
  const [labelBox, textBox] = [await firstRowOf(label), await firstRowOf(text)]
  expect(labelBox.x).toBeGreaterThanOrEqual(textBox.x + textBox.width)
  expect(await readsLeftToRight(label)).toBe(false)
  const arrow = line.locator('[aria-hidden="true"]')
  const mirrored = await arrow.evaluate((element) => getComputedStyle(element).transform)
  expect(mirrored).toBe('matrix(-1, 0, 0, 1, 0, 0)')

  // The German in a line reads left to right, and a half sentence is set off as in a point.
  expect(await readsLeftToRight(german)).toBe(true)
  expect(await german.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)')

  // The lines are set in from the right edge of the point's text, where the tree stands.
  const pointBox = await boxOfWords(point, 'دو شکل جمع رایج‌تر است:')
  expect(labelBox.x + labelBox.width).toBeLessThan(pointBox.x + pointBox.width)
  const tree = await treeOf(lines)
  expect(tree.side).toBe('right')
  expect(tree.colour).toBe(tree.track)
  expect(tree.ticks).toEqual([true, true, true])
})

test('a term first named in a line opens its explanation after the whole point, and closes it again', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-102')
  const rule = page.getByRole('region', { name: 'Rule' })
  const point = pointsOf(rule).nth(3)
  const plural = rule.getByRole('button', { name: 'What plural means' })
  const explanation = rule.getByText('The form of a noun for more than one thing.')
  await expect(explanation).toBeHidden()

  await plural.click()

  await expect(plural).toHaveAttribute('aria-expanded', 'true')
  await expect(explanation).toBeVisible()
  // It opens inside the point, after its last line.
  await expect(point).toContainText('The form of a noun for more than one thing.')
  const lastLine = await point.getByRole('list').getByRole('listitem').last().boundingBox()
  const explanationBox = await explanation.boundingBox()
  expect(explanationBox?.y ?? 0).toBeGreaterThanOrEqual((lastLine?.y ?? 0) + (lastLine?.height ?? 0))

  await plural.click()

  await expect(explanation).toBeHidden()
})

for (const language of ['en', 'fa'] as const) {
  test(`in ${language === 'en' ? 'English' : 'Persian'}, German in a point and in a line is as heavy as in the main point, and heavier than the text around it`, async ({
    page,
  }) => {
    await page.goto('./#/node/grammar-102')
    if (language === 'fa') await page.getByRole('button', { name: 'فارسی' }).click()
    const rule = page.getByRole('region', { name: language === 'en' ? 'Rule' : 'قاعده' })
    const points = pointsOf(rule)
    const lines = points.last().getByRole('list')
    const german = (where: Locator, text: string) => where.locator('[lang="de"]').filter({ hasText: text }).first()

    const inMainPoint = await weightOf(german(rule.locator('p').first(), '-er'))
    const inPoint = await weightOf(german(points.first(), 'der Tisch, die Tische'))
    const wordInPoint = await weightOf(german(points.nth(1), 'Buch'))
    const inLine = await weightOf(german(lines, 'der Hund, die Hunde'))

    expect([inPoint, wordInPoint, inLine]).toEqual([inMainPoint, inMainPoint, inMainPoint])
    expect(inPoint).toBeGreaterThan(await weightOf(points.first()))
    expect(inLine).toBeGreaterThan(await weightOf(lines.getByRole('listitem').first().locator('.rule-line-text')))
  })
}
