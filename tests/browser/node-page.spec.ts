import type { Locator } from '@playwright/test'
import { readsLeftToRight } from './direction.ts'
import { expect, test } from './test.ts'

test('a topic opens from the tree', async ({ page }) => {
  await page.goto('./')

  const tree = page.getByRole('main')
  await expect(tree.getByRole('link', { name: /Fixture verbs/ })).toBeVisible()

  await tree.getByRole('link', { name: /Fixture verbs/ }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
})

test('a topic page opens from a direct link, in the fixed section order, and survives a reload', async ({ page }) => {
  await page.goto('./#/node/grammar-001')

  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
    'Rule',
    'Table',
    'Examples',
    'Common mistakes',
    'Test',
  ])
  await expect(page.getByText('A fixture verb takes the ending of its person.')).toBeVisible()
  await expect(page.locator('[lang="de"]').filter({ hasText: 'Ich wohne in Berlin.' })).toBeVisible()
  await expect(page.getByText('I live in Berlin.')).toBeVisible()

  await page.reload()

  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
})

test('a topic page fits the screen it is opened on', async ({ page }) => {
  await page.goto('./#/node/grammar-001')

  await expect(page.getByRole('link', { name: 'Take the test' })).toBeInViewport()
  const sidewaysScroll = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(sidewaysScroll).toBe(0)
})

test('the test button on a topic page leads to that topic’s test', async ({ page }) => {
  await page.goto('./#/node/grammar-001')

  await page.getByRole('link', { name: 'Take the test' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Test: Fixture verbs' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to the topic' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Fixture verbs' })).toBeVisible()
})

test('a marked term shows as its glossary name, or as the text its mark gives, in English and in Persian', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-010')

  const rule = page.locator('.rule')
  await expect(rule).toContainText('Many plurals take an umlaut: der Apfel, die Äpfel.')
  const mistake = page.locator('.mistake').filter({ hasText: 'Die Äpfel sind schön.' })
  await expect(mistake).toContainText('The plural of der Apfel takes an umlaut.')
  await expect(page.getByText('[[')).toHaveCount(0)

  await page.getByRole('button', { name: 'فارسی' }).click()

  await expect(rule).toContainText('بسیاری از جمع‌ها Umlaut (دو نقطه) می‌گیرند')
  // The Persian name of the term is German, and reads as German.
  await expect(rule.locator('[lang="de"]').filter({ hasText: 'Umlaut' })).toBeVisible()
  await expect(mistake).toContainText('جمعِ der Apfel Umlaut می‌گیرد.')
  await expect(page.getByText('[[')).toHaveCount(0)
})

// In the fixture, grammar-102 "Fixture plurals" writes its rule as a main point plus points:
// four in English, three in Persian. The last of each has lines (rule-lines.spec.ts).
test('a rule shows its main point as a lead, then its points as a list, in English and in Persian', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-102')
  const rule = page.getByRole('region', { name: 'Rule' })

  const lead = rule.getByText('A fixture noun has its own plural form.')
  await expect(lead).toBeVisible()
  const englishPoints = rule.getByRole('list').first().locator(':scope > li')
  await expect(englishPoints).toHaveCount(4)
  await expect(englishPoints.filter({ hasNot: page.getByRole('list') })).toHaveText([
    'Learn each noun together with its plural, as in der Tisch, die Tische.',
    'Some plurals also take an umlaut: Buch becomes Bücher.',
    'Many words from other languages end in -s, as in Autos.',
  ])
  // The lead comes first, and stands out: its letters are larger than those of a point.
  const leadBox = await lead.boundingBox()
  const listBox = await rule.getByRole('list').first().boundingBox()
  expect(leadBox?.y).toBeLessThan(listBox?.y ?? 0)
  const fontSize = (text: typeof lead) =>
    text.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))
  expect(await fontSize(lead)).toBeGreaterThan(await fontSize(rule.getByRole('listitem').first()))

  await page.getByRole('button', { name: 'فارسی' }).click()

  const persianRule = page.getByRole('region', { name: 'قاعده' })
  await expect(persianRule.getByText('هر اسم آزمایشی صورت جمع خودش را دارد.')).toBeVisible()
  const points = persianRule.getByRole('list').first().locator(':scope > li')
  await expect(points).toHaveCount(3)
  await expect(points.filter({ hasNot: page.getByRole('list') })).toHaveText([
    'هر اسم را همراه با جمعش یاد بگیرید، مثل der Tisch, die Tische.',
    'بعضی جمع‌ها دو نقطه (Umlaut) هم می‌گیرند: Buch می‌شود Bücher.',
  ])
  // A point reads right to left, and its marker stands on the right, where the point begins.
  // Its German still reads left to right.
  expect(await readsLeftToRight(points.first())).toBe(false)
  const list = await persianRule.getByRole('list').first().boundingBox()
  const point = await points.first().boundingBox()
  expect((point?.x ?? 0) + (point?.width ?? 0)).toBeLessThan((list?.x ?? 0) + (list?.width ?? 0))
  expect(await readsLeftToRight(points.first().locator('[lang="de"]'))).toBe(true)
})

// In the fixture, grammar-010 "Fixture umlauts" marks "plural" and "umlaut" in its main point, and "vowel" first in
// its first point. Its points mention "umlaut" and "vowel" again.
test('the first mention of a term in the rule opens its explanation right after its paragraph or point, and closes it again, in English and in Persian', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-010')
  const rule = page.getByRole('region', { name: 'Rule' })
  const lead = rule.getByText('A fixture word may hold')
  const points = rule.getByRole('listitem')

  // Only the first mention of each term can be tapped; a later one is plain text.
  await expect(rule.getByRole('button')).toHaveText(['plurals', 'umlaut', 'vowel'])
  await expect(points.first()).toContainText('An umlaut stands only over a vowel: a, o or u.')
  // A mark outside the rule panel is a name only.
  await expect(
    page.getByRole('region', { name: 'Common mistakes' }).getByRole('button', { name: /means/ }),
  ).toHaveCount(0)

  const umlaut = rule.getByRole('button', { name: 'What umlaut means' })
  const umlautExplanation = rule.getByText('The two dots over a, o or u. They change the sound.')
  await expect(umlaut).toHaveAttribute('aria-expanded', 'false')
  await expect(umlautExplanation).toBeHidden()

  await umlaut.click()

  await expect(umlaut).toHaveAttribute('aria-expanded', 'true')
  await expect(umlautExplanation).toBeVisible()
  // It opens in the page, right after the paragraph that holds the term and before the points.
  const leadBox = await lead.boundingBox()
  const explanationBox = await umlautExplanation.boundingBox()
  const listBox = await rule.getByRole('list').boundingBox()
  expect(explanationBox?.y ?? 0).toBeGreaterThanOrEqual((leadBox?.y ?? 0) + (leadBox?.height ?? 0))
  expect((explanationBox?.y ?? 0) + (explanationBox?.height ?? 0)).toBeLessThanOrEqual(listBox?.y ?? 0)

  // Each term opens on its own: "vowel" opens after its point, and "umlaut" stays open.
  const vowel = rule.getByRole('button', { name: 'What vowel means' })
  const vowelExplanation = rule.getByText('A letter that is a sound of its own, such as a, o or u.')
  await vowel.click()
  await expect(vowel).toHaveAttribute('aria-expanded', 'true')
  await expect(points.first()).toContainText('A letter that is a sound of its own')
  const secondPoint = await points.nth(1).boundingBox()
  const vowelBox = await vowelExplanation.boundingBox()
  expect((vowelBox?.y ?? 0) + (vowelBox?.height ?? 0)).toBeLessThanOrEqual(secondPoint?.y ?? 0)
  await expect(umlautExplanation).toBeVisible()

  await umlaut.click()

  await expect(umlaut).toHaveAttribute('aria-expanded', 'false')
  await expect(umlautExplanation).toBeHidden()
  await expect(vowelExplanation).toBeVisible()

  await page.getByRole('button', { name: 'فارسی' }).click()

  const persianRule = page.getByRole('region', { name: 'قاعده' })
  // The term buttons (the open explanation of vowel has its own close button too).
  await expect(persianRule.getByRole('button', { name: /معنی/ })).toHaveText([
    'جمع‌ها',
    'Umlaut (دو نقطه)',
    'حرف صدادار',
  ])
  await expect(persianRule.getByRole('button', { name: 'جمع‌ها: معنی جمع', exact: true })).toHaveText('جمع‌ها')
  const persianUmlaut = persianRule.getByRole('button', { name: /معنی.*Umlaut/ })
  const persianExplanation = persianRule.getByText('دو نقطه روی a، o یا u. این دو نقطه صدا را عوض می‌کنند.')
  await expect(persianExplanation).toBeHidden()

  await persianUmlaut.click()

  await expect(persianUmlaut).toHaveAttribute('aria-expanded', 'true')
  await expect(persianExplanation).toBeVisible()
  expect(await readsLeftToRight(persianExplanation)).toBe(false)

  await persianUmlaut.click()

  await expect(persianUmlaut).toHaveAttribute('aria-expanded', 'false')
  await expect(persianExplanation).toBeHidden()
})

test('a term opens and closes from the keyboard, and its button says whether it is open', async ({ page }) => {
  await page.goto('./#/node/grammar-010')
  const rule = page.getByRole('region', { name: 'Rule' })
  // The button is named by the term; where the text shows another form of it, its name starts with that form.
  const plural = rule.getByRole('button', { name: 'plurals: what plural means', exact: true })
  const explanation = rule.getByText('The form of a noun for more than one thing.')

  // The term buttons are in the tab order, one after another.
  await rule.getByRole('button', { name: 'What umlaut means' }).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(plural).toBeFocused()

  await page.keyboard.press('Enter')

  await expect(plural).toHaveAttribute('aria-expanded', 'true')
  await expect(explanation).toBeVisible()

  await page.keyboard.press('Space')

  await expect(plural).toHaveAttribute('aria-expanded', 'false')
  await expect(explanation).toBeHidden()
})

/** Where each text starts on the screen, from the left: the first place the element shows it. */
async function leftsOf(element: Locator, texts: string[]): Promise<number[]> {
  return element.evaluate((root, wanted) => {
    const nodes: Text[] = []
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text)
    return wanted.map((text) => {
      const node = nodes.find((one) => one.data.includes(text))
      if (!node) throw new Error(`"${text}" is not in the element`)
      const range = document.createRange()
      range.setStart(node, node.data.indexOf(text))
      range.setEnd(node, node.data.indexOf(text) + text.length)
      return range.getBoundingClientRect().left
    })
  }, texts)
}

// In the fixture, the glossary gives umlaut a Persian equivalent, «دو نقطه», and no English one.
test('the first mention of a term in the rule gives its equivalent in the reader’s language, and its explanation starts with both', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-010')
  const rule = page.getByRole('region', { name: 'Rule' })
  // Without an equivalent in English, the term is its name alone.
  await expect(rule.getByRole('button', { name: 'What umlaut means' })).toHaveText('umlaut')

  await page.getByRole('button', { name: 'فارسی' }).click()

  const persianRule = page.getByRole('region', { name: 'قاعده' })
  // The name holds what the button shows (the German in it is kept left to right).
  const umlaut = persianRule.getByRole('button', { name: /Umlaut.* \(دو نقطه\): معنی .*Umlaut/ })
  await expect(umlaut).toHaveText('Umlaut (دو نقطه)')
  // A later mention is the name only.
  await expect(persianRule.getByRole('listitem').first()).toContainText('Umlaut فقط روی حرف صدادار می‌آید')

  // Right to left, the German name comes first, on the right, then the equivalent in its parentheses.
  const [name, opening, equivalent, closing] = await leftsOf(umlaut, ['Umlaut', '(', 'دو نقطه', ')'])
  expect(name).toBeGreaterThan(opening ?? 0)
  expect(opening).toBeGreaterThan(equivalent ?? 0)
  expect(equivalent).toBeGreaterThan(closing ?? 0)

  await umlaut.click()

  const explanation = persianRule.locator('.term-explanation').filter({ hasText: 'این دو نقطه صدا را عوض می‌کنند.' })
  await expect(explanation.locator('dfn')).toHaveText('Umlaut (دو نقطه)')
})

test('an opened explanation has its own close control, which hands the focus back to its term, in English and in Persian', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-010')
  const rule = page.getByRole('region', { name: 'Rule' })
  const umlaut = rule.getByRole('button', { name: 'What umlaut means' })
  const explanation = rule.locator('.term-explanation').filter({ hasText: 'The two dots over a, o or u.' })
  const close = explanation.getByRole('button', { name: 'Close the explanation of umlaut' })

  await umlaut.click()

  // The control is a close button: an × in a touch target at the top end corner of the card,
  // and its name says which explanation it closes.
  await expect(close).toBeVisible()
  await expect(close).toHaveText('')
  await expect(close.locator('svg')).toHaveCount(1)
  expect(await cornerOf(close, explanation)).toEqual({ top: true, side: 'right', touchSized: true })

  await close.click()

  await expect(explanation).toBeHidden()
  await expect(umlaut).toHaveAttribute('aria-expanded', 'false')
  await expect(umlaut).toBeFocused()

  await page.getByRole('button', { name: 'فارسی' }).click()

  const persianRule = page.getByRole('region', { name: 'قاعده' })
  const persianUmlaut = persianRule.getByRole('button', { name: /معنی .*Umlaut/ })
  await persianUmlaut.click()
  const persianClose = persianRule.getByRole('button', { name: /^بستن توضیح .*Umlaut/ })
  await expect(persianClose).toHaveText('')
  // Right to left, the top end corner is on the left.
  const persianExplanation = persianRule
    .locator('.term-explanation')
    .filter({ hasText: 'این دو نقطه صدا را عوض می‌کنند.' })
  expect(await cornerOf(persianClose, persianExplanation)).toEqual({ top: true, side: 'left', touchSized: true })

  await persianClose.press('Enter')

  await expect(persianRule.getByText('این دو نقطه صدا را عوض می‌کنند.')).toBeHidden()
  await expect(persianUmlaut).toBeFocused()
})

/** Where a control stands in its card: at the top, on which side, and whether it is at least a 44 by 44 touch target. */
async function cornerOf(control: Locator, card: Locator) {
  const box = await control.boundingBox()
  const cardBox = await card.boundingBox()
  if (!box || !cardBox) throw new Error('The control or its card is not shown')
  const near = (one: number, other: number) => Math.abs(one - other) <= 1
  const side = near(box.x + box.width, cardBox.x + cardBox.width)
    ? 'right'
    : near(box.x, cardBox.x)
      ? 'left'
      : 'neither'
  return { top: near(box.y, cardBox.y), side, touchSized: box.width >= 44 && box.height >= 44 }
}

/** The contrast ratio of two CSS colours (WCAG 2), from their computed `rgb(…)` values. */
function contrast(one: string, other: string): number {
  const luminance = (colour: string) => {
    const [red = 0, green = 0, blue = 0] = (colour.match(/[\d.]+/g) ?? []).map((value) => {
      const channel = Number(value) / 255
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
  }
  const [lighter, darker] = [luminance(one), luminance(other)].sort((a, b) => b - a)
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05)
}

test('an opened explanation stands on its own background, not orange, with readable text', async ({ page }) => {
  await page.goto('./#/node/grammar-010')
  const rule = page.getByRole('region', { name: 'Rule' })
  await rule.getByRole('button', { name: 'What umlaut means' }).click()
  const explanation = rule.locator('.term-explanation').filter({ hasText: 'The two dots over a, o or u.' })
  await expect(explanation).toBeVisible()

  const colour = (element: Locator, property: 'color' | 'backgroundColor') =>
    element.evaluate((one, name) => getComputedStyle(one)[name], property)
  const background = await colour(explanation, 'backgroundColor')
  const orange = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('div'))
    const values = ['--accent', '--accent-soft'].map((token) => {
      probe.style.backgroundColor = `var(${token})`
      return getComputedStyle(probe).backgroundColor
    })
    probe.remove()
    return values
  })

  expect(background).not.toBe('rgba(0, 0, 0, 0)')
  expect(background).not.toBe(await colour(rule, 'backgroundColor'))
  expect(orange).not.toContain(background)
  // Every text in it keeps at least 4.5 to 1: the name, the explanation and the close control.
  for (const text of [
    explanation.locator('dfn'),
    explanation.getByText('The two dots over a, o or u.'),
    explanation.getByRole('button', { name: /Close/ }),
  ]) {
    expect(contrast(await colour(text, 'color'), background)).toBeGreaterThanOrEqual(4.5)
  }
})

/** How a German part is drawn: its background, padding, corners, how it breaks across lines, and its direction. */
async function lookOfGerman(german: Locator) {
  return german.evaluate((element) => {
    const style = getComputedStyle(element)
    // The surface under the part: the first ancestor with a background of its own.
    let surface = element.parentElement
    while (surface && getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') surface = surface.parentElement
    return {
      background: style.backgroundColor,
      surface: surface ? getComputedStyle(surface).backgroundColor : 'rgb(255, 255, 255)',
      color: style.color,
      padding: Number.parseFloat(style.paddingInlineStart),
      radius: Number.parseFloat(style.borderTopLeftRadius),
      breaks: style.boxDecorationBreak,
      direction: style.direction,
      isolated: style.unicodeBidi,
    }
  })
}

/** A colour with some transparency, as it shows over an opaque surface. */
function over(colour: string, surface: string): string {
  const [red = 0, green = 0, blue = 0, alpha = 1] = (colour.match(/[\d.]+/g) ?? []).map(Number)
  const [r = 0, g = 0, b = 0] = (surface.match(/[\d.]+/g) ?? []).map(Number)
  const mix = (top: number, bottom: number) => Math.round(top * alpha + bottom * (1 - alpha))
  return `rgb(${mix(red, r)}, ${mix(green, g)}, ${mix(blue, b)})`
}

// In the fixture, the reason of grammar-103's mistake quotes a German sentence, *Ich habe kein Auto.*, beside the
// single words *kein*, *die* and *keine*; the second point of grammar-102's rule holds the word *Buch*, and its
// first the half sentence *der Tisch, die Tische*.
test('in Persian, a German sentence inside an explanation is set off from the Persian, and a single German word is not', async ({
  page,
}) => {
  await page.goto('./#/node/grammar-103')
  const reason = page.locator('.mistake p')
  const sentence = reason.locator('[lang="de"]').filter({ hasText: 'Ich habe kein Auto.' })
  const word = reason.locator('[lang="de"]').filter({ hasText: /^kein$/ })

  // In English the German stays as it was: no background.
  expect((await lookOfGerman(sentence)).background).toBe('rgba(0, 0, 0, 0)')

  await page.getByRole('button', { name: 'فارسی' }).click()
  await expect(reason).toContainText('نفی با kein است: Ich habe kein Auto.')

  const setOff = await lookOfGerman(sentence)
  expect(setOff.background).not.toBe('rgba(0, 0, 0, 0)')
  const shown = over(setOff.background, setOff.surface)
  expect(shown).not.toBe(setOff.surface)
  const orange = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('div'))
    const values = ['--accent', '--accent-soft'].map((token) => {
      probe.style.backgroundColor = `var(${token})`
      return getComputedStyle(probe).backgroundColor
    })
    probe.remove()
    return values
  })
  expect(orange).not.toContain(shown)
  expect(contrast(setOff.color, shown)).toBeGreaterThanOrEqual(4.5)
  expect(setOff.padding).toBeGreaterThan(0)
  expect(setOff.radius).toBeGreaterThan(0)
  // Broken across two lines, each piece keeps its own padding and corners; it stays one left-to-right whole.
  expect(setOff.breaks).toBe('clone')
  expect(setOff).toMatchObject({ direction: 'ltr', isolated: 'isolate' })

  const plain = await lookOfGerman(word)
  expect(plain).toMatchObject({ background: 'rgba(0, 0, 0, 0)', padding: 0, direction: 'ltr' })

  // The same holds in the points of a rule.
  await page.goto('./#/node/grammar-102')
  const points = page.getByRole('region', { name: 'قاعده' }).getByRole('listitem')
  const halfSentence = points.locator('[lang="de"]').filter({ hasText: 'der Tisch, die Tische' })
  expect((await lookOfGerman(halfSentence)).background).not.toBe('rgba(0, 0, 0, 0)')
  const noun = points.locator('[lang="de"]').filter({ hasText: /^Buch$/ })
  expect(await lookOfGerman(noun)).toMatchObject({ background: 'rgba(0, 0, 0, 0)', padding: 0 })
})
