import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { type InterviewRecord, stateFromEvents } from '@codebroil/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { normalizeRemote } from '../src/store.js'
import { fixtureProject, startHarness } from './harness.js'

const SOURCE = Array.from({ length: 30 }, (_, i) => `const v${i + 1} = ${i + 1}`).join('\n')
const TOPICS = ['Grading', 'Totals', 'Counting', 'Rounding'].map((name) => ({
  name,
  files: ['grading.ts'],
}))

describe('the Interview record', () => {
  let project: ReturnType<typeof fixtureProject>
  let h: Awaited<ReturnType<typeof startHarness>>
  const read = (): InterviewRecord => JSON.parse(readFileSync(h.recordPath() ?? '', 'utf8'))

  beforeEach(async () => {
    project = fixtureProject({ 'grading.ts': `${SOURCE}\n`, 'secret-free.ts': 'x\n' })
    const git = (...args: string[]) => execFileSync('git', args, { cwd: project.root })
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '.')
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'init')
    git('remote', 'add', 'origin', 'https://me:tok3n@GitHub.com/me/app.git')
    h = await startHarness(project.root)
  })
  afterEach(async () => {
    await h.close()
    project.cleanup()
  })

  async function oneQuestion() {
    await h.begin(TOPICS, { audience: 'senior_dev', count: 3 })
    await h.agent.call('ask_question', {
      topic: 'Grading',
      question: 'What is v15?',
      citations: [{ file: 'grading.ts', startLine: 15, endLine: 15 }],
    })
    return (await h.page.state()).question?.id ?? ''
  }

  it('lives in the home folder, never inside the Project', async () => {
    await oneQuestion()
    const path = h.recordPath() ?? ''
    expect(path.startsWith(h.home)).toBe(true)
    expect(path.startsWith(project.root)).toBe(false)
    // grouped by Project, with credentials gone from the folder name
    expect(dirname(path).endsWith('github.com-me-app')).toBe(true)
  })

  it('stores the Project key, commit, dirty flag and Audience, written after every event', async () => {
    const id = await oneQuestion()
    let record = read()
    expect(record).toMatchObject({
      schemaVersion: 1,
      kind: 'interview',
      status: 'in_progress',
      project: 'github.com/me/app',
      dirty: false,
    })
    expect(record.commit).toMatch(/^[0-9a-f]{40}$/)
    expect(JSON.stringify(record)).not.toContain('tok3n')
    expect(record.events.map((e) => e.type)).toEqual(['setup', 'started', 'question'])
    expect(record.events[1]).toMatchObject({ audience: 'senior_dev', count: 3 })

    await h.page.hint(id)
    await h.agent.waitForAnswer()
    await h.agent.call('show_hint', { text: 'Look at line 15.' })
    await h.page.answer(id, 'It is 15.')
    await h.agent.waitForAnswer()
    await h.agent.call('show_feedback', { verdict: 'good', strongAnswer: 'v15 holds 15.' })
    record = read()
    expect(record.events.map((e) => e.type)).toEqual([
      'setup',
      'started',
      'question',
      'hint_requested',
      'hint',
      'answered',
      'feedback',
    ])
    expect(readdirSync(dirname(h.recordPath() ?? '')).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })

  it('stores only the cited excerpts, never whole files', async () => {
    await oneQuestion()
    const question = read().events.find((e) => e.type === 'question')
    if (question?.type !== 'question') throw new Error('no question event')
    expect(question.excerpts[0]?.lines).toHaveLength(7) // line 15 ± 3
    expect(JSON.stringify(read())).not.toContain('const v1 = 1\n')
    expect(JSON.stringify(read())).not.toContain('v30')
  })

  it('rebuilds exactly what the page shows from the record alone', async () => {
    const id = await oneQuestion()
    await h.page.skip(id)
    await h.agent.waitForAnswer()
    await h.agent.call('show_feedback', { strongAnswer: 'v15 holds 15.' })
    // recordId and followUp come from the server, not from events
    const { recordId, followUp: _f, ...shown } = await h.page.state()
    expect(recordId).toBe(read().id)
    expect(stateFromEvents(read().events)).toEqual(shown)
  })

  it('marks the dirty flag when the working tree has changes', async () => {
    execFileSync('sh', ['-c', 'echo change >> grading.ts'], { cwd: project.root })
    await oneQuestion()
    expect(read().dirty).toBe(true)
  })

  it('reopens the page on request, and refuses before there is one', async () => {
    expect((await h.agent.call('open_page')).isError).toBe(true)
    await oneQuestion()
    expect((await h.agent.call('open_page')).isError).toBe(false)
    expect(h.opened).toHaveLength(2)
  })
})

describe('Project key', () => {
  it.each([
    ['git@github.com:Me/App.git', 'github.com/Me/App'],
    ['https://github.com/Me/App.git', 'github.com/Me/App'],
    ['https://user:secret@github.com/Me/App', 'github.com/Me/App'],
    ['ssh://git@github.com/Me/App.git', 'github.com/Me/App'],
    ['ssh://git@gitlab.example.com:2222/team/app.git', 'gitlab.example.com/team/app'],
  ])('%s → %s', (url, key) => {
    expect(normalizeRemote(url)).toBe(key)
  })

  it('uses the folder when there is no remote', async () => {
    const project = fixtureProject({ 'a.ts': 'x\n' })
    const h = await startHarness(project.root)
    try {
      await h.agent.call('start_interview', {})
      const record: InterviewRecord = JSON.parse(readFileSync(h.recordPath() ?? '', 'utf8'))
      expect(record.project).toBe(project.root)
      expect(record.commit).toBeNull()
    } finally {
      await h.close()
      project.cleanup()
    }
  })
})
