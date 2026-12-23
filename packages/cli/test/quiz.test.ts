import { type RecordEvent, scoreOf, stateFromEvents } from '@codebroil/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FILES, fixtureProject, question, startHarness, times } from './harness.js';

describe('Interview quiz', () => {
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
  const add = (...questions: unknown[]) => h.agent.call('add_questions', { questions });
  const score = async () => scoreOf(await h.page.state());

  it('gives +1 for right, −0.5 for wrong and 0 for a skip, and ends by itself', async () => {
    await h.begin();
    await add(...times(5, question));
    await h.page.answer('right');
    expect((await score()).points).toBe(1);
    await h.page.answer('wrong');
    expect((await score()).points).toBe(0.5);
    await h.page.answer('skip');
    expect((await score()).points).toBe(0.5);
    await h.page.answer('right');
    await h.page.answer('right');
    expect(await score()).toMatchObject({ points: 2.5, outOf: 5, grade: 'Getting there' });
    expect((await h.page.state()).ended).toBe('completed');
    expect(await h.agent.wait()).toEqual({
      type: 'completed',
      points: 2.5,
      outOf: 5,
      grade: 'Getting there',
    });
  });

  it('shows a hint only when asked, for 0.25 points off whatever the answer gets', async () => {
    await h.begin();
    await add(...times(5, question));
    const hint = async () => {
      const open = (await h.page.state()).questions.find((q) => !q.answer);
      return h.page.post('api/hint', { questionId: open?.id });
    };
    expect((await h.page.state()).questions[0]).not.toHaveProperty('hint');
    expect((await hint()).body.questions[0]).toMatchObject({
      hint: 'Look at line 1.',
      hinted: true,
    });
    await hint(); // a second look is free
    await h.page.answer('right');
    expect((await score()).points).toBe(0.75);
    await hint();
    await h.page.answer('wrong');
    expect((await score()).points).toBe(0);
    await hint();
    await h.page.answer('skip');
    expect(await score()).toMatchObject({ points: -0.25, hinted: 3 });
    expect(h.record().events.filter((e) => e.type === 'hinted')).toHaveLength(3);
  });

  it('refuses a hint that gives the answer away', async () => {
    await h.begin();
    const res = await add(question(1, { hint: 'It is right 1, obviously.' }));
    expect(res.text).toContain('gives the answer away');
  });

  it('starts the next run straight from the result', async () => {
    await h.begin();
    await add(...times(5, question));
    for (let i = 0; i < 5; i++) await h.page.answer('right');
    expect((await h.agent.wait()).type).toBe('completed');
    const again = {
      focus: 'syntax',
      mode: 'learn',
      audience: 'senior_dev',
      count: 5,
      scope: 'src',
    };
    expect((await h.page.post('api/start', again)).body.run).toMatchObject({ focus: 'syntax' });
    expect(await h.agent.wait()).toMatchObject({ type: 'started', focus: 'syntax', mode: 'learn' });
  });

  it('never sends the answer of an open question to the page', async () => {
    await h.begin();
    await add(...times(2, question));
    const after = (await h.page.answer('right')).body;
    expect(after.questions[0]).toMatchObject({ explanation: 'Because line 1 says so.' });
    expect(after.questions[0]?.correct).toBeTypeOf('number');
    expect(after.questions[1]).not.toHaveProperty('correct');
    expect(after.questions[1]).not.toHaveProperty('explanation');
  });

  it('shuffles the options, so the place of the right one says nothing', async () => {
    await h.begin({ count: 50 });
    for (let b = 0; b < 5; b++) await add(...times(10, (i) => question(b * 10 + i)));
    const places = new Set(
      (await h.page.state()).questions.map((q) => q.options.findIndex((o) => /^right/.test(o))),
    );
    expect(places.size).toBeGreaterThan(1);
  });

  it('takes one answer per question', async () => {
    await h.begin();
    await add(...times(2, question));
    const id = (await h.page.state()).questions[0]?.id;
    await h.page.answer('wrong');
    expect((await h.page.post('api/answer', { questionId: id, choice: 0 })).status).toBe(409);
  });

  it('grades an Interview ended early on the questions reached', async () => {
    await h.begin({ count: 10 });
    await add(...times(5, question));
    await h.page.answer('right');
    await h.page.post('api/end');
    expect(await score()).toMatchObject({ points: 1, outOf: 1 });
    expect(await h.agent.wait()).toEqual({ type: 'ended_early' });
    expect((await add(question(9))).text).toContain('has ended');
    expect(h.record().status).toBe('ended_early');
  });

  it('tells the agent how many are left, and never lets it idle meanwhile', async () => {
    await h.begin();
    expect((await add(...times(3, question))).text).toContain('2 more');
    expect((await h.agent.call('wait_for_user')).text).toContain('2 more to send');
    expect((await add(...times(3, (i) => question(i + 3)))).text).toContain('Only 2 more');
    expect((await add(question(4), question(5))).text).toContain('All sent');
  });

  it('refuses questions that are long, give themselves away, repeat or cite badly', async () => {
    await h.begin({ scope: 'src' });
    const refused = async (extra: Record<string, unknown>) => {
      const res = await add(question(1, extra));
      expect(res.isError).toBe(true);
      return res.text;
    };
    const long = 'word '.repeat(41);
    expect(await refused({ question: long })).toContain('at most 40');
    expect(await refused({ correct: long })).toContain('at most 20');
    expect(await refused({ explanation: long + long })).toContain('at most 60');
    expect(
      await refused({ correct: 'right, because the value is assigned on the very first line' }),
    ).toContain('gives it away');
    expect(await refused({ wrong: ['same', 'same', 'other one'] })).toContain('must differ');
    const cite = (file: string, endLine = 1) => ({ citation: { file, startLine: 1, endLine } });
    expect(await refused(cite('src/a.ts', 121))).toContain('at most 120');
    expect(await refused(cite('src/b.ts', 9))).toContain('has 1 lines');
    expect(await refused(cite('packages/api/index.ts'))).toContain('outside the scope');
    expect(await refused(cite('.env'))).toContain('secrets');
    expect(await refused(cite('ignored.ts'))).toContain('ignored by git');
    expect(await refused(cite('../x.ts'))).toContain('outside the Project');
    await add(question(1));
    expect((await add(question(1))).text).toContain('already asked');
    expect((await h.page.state()).questions).toHaveLength(1);
  });

  it('saves everything needed to show the result again', async () => {
    await h.begin();
    await add(...times(5, question));
    await h.page.answer('right');
    await h.page.answer('wrong');
    const saved = stateFromEvents(h.record().events);
    expect(scoreOf(saved)).toEqual(await score());
    expect(saved.questions[1]?.answer).toEqual((await h.page.state()).questions[1]?.answer);
  });

  it('ignores Notes in records from before they were removed', () => {
    const q = { id: 'q1', topic: 't', text: '?', options: ['a', 'b', 'c', 'd'], correct: 0 };
    const old = [
      { type: 'started', mode: 'interview', audience: 'junior_dev', count: 1 },
      { type: 'questions', questions: [q] },
      { type: 'answered', questionId: 'q1', choice: 0, note: 'extra' },
      { type: 'note_graded', questionId: 'q1', accepted: true, comment: 'Yes.' },
      { type: 'ended', reason: 'completed' },
    ] as unknown as RecordEvent[];
    expect(scoreOf(stateFromEvents(old))).toMatchObject({ points: 1, outOf: 1 });
  });
});
