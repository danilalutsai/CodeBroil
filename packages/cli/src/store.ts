import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { type InterviewRecord, type RecordSummary, stateFromEvents } from '@codebroil/shared'

/** Where records live: never inside the Project (ADR 0003). */
export function codebroilHome(): string {
  return process.env.CODEBROIL_HOME ?? join(homedir(), '.codebroil')
}

function git(root: string, args: string[]): string | undefined {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return undefined
  }
}

/**
 * One name for a git remote whatever its form: SSH and HTTPS give the same key,
 * and credentials never survive. `git@github.com:me/app.git` → `github.com/me/app`.
 */
export function normalizeRemote(url: string): string {
  let host: string
  let path: string
  const scp = /^(?:[^@/]+@)?([^:/]+):(?!\/\/)(.+)$/.exec(url)
  if (scp?.[1] && scp[2] && !/^[a-z]+:\/\//i.test(url)) {
    host = scp[1]
    path = scp[2]
  } else {
    try {
      const u = new URL(url)
      host = u.hostname
      path = u.pathname
    } catch {
      return url.replace(/\/\/[^@/]*@/, '//') // unknown form: still drop credentials
    }
  }
  const cleanPath = path
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/, '')
  return `${host.toLowerCase()}/${cleanPath}`
}

/** The Project's key: its git remote (origin first) or, without one, its folder. */
export function projectKey(root: string): string {
  const remotes = git(root, ['remote'])?.split('\n').filter(Boolean) ?? []
  const name = remotes.includes('origin') ? 'origin' : remotes[0]
  const url = name && git(root, ['remote', 'get-url', name])
  return url ? normalizeRemote(url) : resolve(root)
}

/** A folder name for a Project key. */
export function projectDir(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'project'
}

export function gitSnapshot(root: string): { commit: string | null; dirty: boolean } {
  const commit = git(root, ['rev-parse', 'HEAD']) ?? null
  const status = git(root, ['status', '--porcelain'])
  return { commit, dirty: Boolean(status) }
}

/** Writes one Interview record, replacing the file atomically so a crash never leaves half a record. */
export class RecordFile {
  readonly path: string

  constructor(home: string, record: InterviewRecord) {
    const dir = join(home, projectDir(record.project))
    mkdirSync(dir, { recursive: true })
    const stamp = record.createdAt.replace(/[:.]/g, '-')
    this.path = join(dir, `${stamp}-${record.id.slice(0, 8)}.json`)
  }

  write(record: InterviewRecord): void {
    const tmp = `${this.path}.tmp`
    writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`)
    renameSync(tmp, this.path)
  }
}

function alive(pid: number | undefined): boolean {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM' // exists, owned by someone else
  }
}

interface Found {
  ref: string
  path: string
  record: InterviewRecord
}

/** Every readable record under home. Unreadable files are skipped, never fatal. */
export function findRecords(home: string): Found[] {
  const out: Found[] = []
  let dirs: string[] = []
  try {
    dirs = readdirSync(home, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  } catch {
    return out
  }
  for (const dir of dirs) {
    for (const file of readdirSync(join(home, dir)).filter((f) => f.endsWith('.json'))) {
      const path = join(home, dir, file)
      try {
        const record = JSON.parse(readFileSync(path, 'utf8')) as InterviewRecord
        if (
          (record.kind === 'interview' || record.kind === 'recap') &&
          Array.isArray(record.events)
        ) {
          out.push({ ref: `${dir}/${file}`, path, record })
        }
      } catch {
        // half-written or foreign file: ignore
      }
    }
  }
  return out
}

/** Records still "in progress" whose server is gone become Abandoned. Returns how many. */
export function markAbandoned(home: string): number {
  let n = 0
  for (const { path, record } of findRecords(home)) {
    if (record.status !== 'in_progress' || alive(record.pid)) continue
    record.status = 'abandoned'
    const tmp = `${path}.tmp`
    writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`)
    renameSync(tmp, path)
    n++
  }
  return n
}

export function listRecords(home: string): RecordSummary[] {
  return findRecords(home)
    .map(({ ref, record }) => {
      const state = stateFromEvents(record.events)
      return {
        ref,
        id: record.id,
        project: record.project,
        createdAt: record.createdAt,
        status: record.status,
        kind: record.kind,
        ...(state.interview && { audience: state.interview.audience }),
        ...(state.interview?.count && { count: state.interview.count }),
        reached: state.outcomes?.length ?? 0,
      }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** One record by its ref, or undefined if the ref is not a record file under home. */
export function readRecord(home: string, ref: string): InterviewRecord | undefined {
  const parts = ref.split('/')
  if (parts.length !== 2 || parts.some((p) => !p || p === '.' || p === '..' || p.includes('\\'))) {
    return undefined
  }
  if (!parts[1]?.endsWith('.json')) return undefined
  return findRecords(home).find((f) => f.ref === ref)?.record
}
