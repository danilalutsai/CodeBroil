import { readFileSync } from 'node:fs'
import type { InterviewRecord, RecordSummary } from '@codebroil/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listRecords } from '../src/store.js'
import { fixtureProject, startHarness } from './harness.js'

const FILES = {
  'a.ts': 'export const a = 1\nexport const b = 2\n',
  'b.ts': 'export const c = 3\n',
  'c.ts': 'export const d = 4\n',
  'd.ts': 'export const e = 5\n',
}
const TOPICS = ['a', 'b', 'c', 'd'].map((n) => ({ name: n.toUpperCase(), files: [`${n}.ts`] }))
const part = (topic: string, extra: Record<string, unknown> = {}) => ({
  topic,
  explanation: `${topic} holds one constant.`,
  citations: [{ file: `${topic.toLowerCase()}.ts`, startLine: 1, endLine: 1 }],
  keyTerms: [{ term: 'constant', meaning: 'A value that never changes.' }],
  ...extra,
})
const ALL = () => ['A', 'B', 'C', 'D'].map((t) => part(t))

describe('Recap', () => {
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

  async function startRecap(audience = 'non_developer') {
    expect((await h.agent.call('start_recap', { topics: TOPICS })).isError).toBe(false)
    expect((await h.page.start({ audience })).status).toBe(200)
    return h.agent.waitForAnswer()
  }

  it('uses the start screen without a count, and sends the Recap rules with started', async () => {
    expect((await h.agent.call('start_recap', {})).isError).toBe(false)
    expect(await h.page.state()).toMatchObject({ status: 'setup', kind: 'recap' })
    await h.agent.call('start_recap', { topics: TOPICS })
    await h.page.start({ audience: 'senior_dev' })
    const event = await h.agent.waitForAnswer()
    expect(event).toMatchObject({ type: 'started', audience: 'senior_dev' })
    expect(event).not.toHaveProperty('count')
    if (event.type !== 'started') throw new Error()
    expect(event.rules).toContain('Recap for: Senior dev')
    expect(event.rules).toContain('at most 400 words')
    expect(event.rules).toContain('at most 8 per part')
    expect((await h.page.state()).status).toBe('waiting_for_recap')
  })

  it('shows every part with its excerpts and Key terms, and saves it as a Recap record', async () => {
    await startRecap()
    const res = await h.agent.call('show_recap', { parts: ALL() })
    expect(res.isError).toBe(false)
    const state = await h.page.state()
    expect(state.status).toBe('recap')
    expect(state.recap?.map((p) => p.topic)).toEqual(['A', 'B', 'C', 'D'])
    expect(state.recap?.[0]?.excerpts[0]?.highlight).toEqual({ startLine: 1, endLine: 1 })
    expect(state.recap?.[0]?.keyTerms).toEqual([
      { term: 'constant', meaning: 'A value that never changes.' },
    ])

    const record = JSON.parse(readFileSync(h.recordPath() ?? '', 'utf8')) as InterviewRecord
    expect(record).toMatchObject({ kind: 'recap', status: 'completed' })
    const [listed] = listRecords(h.home) as RecordSummary[]
    expect(listed).toMatchObject({ kind: 'recap', status: 'completed', audience: 'non_developer' })
    expect(listed).not.toHaveProperty('count')
  })

  it('rejects a Recap before the user pressed Start', async () => {
    await h.agent.call('start_recap', { topics: TOPICS })
    const res = await h.agent.call('show_recap', { parts: ALL() })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('has not pressed Start')
  })

  it('needs exactly one part per declared Topic', async () => {
    await startRecap()
    const missing = await h.agent.call('show_recap', { parts: ALL().slice(0, 3) })
    expect(missing.text).toContain('missing: D')
    const twice = await h.agent.call('show_recap', { parts: [...ALL(), part('A')] })
    expect(twice.text).toContain('"A" has more than one part')
    const unknown = await h.agent.call('show_recap', { parts: [...ALL(), part('Z')] })
    expect(unknown.text).toContain('"Z" is not a declared Topic')
    expect((await h.page.state()).recap).toBeUndefined()
  })

  it("keeps each part within the Audience's word and Key term limits", async () => {
    await startRecap('non_developer') // 120 words, 3 Key terms
    const long = await h.agent.call('show_recap', {
      parts: [part('A', { explanation: 'word '.repeat(121) }), ...ALL().slice(1)],
    })
    expect(long.text).toContain('121 words; at most 120')
    const terms = Array.from({ length: 4 }, (_, i) => ({ term: `t${i}`, meaning: 'm' }))
    const tooMany = await h.agent.call('show_recap', {
      parts: [part('A', { keyTerms: terms }), ...ALL().slice(1)],
    })
    expect(tooMany.text).toContain('4 Key terms; at most 3')
    const noMeaning = await h.agent.call('show_recap', {
      parts: [part('A', { keyTerms: [{ term: 'x', meaning: ' ' }] }), ...ALL().slice(1)],
    })
    expect(noMeaning.isError).toBe(true)
  })

  it('follows the citation rules: files of the Topic, lines that exist', async () => {
    await startRecap()
    const otherTopic = await h.agent.call('show_recap', {
      parts: [
        part('A', { citations: [{ file: 'b.ts', startLine: 1, endLine: 1 }] }),
        ...ALL().slice(1),
      ],
    })
    expect(otherTopic.text).toContain('b.ts is not a file of Topic "A"')
    const noLines = await h.agent.call('show_recap', {
      parts: [
        part('A', { citations: [{ file: 'a.ts', startLine: 50, endLine: 60 }] }),
        ...ALL().slice(1),
      ],
    })
    expect(noLines.isError).toBe(true)
    const none = await h.agent.call('show_recap', {
      parts: [part('A', { citations: [] }), ...ALL().slice(1)],
    })
    expect(none.isError).toBe(true)
  })

  it('is sent once, and Interview tools are refused during a Recap; then a new session may start', async () => {
    await startRecap()
    await h.agent.call('show_recap', { parts: ALL() })
    expect((await h.agent.call('show_recap', { parts: ALL() })).text).toContain('already sent')
    const ask = await h.agent.call('ask_question', {
      topic: 'A',
      question: 'Q?',
      citations: [{ file: 'a.ts', startLine: 1, endLine: 1 }],
    })
    expect(ask.text).toContain('This is a Recap')
    // Once the Recap is shown it is over: starting again begins a new session
    expect((await h.agent.call('start_interview', {})).isError).toBe(false)
    expect((await h.page.state()).status).toBe('setup')
  })

  it('does not mix up an Interview start screen and a Recap one', async () => {
    await h.agent.call('start_interview', {})
    const res = await h.agent.call('start_recap', {})
    expect(res.text).toContain('set up for an Interview')
    await h.agent.call('start_interview', { topics: TOPICS })
    expect((await h.page.start({ audience: 'junior_dev' })).status).toBe(409)
  })
})
