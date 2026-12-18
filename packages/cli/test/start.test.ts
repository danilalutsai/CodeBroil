import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fixtureProject, startHarness } from './harness.js'

const TOPIC = 'Topic 1'

const topics = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `Topic ${i + 1}`, files: ['app.ts'] }))

describe('starting an Interview', () => {
  let project: ReturnType<typeof fixtureProject>
  let h: Awaited<ReturnType<typeof startHarness>>

  beforeEach(async () => {
    project = fixtureProject({ 'app.ts': 'export const x = 1\n', 'util.ts': 'export {}\n' })
    h = await startHarness(project.root)
  })
  afterEach(async () => {
    await h.close()
    project.cleanup()
  })

  it('opens the start screen at once, before Topics are ready', async () => {
    const first = await h.agent.call('start_interview', { audience: 'senior_dev' })
    expect(first.isError).toBe(false)
    expect(first.text).toContain('call start_interview again')
    expect(h.opened).toHaveLength(1)

    const state = await h.page.state()
    expect(state.status).toBe('setup')
    expect(state.topics).toBeUndefined() // the page shows "Preparing Topics…"
    expect(state.preselectedAudience).toBe('senior_dev')
  })

  it('does not let the user start before the Topics arrive', async () => {
    await h.agent.call('start_interview', {})
    expect((await h.page.start({ audience: 'junior_dev', count: 5 })).status).toBe(409)
    expect(await h.agent.waitForAnswer()).toEqual({ type: 'still_waiting' })
  })

  it('sends the choices and that Audience’s rules to the agent when the user presses Start', async () => {
    await h.agent.call('start_interview', {})
    const declared = await h.agent.call('start_interview', { topics: topics(4) })
    expect(declared.text).toContain('wait_for_answer')
    expect((await h.page.state()).topics).toHaveLength(4)

    expect((await h.page.start({ audience: 'non_developer', count: 25 })).status).toBe(200)
    const event = await h.agent.waitForAnswer()
    expect(event).toMatchObject({ type: 'started', audience: 'non_developer', count: 25 })
    if (event.type !== 'started') throw new Error('not started')
    expect(event.rules).toContain('Non-developer')
    expect(event.rules).toContain('Never grade on length')
    expect(event.rules).toContain('another language')
    expect(event.rules).toContain('at most 120 words') // Strong answer limit for Non-developer

    const state = await h.page.state()
    expect(state.status).toBe('waiting_for_question')
    expect(state.interview).toEqual({ audience: 'non_developer', count: 25 })
  })

  it('lets the agent re-declare Topics until Start, then refuses a second start', async () => {
    await h.agent.call('start_interview', { topics: topics(4) })
    await h.agent.call('start_interview', {
      topics: [...topics(4), { name: 'Helpers', files: ['util.ts'] }],
    })
    expect((await h.page.state()).topics?.map((t) => t.name)).toContain('Helpers')

    await h.page.start({ audience: 'recruiter', count: 3 })
    const again = await h.agent.call('start_interview', { topics: topics(4) })
    expect(again.isError).toBe(true)
    expect(again.text).toContain('end or finish the current one')
    expect(h.opened).toHaveLength(1)
  })

  it.each([
    [topics(3), 'too few'],
    [topics(9), 'too many'],
  ])('rejects %#: %s Topics', async (list) => {
    expect((await h.agent.call('start_interview', { topics: list })).isError).toBe(true)
  })

  it('rejects duplicate Topic names and Topic files that do not exist', async () => {
    const dup = [...topics(3), { name: 'topic 1', files: ['app.ts'] }]
    expect((await h.agent.call('start_interview', { topics: dup })).text).toContain('unique')

    const missing = [...topics(3), { name: 'Ghost', files: ['ghost.ts'] }]
    const res = await h.agent.call('start_interview', { topics: missing })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('ghost.ts does not exist')
  })

  it('rejects an invalid choice from the page', async () => {
    await h.agent.call('start_interview', { topics: topics(4) })
    expect((await h.page.start({ audience: 'cto', count: 5 })).status).toBe(400)
    expect((await h.page.start({ audience: 'junior_dev', count: 7 })).status).toBe(400)
  })

  it('refuses a Question before the user pressed Start', async () => {
    await h.agent.call('start_interview', { topics: topics(4) })
    const asked = await h.agent.call('ask_question', {
      topic: TOPIC,
      question: 'Q?',
      citations: [{ file: 'app.ts', startLine: 1, endLine: 1 }],
    })
    expect(asked.isError).toBe(true)
    expect(asked.text).toContain('not pressed Start')
  })
})
