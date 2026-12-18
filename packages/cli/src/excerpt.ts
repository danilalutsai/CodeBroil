import { readFile } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import type { Citation, Excerpt } from '@codebroil/shared'

/** Lines shown around the cited ones, so the user sees where they sit. */
const CONTEXT_LINES = 3

export class CitationError extends Error {}

/**
 * Read the cited lines (plus a little context) from a file inside the Project.
 * Throws CitationError with an agent-readable message when the citation is wrong.
 */
export async function readExcerpt(root: string, citation: Citation): Promise<Excerpt> {
  const path = resolve(root, citation.file)
  const rel = relative(root, path)
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new CitationError(`${citation.file} is outside the Project; cite files inside it`)
  }

  let text: string
  try {
    text = await readFile(path, 'utf8')
  } catch {
    throw new CitationError(`${citation.file} does not exist; cite an existing file`)
  }

  const all = text.split(/\r?\n/)
  if (all.at(-1) === '') all.pop()
  if (citation.endLine > all.length) {
    throw new CitationError(
      `${citation.file} has ${all.length} lines, but the citation ends at line ${citation.endLine}`,
    )
  }

  const first = Math.max(1, citation.startLine - CONTEXT_LINES)
  const last = Math.min(all.length, citation.endLine + CONTEXT_LINES)
  return {
    file: rel,
    firstLine: first,
    lines: all.slice(first - 1, last),
    highlight: { startLine: citation.startLine, endLine: citation.endLine },
  }
}
