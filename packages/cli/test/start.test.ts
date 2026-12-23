import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FILES, fixtureProject, question, startHarness, times } from './harness.js';

describe('starting', () => {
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

  it('opens the main screen once, with what the user said in chat preselected', async () => {
    await h.agent.call('start_session', { audience: 'senior_dev' });
    await h.agent.call('start_session', { mode: 'learn' });
    expect(h.opened).toHaveLength(1);
    expect(await h.page.state()).toMatchObject({
      status: 'home',
      preselect: { audience: 'senior_dev', mode: 'learn' },
    });
  });

  it('tells the agent what the user picked, with rules for that level and mode', async () => {
    const event = await h.begin({ scope: 'src', audience: 'non_developer', count: 20 });
    expect(event).toMatchObject({
      mode: 'interview',
      audience: 'non_developer',
      count: 20,
      scope: { label: 'src', paths: ['src'] },
    });
    expect(event.rules).toContain('No programming terms');
    expect(event.rules).toContain('tricky');
  });

  it('accepts folders, files and package names as the part to cover', async () => {
    const event = await h.begin({ scope: 'src/b.ts, @demo/api' });
    expect(event.scope.paths).toEqual(['src/b.ts', 'packages/api']);
  });

  it('explains a part it cannot use, and lets the user try again', async () => {
    await h.agent.call('start_session');
    const start = (scope: string) =>
      h.page.post('api/start', {
        focus: 'architecture',
        mode: 'learn',
        audience: 'junior_dev',
        count: 5,
        scope,
      });
    expect((await start('nope')).body.error).toContain('No folder, file or package called "nope"');
    expect((await start('../')).body.error).toContain('outside the Project');
    expect((await start('.env')).body.error).toContain('secrets');
    expect((await start('src')).status).toBe(200);
  });

  it('offers only 5, 10, 20 or 50', async () => {
    await h.agent.call('start_session');
    const start = (count: number) =>
      h.page.post('api/start', {
        focus: 'architecture',
        mode: 'learn',
        audience: 'junior_dev',
        count,
        scope: '',
      });
    expect((await start(3)).status).toBe(400);
    expect((await start(50)).status).toBe(200);
  });

  it('offers the code files to pick from, without secrets or ignored files', async () => {
    await h.agent.call('start_session');
    const { wholeAllowed, files } = await h.page.get('api/scopes');
    expect(wholeAllowed).toBe(true);
    expect([...files].sort()).toEqual([
      'packages/api/index.ts',
      'packages/api/package.json',
      'src/a.ts',
      'src/b.ts',
    ]);
  });

  it('asks for a smaller part when the code is too big', async () => {
    await h.close();
    h = await startHarness(project.root, { maxTokens: 100 });
    await h.agent.call('start_session');
    const start = (scope: string) =>
      h.page.post('api/start', {
        focus: 'architecture',
        mode: 'learn',
        audience: 'junior_dev',
        count: 5,
        scope,
      });
    expect((await h.page.get('api/scopes')).wholeAllowed).toBe(false);
    expect((await start('')).body.error).toContain('too big');
    expect((await start('src')).body.error).toContain('too big');
    expect((await start('src/b.ts')).status).toBe(200);
  });

  it('refuses content before Start, and of the other mode', async () => {
    await h.agent.call('start_session');
    const early = await h.agent.call('add_questions', { questions: times(1, question) });
    expect(early.text).toContain('has not pressed Start');
    await h.page.post('api/start', {
      focus: 'architecture',
      mode: 'learn',
      audience: 'junior_dev',
      count: 5,
      scope: '',
    });
    await h.agent.wait();
    const other = await h.agent.call('add_questions', { questions: times(1, question) });
    expect(other.text).toContain('use add_steps');
  });
});
