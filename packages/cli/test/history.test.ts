import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { InterviewRecord, RecordSummary } from '@codebroil/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHistoryApp } from '../src/page-server.js'
import { fixtureProject, startHarness } from './harness.js'

const TOPICS = ['A', 'B', 'C', 'D'].map((name) => ({ name, files: ['a.ts'] }))

function fakeRecord(home: string, name: string, patch: Partial<InterviewRecord>) {
  const record: InterviewRecord = {
    schemaVersion: 1,
    id: name,
    kind: 'interview',
    status: 'in_progress',
    project: 'github.com/me/other',
    commit: null,
    dirty: false,
    createdAt: '2026-12-01T10:00:00.000Z',
    events: [{ at: '2026-12-01T10:00:00.000Z', type: 'setup', topics: TOPICS }],
    ...patch,
  }
  mkdirSync(join(home, 'github.com-me-other'), { recursive: true })
  const path = join(home, 'github.com-me-other', `${name}.json`)
  writeFileSync(path, JSON.stringify(record))
  return path
}

describe('History viewer', () => {
  let home: string
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'codebroil-history-'))
  })
  afterEach(() => rmSync(home, { recursive: true, force: true }))

  const get = async (path: string) => {
    const res = await createHistoryApp(home, undefined).request(path)
    return { status: res.status, body: await res.json() }
  }

  it('lists a finished Interview with its Audience and Outcomes, and serves the record', async () => {
    const project = fixtureProject({ 'a.ts': 'x\n' })
    const h = await startHarness(project.root)
    try {
      await h.begin(TOPICS, { audience: 'recruiter', count: 3 })
      await h.agent.call('ask_question', {
        topic: 'A',
        question: 'Q?',
        citations: [{ file: 'a.ts', startLine: 1, endLine: 1 }],
      })
      const id = (await h.page.state()).question?.id ?? ''
      await h.page.skip(id)
      await h.agent.waitForAnswer()
      await h.agent.call('show_feedback', { strongAnswer: 'x' })
      await h.page.end()
      home = h.home
      const { body } = await get('/api/history')
      const list = body as RecordSummary[]
      expect(list).toHaveLength(1)
      expect(list[0]).toMatchObject({
        status: 'ended_early',
        audience: 'recruiter',
        count: 3,
        reached: 1,
        project: project.root,
      })
      const record = await get(`/api/records/${list[0]?.ref}`)
      expect(record.status).toBe(200)
      expect((record.body as InterviewRecord).events.at(-1)?.type).toBe('ended')
    } finally {
      await h.close()
      project.cleanup()
    }
  })

  it('marks a record Abandoned when its server is gone, but not while it still runs', async () => {
    const dead = fakeRecord(home, 'dead', { pid: 2 ** 22 + 12345 })
    const live = fakeRecord(home, 'live', {
      pid: process.pid,
      createdAt: '2026-12-02T10:00:00.000Z',
    })
    const { body } = await get('/api/history')
    expect((body as RecordSummary[]).map((r) => [r.id, r.status])).toEqual([
      ['live', 'in_progress'],
      ['dead', 'abandoned'],
    ])
    expect(JSON.parse(readFileSync(dead, 'utf8')).status).toBe('abandoned')
    expect(JSON.parse(readFileSync(live, 'utf8')).status).toBe('in_progress')
  })

  it('refuses refs outside home and skips unreadable files', async () => {
    fakeRecord(home, 'ok', {})
    writeFileSync(join(home, 'github.com-me-other', 'broken.json'), '{ not json')
    expect((await get('/api/history')).body).toHaveLength(1)
    expect((await get('/api/records/..%2F..%2Fetc/passwd')).status).toBe(404)
    expect((await get('/api/records/github.com-me-other/missing.json')).status).toBe(404)
    expect((await get('/api/records/github.com-me-other/ok.json')).status).toBe(200)
  })

  it('says which mode it is in', async () => {
    expect((await get('/api/mode')).body).toEqual({ mode: 'history' })
  })
})
