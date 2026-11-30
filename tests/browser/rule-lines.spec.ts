import type { Locator } from '@playwright/test'
import { readsLeftToRight } from './direction.ts'
import { expect, test } from './test.ts'

// In the fixture, grammar-102 "Fixture plurals" ends its points with a point that has lines: in English
// "Two forms are common:", in Persian «دو شکل جمع رایج‌تر است:». Two lines have a label, and the last
// line, which has none, marks the term "plural". The points before it have no lines.

/** The points of the rule in `rule`, without the lines nested in them. */
const pointsOf = (rule: Locator) => rule.getByRole('list').first().locator(':scope > li')

/**
 * How the tree of a list of lines is drawn, measured from the strokes on the
 * page (a border of the list, or a filled box drawn by a line or its
 * `::before` or `::after`): the side of its vertical line, the colours of all
 * its strokes, whether each line has a tick reaching from the vertical line
 * into its first row, whether the vertical line runs unbroken, and where it
 * ends against the tick of the last line.
 */
async function treeOf(lines: Locator) {
  return lines.evaluate((list) => {
    const probe = document.body.appendChild(document.createElement('div'))
    probe.style.color = 'var(--track)'
    const track = getComputedStyle(probe).color
    probe.remove()

    type Stroke = { left: number; top: number; right: number; bottom: number; colour: string }
    const strokes: Stroke[] = []
    const box = list.getBoundingClientRect()
    const style = getComputedStyle(list)
    for (const [side, width, colour] of [
      ['left', style.borderLeftWidth, style.borderLeftColor],
      ['right', style.borderRightWidth, style.borderRightColor],
    ] as const) {
      const thick = Number.parseFloat(width)
      if (thick === 0) continue
      const left = side === 'left' ? box.left : box.right - thick
      strokes.push({ left, top: box.top, right: left + thick, bottom: box.bottom, colour })
    }
    for (const line of list.children) {
      const origin = line.getBoundingClientRect()
      for (const pseudo of ['::before', '::after']) {
        const drawn = getComputedStyle(line, pseudo)
        if (drawn.content === 'none' || drawn.position !== 'absolute') continue
        if (drawn.backgroundColor === 'rgba(0, 0, 0, 0)') continue
        const left = origin.left + Number.parseFloat(drawn.left)
        const top = origin.top + Number.parseFloat(drawn.top)
        const right = left + Number.parseFloat(drawn.width)
        const bottom = top + Number.parseFloat(drawn.height)
        strokes.push({ left, top, right, bottom, colour: drawn.backgroundColor })
      }
    }

    const verticals = strokes
      .filter((stroke) => stroke.bottom - stroke.top > stroke.right - stroke.left)
      .sort((a, b) => a.top - b.top)
    const horizontals = strokes.filter((stroke) => !verticals.includes(stroke))
    const [first] = verticals
    const x = first ? (first.left + first.right) / 2 : Number.NaN
    const top = first?.top ?? Number.NaN
    let bottom = top
    let unbroken = true
    for (const vertical of verticals) {
      if (Math.abs((vertical.left + vertical.right) / 2 - x) > 0.5 || vertical.top > bottom + 0.5) unbroken = false
      bottom = Math.max(bottom, vertical.bottom)
    }
    const near = (a: number, b: number) => Math.abs(a - b) <= 1.5
    const ticks = [...list.children].map((line) => {
      const firstRow = line.getClientRects()[0]
      return horizontals.find(
        (tick) =>
          (near(tick.left, x) || near(tick.right, x)) &&
          firstRow !== undefined &&
          tick.top >= firstRow.top &&
          tick.bottom <= firstRow.top + Number.parseFloat(getComputedStyle(line).lineHeight),
      )
    })
    const lastTick = ticks.at(-1)
    return {
      side: x < box.left + box.width / 2 ? 'left' : x > box.left + box.width / 2 ? 'right' : 'none',
      colours: [...new Set(strokes.map(({ colour }) => colour))],
      track,
      ticks: ticks.map((tick) => tick !== undefined),
      unbroken,
      /** How far, in pixels, the vertical line runs on past the tick of the last line. */
      pastLastTick: lastTick ? bottom - lastTick.bottom : Number.NaN,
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
  expect(tree.colours).toEqual([tree.track])
  expect(tree.ticks).toEqual([true, true, true])
  // The vertical line runs unbroken and stops at the tick of the last line, so the last line reads as └.
  expect(tree.unbroken).toBe(true)
  expect(tree.pastLastTick).toBeGreaterThanOrEqual(-1)
  expect(tree.pastLastTick).toBeLessThanOrEqual(0.5)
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
  expect(tree.colours).toEqual([tree.track])
  expect(tree.ticks).toEqual([true, true, true])
  // The vertical line runs unbroken and stops at the tick of the last line, so the last line reads as └.
  expect(tree.unbroken).toBe(true)
  expect(tree.pastLastTick).toBeGreaterThanOrEqual(-1)
  expect(tree.pastLastTick).toBeLessThanOrEqual(0.5)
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
