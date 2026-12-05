/**
 * Builds the file of the progress page (`content/progress-page.json`): how
 * many words are in scope, and the "you can now" line of each chapter. Only
 * the progress page reads it, and a test's result that names a finished
 * chapter; the tree never does, so none of it is in the index.
 */
import type { ChapterEntry, Localised, NodeFile, ProgressPageData, RichText } from '../content-model/index.ts'

/**
 * `nodes` is every node file, published or still to be written: a word of a
 * vocabulary node that is coming soon is in scope too. `richText` reads a
 * text in which asterisks mark German, as the pipeline reads every such text.
 */
export function progressPageData(
  nodes: readonly Pick<NodeFile, 'kind' | 'words'>[],
  chapters: readonly ChapterEntry[],
  richText: (text: Localised) => Localised<RichText>,
): ProgressPageData {
  return {
    wordsInScope: nodes.reduce((sum, node) => sum + (node.kind === 'vocabulary' ? (node.words?.length ?? 0) : 0), 0),
    youCanNow: Object.fromEntries(chapters.map((chapter) => [chapter.id, richText(chapter.youCanNow)])),
  }
}
