import { execFile } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { basename, isAbsolute, relative, resolve } from 'node:path'
import type { Citation, Excerpt } from '@codebroil/shared'

/** Lines shown around the cited ones, so the user sees where they sit. */
const CONTEXT_LINES = 3
/** Lines a record keeps of a file cited as a whole. */
const WHOLE_FILE_LINES = 40
/** Bigger files are only shown as excerpts. */
const MAX_SHOWN_BYTES = 512 * 1024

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

/** Single-file components: what each block's lines need before them to be coloured right. */
const BLOCK_OPEN = /^<(script|template|style)\b/
const BLOCK_CLOSE = /^<\/(script|template|style)>/
const REOPENS: Record<string, RegExp | undefined> = { template: /^\s*</, style: /\{\s*$/ }

/**
 * A highlighter reads a slice of a .vue file as plain text unless it sees the tag of the block
 * around it. Returns that tag, plus the start of the element or CSS rule the slice begins in.
 */
export function leadFor(file: string, all: string[], firstLine: number): string[] {
  if (!/\.vue$/i.test(file)) return []
  const before = all.slice(0, firstLine - 1)
  const open = before.findLastIndex((l) => BLOCK_OPEN.test(l))
  if (open < 0 || before.slice(open).some((l) => BLOCK_CLOSE.test(l))) return []
  // The opening tag may itself span lines.
  const tagEnd = before.findIndex((l, i) => i >= open && />\s*$/.test(l))
  if (tagEnd < 0) return before.slice(open)
  const tag = before.slice(open, tagEnd + 1)
  const reopens = REOPENS[BLOCK_OPEN.exec(before[open] ?? '')?.[1] ?? '']
  const from = reopens ? before.findLastIndex((l, i) => i > tagEnd && reopens.test(l)) : -1
  return from < 0 ? tag : [...tag, ...before.slice(from)]
}

function splitLines(text: string): string[] {
  const all = text.split(/\r?\n/)
  if (all.at(-1) === '') all.pop()
  return all
}

/** All lines of a file for the page, or undefined when it is too big to show whole. */
export async function readWhole(root: string, file: string): Promise<string[] | undefined> {
  const path = resolve(root, await allowedFile(root, file))
  if ((await stat(path)).size > MAX_SHOWN_BYTES) return undefined
  return splitLines(await readFile(path, 'utf8'))
}

/**
 * Read the cited lines (plus a little context) from a file inside the Project.
 * Throws CitationError with an agent-readable message when the citation is wrong.
 */
export async function readExcerpt(root: string, citation: Citation): Promise<Excerpt> {
  const rel = await allowedFile(root, citation.file)
  const all = splitLines(await readFile(resolve(root, rel), 'utf8'))
  const { startLine, endLine } = citation
  if (startLine === undefined || endLine === undefined) {
    return {
      file: rel,
      firstLine: 1,
      lines: all.slice(0, WHOLE_FILE_LINES),
      totalLines: all.length,
    }
  }
  if (endLine > all.length) {
    throw new CitationError(
      `${citation.file} has ${all.length} lines, but the citation ends at line ${endLine}`,
    )
  }

  const first = Math.max(1, startLine - CONTEXT_LINES)
  const last = Math.min(all.length, endLine + CONTEXT_LINES)
  const lead = leadFor(rel, all, first)
  return {
    file: rel,
    firstLine: first,
    lines: all.slice(first - 1, last),
    ...(lead.length && { lead }),
    highlight: { startLine, endLine },
    totalLines: all.length,
  }
}
