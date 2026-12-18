import { type ChildProcess, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { InterviewRecord, RecordEvent } from '@codebroil/shared'

const BIN = join(import.meta.dirname, '../packages/cli/dist/main.js')

const at = (minute: number) => `2026-12-18T10:${String(minute).padStart(2, '0')}:00.000Z`

/** A finished Senior dev Interview: one weak Answer with a Hint, one skip, Study next advice. */
export function sampleRecord(): InterviewRecord {
  const excerpt = {
    file: 'src/grading.ts',
    firstLine: 1,
    lines: ['export function grade(score: number) {', "  return score > 50 ? 'pass' : 'fail'", '}'],
    highlight: { startLine: 2, endLine: 2 },
  }
  const events: RecordEvent[] = [
    {
      at: at(0),
      type: 'setup',
      topics: [
        { name: 'Grading', files: ['src/grading.ts'] },
        { name: 'Reports', files: ['src/report.ts'] },
        { name: 'Storage', files: ['src/store.ts'] },
        { name: 'Login', files: ['src/login.ts'] },
      ],
    },
    { at: at(1), type: 'started', audience: 'senior_dev', count: 5 },
    {
      at: at(2),
      type: 'question',
      id: 'q1',
      number: 1,
      topic: 'Grading',
      text: 'What happens at exactly 50?',
      excerpts: [excerpt],
    },
    { at: at(3), type: 'hint_requested', questionId: 'q1' },
    { at: at(3), type: 'hint', questionId: 'q1', text: 'Look at the comparison operator.' },
    { at: at(4), type: 'answered', questionId: 'q1', answer: 'It passes.' },
    {
      at: at(5),
      type: 'feedback',
      questionId: 'q1',
      feedback: {
        verdict: 'weak',
        good: [],
        missing: ['50 is not greater than 50, so it fails'],
        excerpts: [excerpt],
        strongAnswer: 'A score of exactly 50 fails, because the check is strictly greater than.',
      },
    },
    {
      at: at(6),
      type: 'question',
      id: 'q2',
      number: 2,
      topic: 'Reports',
      text: 'How is a report built?',
      excerpts: [],
    },
    { at: at(7), type: 'skipped', questionId: 'q2' },
    {
      at: at(8),
      type: 'feedback',
      questionId: 'q2',
      feedback: {
        good: [],
        missing: [],
        excerpts: [],
        strongAnswer: 'It collects the grades and formats them.',
      },
    },
    { at: at(9), type: 'ended', reason: 'ended_early' },
    {
      at: at(10),
      type: 'advice',
      items: [{ topic: 'Grading', text: 'Re-read the boundary check.', files: ['src/grading.ts'] }],
    },
  ]
  return {
    schemaVersion: 1,
    id: 'sample-1',
    kind: 'interview',
    status: 'ended_early',
    project: 'github.com/demo/app',
    commit: 'abc123',
    dirty: false,
    createdAt: at(0),
    events,
  }
}

/** A finished Recap for a Junior dev. */
export function sampleRecap(): InterviewRecord {
  const topics = ['Grading', 'Reports', 'Storage', 'Login'].map((name) => ({
    name,
    files: [`src/${name.toLowerCase()}.ts`],
  }))
  const excerpt = (file: string) => ({
    file,
    firstLine: 1,
    lines: ['export function run() {', '  return 1', '}'],
    highlight: { startLine: 2, endLine: 2 },
  })
  const events: RecordEvent[] = [
    { at: at(20), type: 'setup', kind: 'recap', topics },
    { at: at(21), type: 'started', audience: 'junior_dev' },
    {
      at: at(22),
      type: 'recap',
      parts: topics.map((t) => ({
        topic: t.name,
        explanation: `How ${t.name} works, step by step.`,
        excerpts: [excerpt(t.files[0] ?? '')],
        keyTerms: [{ term: `${t.name} term`, meaning: `What ${t.name} means in plain words.` }],
      })),
    },
  ]
  return {
    schemaVersion: 1,
    id: 'sample-recap',
    kind: 'recap',
    status: 'completed',
    project: 'github.com/demo/app',
    commit: 'abc123',
    dirty: false,
    createdAt: at(20),
    events,
  }
}

export function homeWith(records: InterviewRecord[]) {
  const home = mkdtempSync(join(tmpdir(), 'codebroil-e2e-'))
  for (const r of records) {
    const dir = join(home, r.project.replace(/[^a-zA-Z0-9._-]+/g, '-'))
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, `${r.id}.json`), JSON.stringify(r))
  }
  return { home, cleanup: () => rmSync(home, { recursive: true, force: true }) }
}

/** Runs `codebroil open` and resolves with its URL. */
export function openHistory(home: string): Promise<{ url: string; proc: ChildProcess }> {
  const proc = spawn(process.execPath, [BIN, 'open'], {
    env: { ...process.env, CODEBROIL_HOME: home, CODEBROIL_NO_BROWSER: '1' },
  })
  return new Promise((resolve, reject) => {
    let out = ''
    proc.stdout?.on('data', (chunk) => {
      out += chunk
      const url = /http:\/\/\S+\//.exec(out)?.[0]
      if (url) resolve({ url, proc })
    })
    proc.on('exit', (code) => reject(new Error(`codebroil open exited with ${code}: ${out}`)))
  })
}

/** Serves the built public site (packages/web/dist-site) on a free port. */
export async function serveSite(): Promise<{ url: string; close: () => Promise<void> }> {
  const { createServer } = await import('node:http')
  const { readFile } = await import('node:fs/promises')
  const { extname, normalize } = await import('node:path')
  const root = join(import.meta.dirname, '../packages/web/dist-site')
  const types: Record<string, string> = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
  }
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/')).replace(
      /^(\.\.[/\\])+/,
      '',
    )
    const file = join(root, path.endsWith('/') ? `${path}index.html` : path)
    try {
      const body = await readFile(file)
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const address = server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => new Promise((done) => server.close(() => done())),
  }
}
