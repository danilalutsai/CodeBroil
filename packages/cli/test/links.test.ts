import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { buildReport, type InterviewRecord, TOPICS_REDECLARED } from '@codebroil/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fixtureProject, startHarness } from './harness.js'

const FILES = { 'a.ts': 'a\n', 'b.ts': 'b\n', 'c.ts': 'c\n', 'd.ts': 'd\n' }
const TOPICS = ['a', 'b', 'c', 'd'].map((n) => ({ name: n.toUpperCase(), files: [`${n}.ts`] }))
const part = (t: string) => ({
  topic: t,
  explanation: `About ${t}.`,
  citations: [{ file: `${t.toLowerCase()}.ts`, startLine: 1, endLine: 1 }],
  keyTerms: [],
})
const cite = (t: string) => [{ file: `${t.toLowerCase()}.ts`, startLine: 1, endLine: 1 }]

describe('Recap and Interview links', () => {
  let project: ReturnType<typeof fixtureProject>
  let h: Awaited<ReturnType<typeof startHarness>>
  beforeEach(async () => {
    project = fixtureProject(FILES)
    h = await startHarness(project.root, 300, undefined, 60_000)
  })
  afterEach(async () => {
    await h.close()
    project.cleanup()
  })

  /** A finished Recap; returns its record id. */
  async function recap(audience = 'senior_dev') {
    await h.agent.call('start_recap', { topics: TOPICS })
    await h.page.start({ audience })
    await h.agent.waitForAnswer()
    const shown = await h.agent.call('show_recap', { parts: ['A', 'B', 'C', 'D'].map(part) })
    expect(shown.text).toContain('keep calling wait_for_answer')
    return (await h.page.state()).recordId ?? ''
  }

  /** A finished Interview of 3 Questions: A good, B weak, C skipped. */
  async function interview() {
    await h.begin(TOPICS, { audience: 'junior_dev', count: 3 })
    for (const [t, verdict] of [
      ['A', 'good'],
      ['B', 'weak'],
      ['C', undefined],
    ] as const) {
      await h.agent.call('ask_question', { topic: t, question: `${t}?`, citations: cite(t) })
      const id = (await h.page.state()).question?.id ?? ''
      if (verdict) await h.page.answer(id, 'an answer')
      else await h.page.skip(id)
      await h.agent.waitForAnswer()
      await h.agent.call('show_feedback', { ...(verdict && { verdict }), strongAnswer: 'x' })
    }
    const done = await h.agent.call('finish_interview', {
      advice: [
        { topic: 'B', text: 'Read b.ts' },
        { topic: 'C', text: 'Read c.ts' },
      ],
    })
    expect(done.text).toContain('study_requested')
    return (await h.page.state()).recordId ?? ''
  }

  it('"Interview me on this" after a Recap starts an Interview on the same Topics, Focus and Audience', async () => {
    const recapId = await recap()
    expect(await h.agent.waitForAnswer()).toEqual({ type: 'still_waiting' })
    expect((await h.page.state()).followUp).toBe('live')

    expect((await h.page.next({ action: 'interview' })).status).toBe(200)
    expect(await h.agent.waitForAnswer()).toEqual({
      type: 'interview_requested',
      topicsCopied: true,
    })

    const state = await h.page.state()
    expect(state).toMatchObject({
      status: 'setup',
      topics: TOPICS,
      preselectedAudience: 'senior_dev',
    })
    expect(state.kind).toBeUndefined()
    expect(state.from).toMatchObject({ id: recapId, kind: 'recap' })
    expect(state.recordId).not.toBe(recapId)

    // The new Interview runs as usual, in its own record
    await h.page.start({ audience: 'senior_dev', count: 3 })
    expect(await h.agent.waitForAnswer()).toMatchObject({ type: 'started', count: 3 })
    await h.agent.call('ask_question', { topic: 'A', question: 'A?', citations: cite('A') })
    const record = JSON.parse(readFileSync(h.recordPath() ?? '', 'utf8')) as InterviewRecord
    expect(record).toMatchObject({ kind: 'interview', from: { id: recapId, kind: 'recap' } })
  })

  it('reading a Recap never changes the Confidence map', async () => {
    await recap()
    await h.agent.waitForAnswer()
    await h.page.next({ action: 'interview' })
    await h.agent.waitForAnswer()
    await h.page.start({ audience: 'senior_dev', count: 3 })
    await h.agent.waitForAnswer()
    await h.agent.call('ask_question', { topic: 'A', question: 'A?', citations: cite('A') })
    await h.page.answer((await h.page.state()).question?.id ?? '', 'x')
    await h.agent.waitForAnswer()
    await h.agent.call('show_feedback', { verdict: 'weak', strongAnswer: 'x' })
    const map = buildReport(await h.page.state())?.topics.map((t) => [t.name, t.color])
    expect(map).toEqual([
      ['A', 'red'],
      ['B', 'grey'],
      ['C', 'grey'],
      ['D', 'grey'],
    ])
  })

  it('"Study this Topic" after a Report starts a one-Topic Recap', async () => {
    const interviewId = await interview()
    await h.agent.waitForAnswer()
    expect((await h.page.next({ action: 'study', topic: 'b' })).status).toBe(200)
    expect(await h.agent.waitForAnswer()).toEqual({
      type: 'study_requested',
      topic: 'B',
      topicsCopied: true,
    })
    const state = await h.page.state()
    expect(state).toMatchObject({
      status: 'setup',
      kind: 'recap',
      topics: [TOPICS[1]],
      preselectedAudience: 'junior_dev',
      from: { id: interviewId, kind: 'interview' },
    })
    await h.page.start({ audience: 'junior_dev' })
    await h.agent.waitForAnswer()
    expect((await h.agent.call('show_recap', { parts: [part('B')] })).isError).toBe(false)
  })

  it('refuses the wrong next step and unknown Topics', async () => {
    await interview()
    await h.agent.waitForAnswer()
    expect((await h.page.next({ action: 'interview' })).status).toBe(409)
    expect((await h.page.next({ action: 'study', topic: 'Z' })).status).toBe(409)
    expect((await h.page.next({ action: 'nap' })).status).toBe(400)
  })

  it("when copied Topics' files are gone, fresh Topics are declared and the record notes it", async () => {
    await recap()
    rmSync(join(project.root, 'b.ts'))
    await h.agent.waitForAnswer()
    await h.page.next({ action: 'interview' })
    const event = await h.agent.call('wait_for_answer')
    expect(event.text).toContain('"topicsCopied":false')
    expect(event.text).toContain('fresh Topics')
    const state = await h.page.state()
    expect(state.topics).toBeUndefined()
    expect(state.note).toBe(TOPICS_REDECLARED)
    const fresh = TOPICS.filter((t) => t.name !== 'B')
    expect((await h.agent.call('start_interview', { topics: fresh })).isError).toBe(true) // 3 Topics, no from
    const four = [...fresh, { name: 'A2', files: ['a.ts'] }]
    expect((await h.agent.call('start_interview', { topics: four })).isError).toBe(false)
    const record = JSON.parse(readFileSync(h.recordPath() ?? '', 'utf8')) as InterviewRecord
    expect(record.events[0]).toMatchObject({ type: 'setup', note: TOPICS_REDECLARED })
  })

  it('after the window, the agent gets closed and the page falls back to copying a prompt', async () => {
    await h.close()
    h = await startHarness(project.root, 300, undefined, 100)
    await recap()
    expect(await h.agent.waitForAnswer()).toEqual({ type: 'closed' })
    expect(await h.agent.waitForAnswer()).toEqual({ type: 'closed' })
    expect((await h.page.state()).followUp).toBe('copy')
    expect((await h.page.next({ action: 'interview' })).status).toBe(409)
  })

  it('a copied prompt links the new session with from, even with fewer Topics', async () => {
    const recapId = await recap()
    const unknown = await h.agent.call('start_recap', { from: 'nope', topics: [TOPICS[0]] })
    expect(unknown.text).toContain('no CodeBroil record with id nope')
    const res = await h.agent.call('start_recap', { from: recapId, topics: [TOPICS[0]] })
    expect(res.isError).toBe(false)
    const state = await h.page.state()
    expect(state).toMatchObject({ kind: 'recap', topics: [TOPICS[0]], from: { id: recapId } })
    expect(state.note).toBeUndefined()
  })
})
