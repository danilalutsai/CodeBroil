import type { Run, RunRecord } from '@codebroil/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectedWait } from '../src/wait.js';
import { FILES, fixtureProject, question, startHarness } from './harness.js';

const run = (extra: Partial<Run> = {}): Run => ({
  focus: 'architecture',
  mode: 'interview',
  audience: 'junior_dev',
  count: 5,
  scope: { label: 'src', paths: ['src'] },
  lines: 2000,
  ...extra,
});

/** An earlier run whose first batch came `seconds` after Start. */
function past(seconds: number, extra: Partial<Run> = {}, n = 0): RunRecord {
  const start = Date.parse('2026-12-01T10:00:00.000Z') + n * 3_600_000;
  return {
    schemaVersion: 2,
    id: `r${n}`,
    status: 'completed',
    project: 'p',
    commit: null,
    dirty: false,
    createdAt: new Date(start).toISOString(),
    events: [
      { at: new Date(start).toISOString(), type: 'started', ...run(extra) },
      { at: new Date(start + seconds * 1000).toISOString(), type: 'questions', questions: [] },
    ],
  };
}

describe('the waiting estimate', () => {
  it('without earlier runs, guesses from the size of the part', () => {
    const small = expectedWait(run({ lines: 100 }), []);
    const big = expectedWait(run({ lines: 50_000 }), []);
    expect(small).toBeGreaterThanOrEqual(10_000);
    expect(big).toBeGreaterThan(small);
    expect(expectedWait(run({ lines: 10_000_000 }), [])).toBe(10 * 60_000);
  });

  it('goes by earlier runs of the same mode, scaled to the size', () => {
    const history = [past(40, {}, 1), past(60, {}, 2), past(50, {}, 3)];
    expect(expectedWait(run(), history)).toBe(50_000);
    // Twice the lines (plus the fixed offset): proportionally longer.
    expect(expectedWait(run({ lines: 6000 }), history)).toBe(100_000);
  });

  it('ignores runs of the other mode and runs built on another one', () => {
    const history = [
      past(200, { mode: 'learn' }, 1),
      past(200, { mode: 'learn' }, 2),
      past(200, { basedOn: [] }, 3),
    ];
    expect(expectedWait(run({ lines: 0 }), history)).toBe(25_000);
  });
});

describe('waiting on the page', () => {
  let project: ReturnType<typeof fixtureProject>;
  let h: Awaited<ReturnType<typeof startHarness>>;
  beforeEach(async () => {
    project = fixtureProject(FILES);
    h = await startHarness(project.root);
  });
  afterEach(async () => {
    await h.close();
    project.cleanup();
  });

  it('says how long the first Question takes, until it is there', async () => {
    await h.begin({ scope: 'src' });
    const state = await h.page.state();
    expect(state.run?.lines).toBe(41);
    expect(state.waiting?.expectMs).toBeGreaterThanOrEqual(10_000);
    expect(Date.parse(state.waiting?.since ?? '')).toBeLessThanOrEqual(Date.now());
    await h.agent.call('add_questions', { questions: [question(1)] });
    expect((await h.page.state()).waiting).toBeUndefined();
  });

  it('lists past runs from the main page too', async () => {
    await h.begin({ scope: 'src' });
    const list = (await h.page.get('api/history')) as { ref: string; id: string }[];
    expect(list).toHaveLength(1);
    const record = (await h.page.get(`api/records/${list[0]?.ref}`)) as RunRecord;
    expect(record.id).toBe(list[0]?.id);
  });

  it('answers an unknown API route with JSON, never with the page', async () => {
    await h.agent.call('start_session');
    const res = await fetch(new URL('api/nothing', h.opened[0]));
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('json');
  });

  it('reads whole files for a past run of this Project, and only the files it cites', async () => {
    await h.begin({ scope: 'src' });
    await h.agent.call('add_questions', { questions: [question(1)] });
    const [past] = (await h.page.get('api/history')) as { ref: string }[];
    const ref = encodeURIComponent(past?.ref ?? '');
    expect((await h.page.get(`api/file?path=src/a.ts&record=${ref}`)).lines).toHaveLength(40);
    expect(await h.page.get(`api/file?path=src/b.ts&record=${ref}`)).toEqual({
      error: 'Not available',
    });
  });
});
