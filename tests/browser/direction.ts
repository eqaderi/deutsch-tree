import type { Locator } from '@playwright/test'

/**
 * Whether the first letter of the text is drawn to the left of its last
 * letter. This measures what the learner sees, whatever markup or style
 * produced it.
 */
export async function readsLeftToRight(text: Locator): Promise<boolean> {
  return text.evaluate((element) => {
    const node = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode()
    const length = node?.textContent?.length ?? 0
    if (!node || length < 2) throw new Error('needs a text of two letters or more')
    const letter = (index: number) => {
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + 1)
      return range.getBoundingClientRect()
    }
    return letter(0).left < letter(length - 1).left
  })
}

/** Whether the element sits in the right half of the page's column. */
export async function startsOnTheRight(element: Locator): Promise<boolean> {
  const column = await element.page().getByRole('main').boundingBox()
  const box = await element.boundingBox()
  if (!column || !box) throw new Error('element is not on the page')
  return box.x + box.width / 2 > column.x + column.width / 2
}

/**
 * The room, in pixels, between a piece of German and the nearest letters on
 * either side of it in its line of a right-to-left page: `after` is the room
 * to the letter that follows it (drawn to its left), `before` the room to the
 * letter before it (drawn to its right). Spaces and half-spaces are not
 * letters. A side with no letter is null.
 */
export async function roomAroundGerman(german: Locator): Promise<{ before: number | null; after: number | null }> {
  return german.evaluate((element) => {
    const line = element.closest('h1, h4, li, p') ?? element.parentElement ?? element
    let before: { node: Text; index: number } | null = null
    let after: { node: Text; index: number } | null = null
    let passed = false
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (element.contains(node)) {
        passed = true
        continue
      }
      const text = node.textContent ?? ''
      for (let index = 0; index < text.length; index++) {
        if (/[\s\u200C]/.test(text.charAt(index))) continue
        if (!passed) before = { node: node as Text, index }
        else after ??= { node: node as Text, index }
      }
    }
    const drawn = (letter: { node: Text; index: number } | null) => {
      if (!letter) return null
      const range = document.createRange()
      range.setStart(letter.node, letter.index)
      range.setEnd(letter.node, letter.index + 1)
      return range.getBoundingClientRect()
    }
    const box = element.getBoundingClientRect()
    const next = drawn(after)
    const previous = drawn(before)
    return {
      before: previous ? previous.left - box.right : null,
      after: next ? box.left - next.right : null,
    }
  })
}
