import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fixtureProject, question, startHarness, step, times } from './harness.js'

const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n')
const FILES = {
  'src/a.ts': lines(200),
  'src/b.ts': lines(10),
  'src/c.ts': lines(10),
  'src/d.ts': lines(10),
  'src/e.ts': lines(10),
  'src/f.ts': lines(10),
  'src/notes.md': 'about the code',
  'other/x.ts': 'x',
}
const cite = (name: string) => ({ file: `src/${name}.ts` })

describe('a run about the whole part', () => {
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
  const add = (...steps: unknown[]) => h.agent.call('add_steps', { steps })

  it('"every file" sizes the run by the files, and lists them for the agent', async () => {
    const event = await h.begin({ mode: 'learn', scope: 'src', count: 'all' })
    expect(event.count).toBe(7)
    expect(event.rules).toContain('src/a.ts (200)')
    expect(event.rules).not.toContain('notes.md')
    expect(event.rules).toContain('must be cited at least once')
  })

  it('"every file" does not finish with a file left out', async () => {
    await h.begin({ mode: 'learn', scope: 'src', count: 'all' })
    const first = await add(
      step(1, { kind: 'overview', citation: cite('a'), alsoSee: [cite('b')] }),
      ...times(5, (i) => step(i + 1, { citation: cite('c') })),
    )
    expect(first.text).toContain('Not covered yet: src/d.ts, src/e.ts, src/f.ts')
    const last = (alsoSee: unknown[]) => add(step(7, { citation: cite('d'), alsoSee }))
    expect((await last([])).text).toContain('not covered: src/e.ts, src/f.ts')
    expect((await last([cite('e'), cite('f')])).isError).toBe(false)
    expect((await h.page.state()).ended).toBe('completed')
  })

  it('starts broad and keeps details in the minority', async () => {
    await h.begin({ scope: 'src' })
    const ask = (...questions: unknown[]) => h.agent.call('add_questions', { questions })
    const detail = (n: number) => question(n, { kind: 'detail' })
    expect((await ask(detail(1))).text).toContain('Start with the whole')
    expect((await ask(question(1), detail(2), detail(3))).isError).toBe(false)
    expect((await ask(detail(4))).text).toContain('at most 2 of 5')
  })

  it('shows whole files, but saves only their start', async () => {
    await h.begin({ mode: 'learn', scope: 'src' })
    await add(step(1, { citation: cite('a'), alsoSee: [cite('b')] }))
    const shown = (await h.page.state()).steps[0]
    expect(shown?.excerpt).toMatchObject({ firstLine: 1, totalLines: 200 })
    expect(shown?.excerpt).not.toHaveProperty('highlight')
    expect(shown?.more?.[0]?.file).toBe('src/b.ts')
    expect((await h.page.get('api/file?path=src/a.ts')).lines).toHaveLength(200)
    expect(JSON.stringify(h.record())).not.toContain('line 60')
  })

  it('serves only files the run cites', async () => {
    await h.begin({ mode: 'learn', scope: 'src' })
    await add(step(1, { citation: cite('a') }))
    for (const path of ['src/b.ts', '.env', '../secret', '']) {
      expect(await h.page.get(`api/file?path=${path}`)).toEqual({ error: 'Not available' })
    }
  })

  it('takes titled sections, each of a readable length', async () => {
    await h.begin({ mode: 'learn', scope: 'src' })
    const section = (text: string) => [{ heading: 'How it works', text }]
    const long = await add(step(1, { sections: section('word '.repeat(91)) }))
    expect(long.text).toContain('at most 90')
    await add(step(1, { sections: section('It counts.') }))
    expect((await h.page.state()).steps[0]?.sections).toEqual(section('It counts.'))
  })
})
