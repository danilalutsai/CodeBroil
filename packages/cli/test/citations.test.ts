import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fixtureProject, startHarness } from './harness.js'

const lines = (n: number) => Array.from({ length: n }, (_, i) => `// line ${i + 1}`).join('\n')

const TOPICS = [
  { name: 'Grading', files: ['grading.ts'] },
  { name: 'Reports', files: ['report.ts'] },
  { name: 'Scoring', files: ['grading.ts', 'report.ts'] }, // Topics may share files
  { name: 'Build', files: ['build.ts'] },
]

describe('Questions about the right code', () => {
  let project: ReturnType<typeof fixtureProject>
  let h: Awaited<ReturnType<typeof startHarness>>

  beforeEach(async () => {
    project = fixtureProject({
      'grading.ts': lines(10),
      'report.ts': lines(10),
      'build.ts': lines(10),
      'build.log': lines(3),
      '.gitignore': 'build.log\n',
      '.env': 'TOKEN=secret\n',
      'server.pem': 'KEY\n',
    })
    h = await startHarness(project.root)
    await h.begin(TOPICS)
  })
  afterEach(async () => {
    await h.close()
    project.cleanup()
  })

  const ask = (topic: string, file: string) =>
    h.agent.call('ask_question', {
      topic,
      question: 'What happens here?',
      citations: [{ file, startLine: 2, endLine: 3 }],
    })

  it('accepts a citation from a file of the Question’s Topic, including shared files', async () => {
    expect((await ask('Scoring', 'report.ts')).isError).toBe(false)
  })

  it('rejects a citation from a file of another Topic', async () => {
    const res = await ask('Grading', 'report.ts')
    expect(res.isError).toBe(true)
    expect(res.text).toContain('report.ts is not a file of Topic "Grading"')
  })

  it('rejects an unknown Topic and lists the declared ones', async () => {
    const res = await ask('Networking', 'grading.ts')
    expect(res.isError).toBe(true)
    expect(res.text).toContain('Grading, Reports, Scoring, Build')
  })

  it('matches Topic names case-insensitively', async () => {
    expect((await ask('grading', 'grading.ts')).isError).toBe(false)
  })

  it.each([
    ['.env', 'holds secrets'],
    ['server.pem', 'holds secrets'],
    ['build.log', 'ignored by git'],
  ])('never cites %s', async (file, message) => {
    const res = await ask('Build', file)
    expect(res.isError).toBe(true)
    expect(res.text).toContain(message)
  })

  it('shows the Question number, the total and the Topic', async () => {
    await ask('Grading', 'grading.ts')
    const first = await h.page.state()
    expect(first.question).toMatchObject({ number: 1, topic: 'Grading' })
    expect(first.interview?.count).toBe(5)

    await h.page.answer(first.question?.id ?? '', 'An answer')
    await h.agent.waitForAnswer()
    await h.agent.call('show_feedback', { verdict: 'good', strongAnswer: 'Fine.' })

    await ask('Reports', 'report.ts')
    expect((await h.page.state()).question).toMatchObject({ number: 2, topic: 'Reports' })
  })

  it('hands an Answer to the newest wait when two waits overlap, losing nothing', async () => {
    await ask('Grading', 'grading.ts')
    const id = (await h.page.state()).question?.id ?? ''
    const older = h.agent.waitForAnswer()
    await new Promise((r) => setTimeout(r, 20))
    const newer = h.agent.waitForAnswer()
    expect(await older).toEqual({ type: 'still_waiting' }) // released at once, not after the timeout
    await h.page.answer(id, 'Mine')
    expect(await newer).toMatchObject({ type: 'answered', answer: 'Mine' })
  })
})

describe('Topic files', () => {
  it('rejects secret-looking and gitignored files when Topics are declared', async () => {
    const project = fixtureProject({
      'a.ts': 'x\n',
      '.env': 'T=1\n',
      'out.log': 'x\n',
      '.gitignore': '*.log\n',
    })
    const h = await startHarness(project.root)
    try {
      const base = ['A', 'B', 'C'].map((name) => ({ name, files: ['a.ts'] }))
      const secret = await h.agent.call('start_interview', {
        topics: [...base, { name: 'Env', files: ['.env'] }],
      })
      expect(secret.text).toContain('holds secrets')
      const ignored = await h.agent.call('start_interview', {
        topics: [...base, { name: 'Logs', files: ['out.log'] }],
      })
      expect(ignored.text).toContain('ignored by git')
    } finally {
      await h.close()
      project.cleanup()
    }
  })
})
