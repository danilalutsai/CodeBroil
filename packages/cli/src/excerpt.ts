import { execFile } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { basename, isAbsolute, relative, resolve } from 'node:path'
import type { Citation, Excerpt } from '@codebroil/shared'

/** Lines shown around the cited ones, so the user sees where they sit. */
const CONTEXT_LINES = 3

export class CitationError extends Error {}

/** The path relative to the Project root; throws if it points outside the Project. */
export function projectPath(root: string, file: string): string {
  const rel = relative(root, resolve(root, file))
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
    throw new CitationError(`${file} is outside the Project; use files inside it`)
  }
  return rel
}

/** Files that usually hold secrets. They are never cited, whatever .gitignore says. */
const SECRET_NAMES = [
  /^\.env(\..*)?$/,
  /\.(pem|key|p12|pfx|jks|keystore)$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/,
  /^\.(npmrc|netrc|pgpass)$/,
  /^credentials(\.json)?$/i,
  /secrets?\.(json|ya?ml|toml)$/i,
]

export function looksSecret(file: string): boolean {
  const name = basename(file)
  return SECRET_NAMES.some((re) => re.test(name))
}

/** True when git ignores the file. Outside a git repo nothing counts as ignored. */
function isGitIgnored(root: string, rel: string): Promise<boolean> {
  return new Promise((done) => {
    execFile('git', ['check-ignore', '-q', '--', rel], { cwd: root }, (err) => done(!err))
  })
}

/**
 * The Project-relative path of a file CodeBroil may show: inside the Project,
 * existing, not secret-looking and not gitignored. Throws CitationError otherwise.
 */
export async function allowedFile(root: string, file: string): Promise<string> {
  const rel = projectPath(root, file)
  if (looksSecret(rel)) {
    throw new CitationError(`${file} looks like it holds secrets; CodeBroil never shows such files`)
  }
  const info = await stat(resolve(root, rel)).catch(() => undefined)
  if (!info?.isFile()) throw new CitationError(`${file} does not exist; use an existing file`)
  if (await isGitIgnored(root, rel)) {
    throw new CitationError(`${file} is ignored by git; CodeBroil never shows ignored files`)
  }
  return rel
}

/** Throws unless every Topic file may be shown. Returns the normalised paths. */
export async function checkTopicFiles(root: string, files: string[]): Promise<string[]> {
  const out: string[] = []
  for (const file of files) out.push(await allowedFile(root, file))
  return out
}

/**
 * Read the cited lines (plus a little context) from a file inside the Project.
 * Throws CitationError with an agent-readable message when the citation is wrong.
 */
export async function readExcerpt(root: string, citation: Citation): Promise<Excerpt> {
  const rel = await allowedFile(root, citation.file)
  const text = await readFile(resolve(root, rel), 'utf8')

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

/** The Focus as a normalised folder path inside the Project; CitationError if it is not one. */
export async function focusFolder(root: string, focus: string): Promise<string> {
  const rel = projectPath(root, focus.replace(/\/+$/, ''))
  const info = await stat(resolve(root, rel)).catch(() => undefined)
  if (!rel || !info?.isDirectory()) {
    throw new CitationError(
      `Focus ${focus} is not a folder of the Project; pass a folder path relative to its root`,
    )
  }
  return rel
}
