import { execFileSync } from 'node:child_process';
import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';

/** Default for the size above which the user must pick a part, in estimated tokens. */
export const DEFAULT_MAX_TOKENS = 150_000;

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
]);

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
);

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
]);

function isBinary(path: string): boolean {
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.alloc(8000);
    const n = readSync(fd, buf, 0, buf.length, 0);
    return buf.subarray(0, n).includes(0);
  } finally {
    closeSync(fd);
  }
}

function counts(file: string): boolean {
  return !LOCK_FILES.has(basename(file)) && !SKIP_EXT.has(extname(file).toLowerCase());
}

export function trackedFiles(root: string): string[] | undefined {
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
    );
    return out.split('\0').filter(Boolean);
  } catch {
    return undefined;
  }
}

export function walk(root: string, dir = root, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(root, join(dir, entry.name), out);
    } else if (entry.isFile()) {
      out.push(relative(root, join(dir, entry.name)));
    }
  }
  return out;
}

/** Whether a file is one of `paths` or inside one. No paths means the whole Project. */
export function inScope(file: string, paths: string[]): boolean {
  return !paths.length || paths.some((p) => file === p || file.startsWith(`${p}/`));
}

/**
 * Estimated tokens of the code under `root` (or only in `paths`, folders and files):
 * files git tracks or would track (not ignored), minus lock files, images and binaries, characters ÷ 4.
 */
export function estimateTokens(root: string, paths: string[] = []): number {
  const files = (trackedFiles(root) ?? walk(root)).filter((f) => counts(f) && inScope(f, paths));
  let chars = 0;
  for (const file of files) {
    const path = join(root, file);
    try {
      const info = statSync(path);
      const { size } = info;
      if (!info.isFile() || size === 0 || isBinary(path)) continue;
      chars += size; // bytes ≈ characters for source code
    } catch {
      // deleted but still tracked: nothing to count
    }
  }
  return Math.round(chars / 4);
}

/** Text about the code rather than code: no Step of its own. */
const NOT_CODE = /(^|\/)(\.[^/]*|LICENSE[^/]*|[^/]*\.(md|mdx|txt|log|csv|map|snap))$/i;

/** Code files the user may pick on the main screen: no reading, so it stays fast in big Projects. */
export function pickableFiles(root: string): string[] {
  return (trackedFiles(root) ?? walk(root)).filter(
    (f) => counts(f) && !NOT_CODE.test(f) && !f.split('/').some((p) => p.startsWith('.')),
  );
}

/** The code files a run about `paths` should cover, with their number of lines. */
export function codeFiles(root: string, paths: string[] = []): { file: string; lines: number }[] {
  return (trackedFiles(root) ?? walk(root))
    .filter((f) => counts(f) && !NOT_CODE.test(f) && inScope(f, paths))
    .flatMap((file) => {
      const path = join(root, file);
      try {
        if (!statSync(path).isFile() || isBinary(path)) return [];
        const lines = readFileSync(path, 'utf8').trimEnd().split('\n').length;
        return [{ file, lines }];
      } catch {
        return []; // deleted but still tracked
      }
    });
}
