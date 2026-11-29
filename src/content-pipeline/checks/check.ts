/**
 * What a content check is. A check is a rule that the schema of one node file
 * cannot state: it needs the other nodes, other files, or a number of the
 * project. How to add one: content/README.md, "Adding a check".
 */
import type { ChapterEntry, GlossaryEntry, NodeFile } from '../../content-model/index.ts'

/** The chapter list, beside the `nodes` folder. */
export const CHAPTERS_FILE = 'chapters.yaml'

/** The glossary of the terms that texts mark, beside the `nodes` folder. Content without one marks no term. */
export const GLOSSARY_FILE = 'glossary.yaml'

/** How much a problem stops: an error stops the compile, a warning stops nothing. */
export type Severity = 'error' | 'warning'

/**
 * One thing a maintainer has to fix. An error stops the compile (and so
 * `content:check` and the build); a warning is listed apart, counted, and
 * fails nothing.
 */
export interface ContentProblem {
  /** Absent means an error. */
  severity?: Severity
  /** Path of the file, relative to the content folder. */
  file: string
  /** Id of the node. Absent only when the problem is not about one node. */
  node?: string
  /** Id of the question, when the problem is inside one. */
  question?: string
  /** Where in the file, such as `questions[1].answer`. Absent for whole-file problems. */
  where?: string
  message: string
}

/** A node file that passed the schema. */
export interface CheckedNode {
  /** Path of the file, relative to the content folder. */
  file: string
  node: NodeFile
}

export interface ContentUnderCheck {
  /** The content folder, for a check that looks at files beside the node files. */
  contentDir: string
  /** Every node file that passed the schema, in file order. Two may share an id; one check reports that. */
  nodes: CheckedNode[]
  /** The id of every node file, including files that failed the schema. */
  ids: ReadonlySet<string>
  /** The chapter list, in curriculum order. Null when chapters.yaml is unusable; the pipeline reports that itself. */
  chapters: readonly ChapterEntry[] | null
  /** The glossary, in file order: empty when there is no glossary.yaml, and null when it is unusable (the pipeline reports that itself). */
  glossary: readonly GlossaryEntry[] | null
}

/** Returns one problem per thing to fix; an empty list when the content passes. */
export type ContentCheck = (content: ContentUnderCheck) => ContentProblem[] | Promise<ContentProblem[]>

/** A problem in `node`, with the file and the node id filled in. */
export function problemIn(
  { file, node }: CheckedNode,
  rest: { severity?: Severity; question?: string; where?: string; message: string },
): ContentProblem {
  return { file, node: node.id, ...rest }
}

/** Where in a file a schema issue is, from its path: `questions[1].answer`. Undefined for the whole file. */
export function formatPath(pathParts: readonly PropertyKey[]): string | undefined {
  if (pathParts.length === 0) return undefined
  return pathParts
    .map((part, index) => (typeof part === 'number' ? `[${part}]` : index === 0 ? String(part) : `.${String(part)}`))
    .join('')
}
