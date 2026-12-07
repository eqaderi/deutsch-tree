import type { NodeKind } from '../content-model/index.ts'

/** What places a node in the curriculum, in a node file and in a compiled node alike. */
export interface PlacedNode {
  id: string
  chapter: string
  kind: NodeKind
  /** A conversation file has none. */
  order?: number | undefined
}

/**
 * Compares two nodes by their place in the curriculum: chapter by chapter in
 * the order of `chapters`, and inside a chapter by `order`, with the
 * chapter's conversation last, whatever the order numbers of the other nodes
 * are. A node of a chapter that is not in the list comes after every other.
 */
export function byCurriculumOrder(chapters: readonly { id: string }[]): (a: PlacedNode, b: PlacedNode) => number {
  const chapterPlace = new Map(chapters.map((chapter, index) => [chapter.id, index]))
  const placeOf = (node: PlacedNode) => chapterPlace.get(node.chapter) ?? Number.POSITIVE_INFINITY
  // Two places of infinity must compare as equal, not as NaN.
  const byChapter = (a: PlacedNode, b: PlacedNode) => (placeOf(a) === placeOf(b) ? 0 : placeOf(a) - placeOf(b))
  return (a, b) =>
    byChapter(a, b) ||
    Number(isLastOfItsChapter(a)) - Number(isLastOfItsChapter(b)) ||
    (a.order ?? 0) - (b.order ?? 0) ||
    a.id.localeCompare(b.id)
}

/** A conversation is the last node of its chapter. */
export function isLastOfItsChapter(node: Pick<PlacedNode, 'kind'>): boolean {
  return node.kind === 'conversation'
}
