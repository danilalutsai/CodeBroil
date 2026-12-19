import { readFileSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import type { Scope, ScopeOptions } from '@codebroil/shared'
import { allowedFile, CitationError, projectPath } from './excerpt.js'
import { estimateTokens, inScope, trackedFiles, walk } from './size.js'

interface Package {
  name: string
  path: string
}

function projectFiles(root: string): string[] {
  return trackedFiles(root) ?? walk(root)
}

/** Packages of a monorepo: every folder below the root with a package.json. */
function packagesIn(root: string, files: string[]): Package[] {
  return files
    .filter((f) => basename(f) === 'package.json' && dirname(f) !== '.')
    .flatMap((f) => {
      try {
        const { name } = JSON.parse(readFileSync(join(root, f), 'utf8'))
        return typeof name === 'string' ? [{ name, path: dirname(f) }] : []
      } catch {
        return []
      }
    })
}

const tooBig = (what: string, tokens: number, max: number) =>
  new CitationError(
    `${what} is too big (about ${Math.round(tokens / 1000)}k tokens, the limit is ${Math.round(max / 1000)}k). Pick a smaller part.`,
  )

/**
 * Turn what the user typed into paths: folders, files and package names, comma-separated.
 * Empty means the whole Project. Throws CitationError with a message meant for the user.
 */
export async function resolveScope(root: string, text: string, maxTokens: number): Promise<Scope> {
  const parts = text
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p && p !== '.')
  if (!parts.length) {
    const tokens = estimateTokens(root)
    if (tokens > maxTokens) throw tooBig('The whole project', tokens, maxTokens)
    return { label: 'Whole project', paths: [] }
  }
  const files = projectFiles(root)
  const packages = packagesIn(root, files)
  const paths: string[] = []
  for (const part of parts) {
    const pkg = packages.find((p) => p.name === part || p.name.split('/').pop() === part)
    const rel = projectPath(root, part)
    const info = await stat(resolve(root, rel)).catch(() => undefined)
    if (info?.isFile()) paths.push(await allowedFile(root, rel))
    else if (info?.isDirectory()) {
      if (!files.some((f) => inScope(f, [rel]))) {
        throw new CitationError(`"${part}" has no files CodeBroil may show`)
      }
      paths.push(rel)
    } else if (pkg) paths.push(pkg.path)
    else throw new CitationError(`No folder, file or package called "${part}" in this project`)
  }
  const unique = [...new Set(paths)]
  const tokens = estimateTokens(root, unique)
  if (tokens > maxTokens) throw tooBig(`"${unique.join(', ')}"`, tokens, maxTokens)
  return { label: unique.join(', '), paths: unique }
}

/** Packages first, then folders, shallow before deep. */
export function scopeOptions(root: string, maxTokens: number): ScopeOptions {
  const files = projectFiles(root)
  const folders = new Set<string>()
  for (const f of files) {
    for (let d = dirname(f); d !== '.'; d = dirname(d)) if (!d.startsWith('.')) folders.add(d)
  }
  const depth = (p: string) => p.split('/').length
  const byDepth = [...folders].sort((a, b) => depth(a) - depth(b) || a.localeCompare(b))
  return {
    project: basename(resolve(root)),
    wholeAllowed: estimateTokens(root) <= maxTokens,
    suggestions: [...new Set([...packagesIn(root, files).map((p) => p.path), ...byDepth])].slice(
      0,
      200,
    ),
  }
}
