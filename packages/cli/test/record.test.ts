import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { normalizeRemote } from '../src/store.js';
import { fixtureProject, question, startHarness } from './harness.js';

const SOURCE = Array.from({ length: 30 }, (_, i) => `const v${i + 1} = ${i + 1}`).join('\n');

describe('the record', () => {
  let project: ReturnType<typeof fixtureProject>;
  let h: Awaited<ReturnType<typeof startHarness>>;
  beforeEach(async () => {
    project = fixtureProject({ 'grading.ts': `${SOURCE}\n` });
    const git = (...args: string[]) => execFileSync('git', args, { cwd: project.root });
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '.');
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'init');
    git('remote', 'add', 'origin', 'https://me:tok3n@GitHub.com/me/app.git');
    h = await startHarness(project.root);
  });
  afterEach(async () => {
    await h.close();
    project.cleanup();
  });
  const oneQuestion = async () => {
    await h.begin();
    const citation = { file: 'grading.ts', startLine: 15, endLine: 15 };
    await h.agent.call('add_questions', { questions: [question(1, { citation })] });
  };

  it('lives in the home folder by Project, without credentials, written after every event', async () => {
    await oneQuestion();
    // Reading through home proves where it is
    expect(readdirSync(join(h.home, 'github.com-me-app'))).toHaveLength(1);
    const record = h.record();
    expect(record).toMatchObject({
      schemaVersion: 2,
      status: 'in_progress',
      project: 'github.com/me/app',
      dirty: false,
    });
    expect(record.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(JSON.stringify(record)).not.toContain('tok3n');
    expect(record.events.map((e) => e.type)).toEqual(['started', 'questions']);
    await h.page.answer('right');
    expect(h.record().events.at(-1)?.type).toBe('answered');
  });

  it('stores only the cited excerpts, never whole files', async () => {
    await oneQuestion();
    const saved = JSON.stringify(h.record());
    expect(saved).toContain('const v15 = 15');
    expect(saved).not.toContain('const v30');
  });

  it('marks the dirty flag when the working tree has changes', async () => {
    execFileSync('sh', ['-c', 'echo change >> grading.ts'], { cwd: project.root });
    await oneQuestion();
    expect(h.record().dirty).toBe(true);
  });

  it('reopens the page on request, and refuses before there is one', async () => {
    expect((await h.agent.call('open_page')).isError).toBe(true);
    await oneQuestion();
    expect((await h.agent.call('open_page')).isError).toBe(false);
    expect(h.opened).toHaveLength(2);
  });
});

describe('Project key', () => {
  it.each([
    ['git@github.com:Me/App.git', 'github.com/Me/App'],
    ['https://github.com/Me/App.git', 'github.com/Me/App'],
    ['https://user:secret@github.com/Me/App', 'github.com/Me/App'],
    ['ssh://git@github.com/Me/App.git', 'github.com/Me/App'],
    ['ssh://git@gitlab.example.com:2222/team/app.git', 'gitlab.example.com/team/app'],
  ])('%s → %s', (url, key) => {
    expect(normalizeRemote(url)).toBe(key);
  });

  it('uses the folder when there is no remote', async () => {
    const project = fixtureProject({ 'a.ts': 'x\n' });
    const h = await startHarness(project.root);
    try {
      await h.begin();
      const record = h.record();
      expect(record.project).toBe(project.root);
      expect(record.commit).toBeNull();
    } finally {
      await h.close();
      project.cleanup();
    }
  });
});
