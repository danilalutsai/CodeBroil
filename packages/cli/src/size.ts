import { execFileSync } from 'node:child_process'
import { closeSync, openSync, readdirSync, readSync, statSync } from 'node:fs'
import { basename, extname, join, relative } from 'node:path'

/** Default for the size above which an Interview needs a Focus, in estimated tokens. */
export const DEFAULT_MAX_TOKENS = 150_000

const LOCK_FILES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lockb',
  'bun.lock',
  'npm-shrinkwrap.json',
  'Cargo.lock',
  'poetry.lock',
  'Pipfile.lock',
  'uv.lock',
  'Gemfile.lock',
  'composer.lock',
  'go.sum',
  'mix.lock',
  'pubspec.lock',
  'Podfile.lock',
])

const SKIP_EXT = new Set(
  (
    'png jpg jpeg gif webp avif bmp ico svg tiff psd heic ' +
    'mp3 wav ogg flac mp4 mov avi webm mkv ' +
    'woff woff2 ttf otf eot ' +
    'zip gz tgz bz2 xz 7z rar tar jar war ' +
    'pdf doc docx xls xlsx ppt pptx ' +
    'exe dll so dylib a o class wasm pyc bin dat db sqlite'
  )
    .split(' ')
    .map((e) => `.${e}`),
)

/** Folders never counted when the Project is not a git repo. */
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  'target',
  'vendor',
  'coverage',
])

function isBinary(path: string): boolean {
  const fd = openSync(path, 'r')
  try {
    const buf = Buffer.alloc(8000)
    const n = readSync(fd, buf, 0, buf.length, 0)
    return buf.subarray(0, n).includes(0)
  } finally {
    closeSync(fd)
  }
}

function counts(file: string): boolean {
  return !LOCK_FILES.has(basename(file)) && !SKIP_EXT.has(extname(file).toLowerCase())
}

function trackedFiles(root: string): string[] | undefined {
  try {
    const out = execFileSync(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 256 * 1024 * 1024,
      },
    )
    return out.split('\0').filter(Boolean)
  } catch {
    return undefined
  }
}

function walk(root: string, dir = root, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(root, join(dir, entry.name), out)
    } else if (entry.isFile()) {
      out.push(relative(root, join(dir, entry.name)))
    }
  }
  return out
}

/**
 * Estimated tokens of the code under `root` (or under `within`, a sub-folder):
 * files git tracks or would track (not ignored), minus lock files, images and binaries, characters ÷ 4.
 */
export function estimateTokens(root: string, within?: string): number {
  const prefix = within ? `${within.replace(/\/+$/, '')}/` : ''
  const files = (trackedFiles(root) ?? walk(root)).filter(
    (f) => counts(f) && (!prefix || f.startsWith(prefix)),
  )
  let chars = 0
  for (const file of files) {
    const path = join(root, file)
    try {
      const info = statSync(path)
      const { size } = info
      if (!info.isFile() || size === 0 || isBinary(path)) continue
      chars += size // bytes ≈ characters for source code
    } catch {
      // deleted but still tracked: nothing to count
    }
  }
  return Math.round(chars / 4)
}
