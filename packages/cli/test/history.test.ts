import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RecordSummary, RunRecord } from '@codebroil/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistoryApp } from '../src/page-server.js';
import { FILES, fixtureProject, question, startHarness, times } from './harness.js';

const DIR = 'github.com-me-other';

function fakeRecord(home: string, name: string, patch: Partial<RunRecord>) {
  const at = '2026-12-01T10:00:00.000Z';
  const record: RunRecord = {
    schemaVersion: 2,
    id: name,
    status: 'in_progress',
    project: 'github.com/me/other',
    commit: null,
    dirty: false,
    createdAt: at,
    events: [
      {
        at,
        type: 'started',
        mode: 'learn',
        audience: 'junior_dev',
        count: 5,
        scope: { label: 'src', paths: ['src'] },
      },
    ],
    ...patch,
  };
  mkdirSync(join(home, DIR), { recursive: true });
  const path = join(home, DIR, `${name}.json`);
  writeFileSync(path, JSON.stringify(record));
  return path;
}

describe('History', () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'codebroil-history-'));
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  const get = async (path: string, from = home) => {
    const res = await createHistoryApp(from, undefined).request(path);
    return { status: res.status, body: await res.json() };
  };

  it('lists an Interview with its points, and serves the record', async () => {
    const project = fixtureProject(FILES);
    const h = await startHarness(project.root);
    try {
      await h.begin();
      await h.agent.call('add_questions', { questions: times(5, question) });
      await h.page.answer('right');
      await h.page.answer('wrong');
      await h.page.post('api/end');
      const list = (await get('/api/history', h.home)).body as RecordSummary[];
      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ status: 'ended_early', points: 0.5, reached: 2 });
      const record = await get(`/api/records/${list[0]?.ref}`, h.home);
      expect((record.body as RunRecord).events.at(-1)?.type).toBe('ended');
    } finally {
      await h.close();
      project.cleanup();
    }
  });

  it('marks a record Abandoned when its server is gone, but not while it still runs', async () => {
    const dead = fakeRecord(home, 'dead', { pid: 2 ** 22 + 12345 });
    const createdAt = '2026-12-02T10:00:00.000Z';
    fakeRecord(home, 'live', { pid: process.pid, createdAt });
    const { body } = await get('/api/history');
    expect((body as RecordSummary[]).map((r) => [r.id, r.status])).toEqual([
      ['live', 'in_progress'],
      ['dead', 'abandoned'],
    ]);
    expect(JSON.parse(readFileSync(dead, 'utf8')).status).toBe('abandoned');
  });

  it('skips unreadable and older-format files, and refuses refs outside home', async () => {
    fakeRecord(home, 'ok', {});
    const old = fakeRecord(home, 'old', { schemaVersion: 1 });
    const before = readFileSync(old, 'utf8');
    writeFileSync(join(home, DIR, 'broken.json'), '{ not json');
    expect((await get('/api/history')).body).toHaveLength(1);
    expect(readFileSync(old, 'utf8')).toBe(before);
    expect((await get('/api/records/..%2F..%2Fetc/passwd')).status).toBe(404);
    expect((await get(`/api/records/${DIR}/missing.json`)).status).toBe(404);
    expect((await get(`/api/records/${DIR}/ok.json`)).status).toBe(200);
  });
});
