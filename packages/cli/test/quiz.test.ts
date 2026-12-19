import { scoreOf, stateFromEvents } from '@codebroil/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FILES, fixtureProject, question, startHarness, times } from './harness.js'

describe('Interview quiz', () => {
  let project: ReturnType<typeof fixtureProject>
  let h: Awaited<ReturnType<typeof startHarness>>
  beforeEach(async () => {
    project = fixtureProject(FILES)
    h = await startHarness(project.root)
  })
  afterEach(async () => {
    await h.close()
    project.cleanup()
  })
  const add = (...questions: unknown[]) => h.agent.call('add_questions', { questions })
  const score = async () => scoreOf(await h.page.state())

  it('gives +1 for right, −0.5 for wrong and 0 for a skip, and ends by itself', async () => {
    await h.begin()
    await add(...times(5, question))
    await h.page.answer('right')
    expect((await score()).points).toBe(1)
    await h.page.answer('wrong')
    expect((await score()).points).toBe(0.5)
    await h.page.answer('skip')
    expect((await score()).points).toBe(0.5)
    await h.page.answer('right')
    await h.page.answer('right')
    expect(await score()).toMatchObject({ points: 2.5, outOf: 5, grade: 'Getting there' })
    expect((await h.page.state()).ended).toBe('completed')
    expect(await h.agent.wait()).toEqual({
      type: 'completed',
      points: 2.5,
      outOf: 5,
      grade: 'Getting there',
    })
  })

  it('never sends the answer of an open question to the page', async () => {
    await h.begin()
    await add(...times(2, question))
    const after = (await h.page.answer('right')).body
    expect(after.questions[0]).toMatchObject({ explanation: 'Because line 1 says so.' })
    expect(after.questions[0]?.correct).toBeTypeOf('number')
    expect(after.questions[1]).not.toHaveProperty('correct')
    expect(after.questions[1]).not.toHaveProperty('explanation')
  })

  it('shuffles the options, so the place of the right one says nothing', async () => {
    await h.begin({ count: 50 })
    for (let b = 0; b < 5; b++) await add(...times(10, (i) => question(b * 10 + i)))
    const places = new Set(
      (await h.page.state()).questions.map((q) => q.options.findIndex((o) => /^right/.test(o))),
    )
    expect(places.size).toBeGreaterThan(1)
  })

  it('adds 0.25 for a Note the agent accepts, without making the user wait', async () => {
    await h.begin()
    await add(...times(5, question))
    await h.page.answer('right', 'It is also used in b')
    const event = await h.agent.wait()
    expect(event).toMatchObject({
      type: 'note_added',
      answer: 'right 1',
      note: 'It is also used in b',
    })
    await h.page.answer('right')
    if (event.type !== 'note_added') return
    const grade = { questionId: event.questionId, accepted: true, comment: 'True and new.' }
    expect((await h.agent.call('grade_note', grade)).isError).toBe(false)
    expect((await score()).points).toBe(2.25)
    expect((await h.agent.call('grade_note', grade)).text).toContain('no Note to grade')
  })

  it('gives nothing for a rejected Note, or for a Note on a wrong answer', async () => {
    await h.begin()
    await add(...times(5, question))
    await h.page.answer('wrong', 'because of b')
    expect(await h.agent.wait()).toEqual({ type: 'still_waiting' })
    await h.page.answer('right', 'just because')
    const event = await h.agent.wait()
    if (event.type !== 'note_added') throw new Error(event.type)
    await h.agent.call('grade_note', {
      questionId: event.questionId,
      accepted: false,
      comment: 'Adds nothing.',
    })
    expect((await score()).points).toBe(0.5)
  })

  it('still grades the Note of the last answer', async () => {
    await h.begin()
    await add(...times(5, question))
    for (let i = 0; i < 4; i++) await h.page.answer('right')
    await h.page.answer('right', 'extra')
    const event = await h.agent.wait()
    if (event.type !== 'note_added') throw new Error(event.type)
    await h.agent.call('grade_note', {
      questionId: event.questionId,
      accepted: true,
      comment: 'Yes.',
    })
    expect(await score()).toMatchObject({ points: 5.25, ratio: 1, grade: 'Interview-ready' })
  })

  it('reports the score as it is when the agent hears of it, Notes included', async () => {
    await h.begin()
    await add(...times(5, question))
    for (let i = 0; i < 4; i++) await h.page.answer('skip')
    await h.page.answer('right', 'extra')
    const event = await h.agent.wait()
    if (event.type !== 'note_added') throw new Error(event.type)
    const graded = await h.agent.call('grade_note', {
      questionId: event.questionId,
      accepted: true,
      comment: 'Yes.',
    })
    expect(graded.text).toContain('1.25 / 5')
    expect(await h.agent.wait()).toMatchObject({ type: 'completed', points: 1.25 })
  })

  it('still grades Notes of a run the user has left, into its own record', async () => {
    await h.begin()
    await add(...times(5, question))
    for (let i = 0; i < 3; i++) await h.page.answer('wrong')
    await h.page.answer('right', 'first note')
    await h.page.answer('right', 'second note')
    const first = await h.agent.wait()
    const old = h.record().id
    await h.page.post('api/next', { mode: 'learn' })
    expect(await h.agent.wait()).toMatchObject({ type: 'started', mode: 'learn' })
    const second = await h.agent.wait()
    expect(second).toMatchObject({ type: 'note_added', note: 'second note' })
    for (const event of [first, second]) {
      if (event.type !== 'note_added') throw new Error(event.type)
      const res = await h.agent.call('grade_note', {
        questionId: event.questionId,
        accepted: true,
        comment: 'Yes.',
      })
      expect(res.isError).toBe(false)
    }
    expect((await h.page.state()).run?.mode).toBe('learn')
    expect(h.record().id).not.toBe(old)
    expect(h.record().events.map((e) => e.type)).toEqual(['started'])
    expect(h.saved(old).events.filter((e) => e.type === 'note_graded')).toHaveLength(2)
  })

  it('takes one answer per question', async () => {
    await h.begin()
    await add(...times(2, question))
    const id = (await h.page.state()).questions[0]?.id
    await h.page.answer('wrong')
    expect((await h.page.post('api/answer', { questionId: id, choice: 0 })).status).toBe(409)
  })

  it('grades an Interview ended early on the questions reached', async () => {
    await h.begin({ count: 10 })
    await add(...times(5, question))
    await h.page.answer('right')
    await h.page.post('api/end')
    expect(await score()).toMatchObject({ points: 1, outOf: 1 })
    expect(await h.agent.wait()).toEqual({ type: 'ended_early' })
    expect((await add(question(9))).text).toContain('has ended')
    expect(h.record().status).toBe('ended_early')
  })

  it('tells the agent how many are left, and never lets it idle meanwhile', async () => {
    await h.begin()
    expect((await add(...times(3, question))).text).toContain('2 more')
    expect((await h.agent.call('wait_for_user')).text).toContain('2 more to send')
    expect((await add(...times(3, (i) => question(i + 3)))).text).toContain('Only 2 more')
    expect((await add(question(4), question(5))).text).toContain('All sent')
  })

  it('refuses questions that are long, give themselves away, repeat or cite badly', async () => {
    await h.begin({ scope: 'src' })
    const refused = async (extra: Record<string, unknown>) => {
      const res = await add(question(1, extra))
      expect(res.isError).toBe(true)
      return res.text
    }
    const long = 'word '.repeat(31)
    expect(await refused({ question: long })).toContain('at most 30')
    expect(await refused({ correct: long })).toContain('at most 18')
    expect(await refused({ explanation: long + long })).toContain('at most 35')
    expect(
      await refused({ correct: 'right, because the value is assigned on the very first line' }),
    ).toContain('gives it away')
    expect(await refused({ wrong: ['same', 'same', 'other one'] })).toContain('must differ')
    const cite = (file: string, endLine = 1) => ({ citation: { file, startLine: 1, endLine } })
    expect(await refused(cite('src/a.ts', 21))).toContain('at most 20')
    expect(await refused(cite('src/b.ts', 9))).toContain('has 1 lines')
    expect(await refused(cite('packages/api/index.ts'))).toContain('outside the scope')
    expect(await refused(cite('.env'))).toContain('secrets')
    expect(await refused(cite('ignored.ts'))).toContain('ignored by git')
    expect(await refused(cite('../x.ts'))).toContain('outside the Project')
    await add(question(1))
    expect((await add(question(1))).text).toContain('already asked')
    expect((await h.page.state()).questions).toHaveLength(1)
  })

  it('saves everything needed to show the result again', async () => {
    await h.begin()
    await add(...times(5, question))
    await h.page.answer('right')
    await h.page.answer('wrong')
    const saved = stateFromEvents(h.record().events)
    expect(scoreOf(saved)).toEqual(await score())
    expect(saved.questions[1]?.answer).toEqual((await h.page.state()).questions[1]?.answer)
  })
})
