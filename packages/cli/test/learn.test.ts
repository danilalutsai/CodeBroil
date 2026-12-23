import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FILES, fixtureProject, question, startHarness, step, times } from './harness.js';

describe('Learn, and the run after it', () => {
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
  const add = (...steps: unknown[]) => h.agent.call('add_steps', { steps });
  const learn = async () => {
    await h.begin({ mode: 'learn', scope: 'src', audience: 'senior_dev' });
    await add(...times(5, step));
    return (await h.page.state()).recordId;
  };

  it('shows steps as they arrive, and is complete with the last one', async () => {
    const event = await h.begin({ mode: 'learn' });
    expect(event.rules).toContain('add_steps');
    await add(step(1), step(2));
    expect(await h.page.state()).toMatchObject({
      status: 'active',
      steps: [{ title: 'Step 1' }, {}],
    });
    await add(step(3), step(4), step(5));
    expect((await h.page.state()).ended).toBe('completed');
    expect(h.record().status).toBe('completed');
  });

  it('allows the same amount of text at any level', async () => {
    await h.begin({ mode: 'learn', audience: 'non_developer' });
    const long = await add(step(1, { explanation: 'word '.repeat(111) }));
    expect(long.text).toContain('at most 110');
    expect((await add(step(1, { explanation: 'word '.repeat(110) }))).isError).toBe(false);
    const terms = times(3, (i) => ({ term: `t${i}`, meaning: 'm' }));
    expect((await add(step(1, { keyTerms: terms }))).isError).toBe(true);
  });

  it('"Yes, quiz me" starts an Interview on exactly what was explained', async () => {
    const id = await learn();
    expect(await h.agent.wait()).toEqual({ type: 'still_waiting' });
    expect((await h.page.state()).next).toBe('live');
    expect((await h.page.post('api/next', { mode: 'interview' })).status).toBe(200);
    const event = await h.agent.wait();
    expect(event).toMatchObject({
      type: 'started',
      mode: 'interview',
      audience: 'senior_dev',
      count: 5,
      scope: { paths: ['src'] },
    });
    if (event.type !== 'started') return;
    expect(event.basedOn).toHaveLength(5);
    expect(event.basedOn?.[0]).toEqual({
      title: 'Step 1',
      text: 'Explains 1.',
      file: 'src/a.ts',
      startLine: 1,
      endLine: 2,
    });
    expect(h.record().events[0]).toMatchObject({ from: { id, mode: 'learn' } });
  });

  it('reaches an agent that is waiting at that very moment', async () => {
    await learn();
    const waiting = h.agent.wait();
    await h.page.post('api/next', { mode: 'interview' });
    expect((await waiting).type).toBe('started');
  });

  it('"Learn what I missed" covers wrong and skipped questions only', async () => {
    await h.begin();
    await h.agent.call('add_questions', { questions: times(5, question) });
    for (const how of ['right', 'skip', 'wrong', 'right', 'right'] as const)
      await h.page.answer(how);
    await h.agent.wait();
    await h.page.post('api/next', { mode: 'learn' });
    const event = await h.agent.wait();
    if (event.type !== 'started') throw new Error(event.type);
    expect(event.count).toBe(2);
    expect(event.basedOn?.map((b) => b.text)).toEqual([
      'What is value 3? right 3',
      'What is value 2? right 2',
    ]);
  });

  it('closes after a while; a pasted prompt with the record id then starts the same run', async () => {
    await h.close();
    h = await startHarness(project.root, { nextMs: 100 });
    const id = await learn();
    expect(await h.agent.wait()).toEqual({ type: 'closed' });
    expect((await h.page.state()).next).toBe('copy');
    expect((await h.page.post('api/next', { mode: 'interview' })).status).toBe(409);
    expect(
      (await h.agent.call('start_session', { from: 'nope', mode: 'interview' })).text,
    ).toContain('no record');
    await h.agent.call('start_session', { from: id, mode: 'interview' });
    expect(await h.agent.wait()).toMatchObject({ type: 'started', mode: 'interview' });
  });

  it('refuses the next run when its files are gone', async () => {
    await learn();
    await h.agent.wait();
    rmSync(join(project.root, 'src'), { recursive: true });
    const res = await h.page.post('api/next', { mode: 'interview' });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('No folder, file or package called "src"');
  });

  it('goes back to the main screen for something else', async () => {
    await learn();
    await h.page.post('api/home');
    expect((await h.page.state()).status).toBe('home');
    await h.page.post('api/start', {
      focus: 'architecture',
      mode: 'interview',
      audience: 'recruiter',
      count: 10,
      scope: '',
    });
    expect(await h.agent.wait()).toMatchObject({ type: 'started', audience: 'recruiter' });
  });

  it('can be left half-way; what the agent still sends for it is refused', async () => {
    await h.begin({ mode: 'learn', scope: 'src' });
    await add(step(1));
    const { recordId = '' } = await h.page.state();
    expect((await h.page.post('api/home')).body.status).toBe('home');
    expect(h.saved(recordId).status).toBe('ended_early');
    expect((await add(step(2))).text).toContain('No run is open');

    await h.page.post('api/start', {
      focus: 'architecture',
      mode: 'learn',
      audience: 'recruiter',
      count: 5,
      scope: '',
    });
    expect((await add(step(2))).text).toContain('started another run');
    expect((await h.page.state()).steps).toEqual([]);
    expect(await h.agent.wait()).toMatchObject({ type: 'started', audience: 'recruiter' });
    expect((await add(step(1))).isError).toBe(false);
  });

  it('tells an agent that waits when the user leaves', async () => {
    await h.begin();
    await h.page.post('api/home');
    expect((await h.agent.wait()).type).toBe('ended_early');
    expect((await h.agent.wait()).type).toBe('still_waiting');
  });

  it('says so when no agent picks up the run', async () => {
    await h.agent.call('start_session');
    const start = {
      focus: 'architecture',
      mode: 'learn',
      audience: 'recruiter',
      count: 5,
      scope: '',
    };
    expect((await h.page.post('api/start', start)).body.unheard).toBe(true);
    expect((await h.agent.wait()).type).toBe('started');
    expect((await h.page.state()).unheard).toBeUndefined();
  });
});
