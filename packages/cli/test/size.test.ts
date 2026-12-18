import { describe, expect, it } from 'vitest'
import { estimateTokens } from '../src/size.js'
import { fixtureProject, startHarness } from './harness.js'

const TOPICS = (files: string[]) =>
  ['A', 'B', 'C', 'D'].map((name, i) => ({ name, files: [files[i % files.length]] }))

describe('Project size', () => {
  it('counts code as characters ÷ 4, without lock files, images, binaries or ignored files', () => {
    const project = fixtureProject({
      'src/a.ts': 'x'.repeat(400),
      'pnpm-lock.yaml': 'y'.repeat(4000),
      'logo.png': 'z'.repeat(4000),
      'data.bin.txt': `a\0b${'q'.repeat(4000)}`,
      '.gitignore': 'secret/\n',
      'secret/big.ts': 'w'.repeat(4000),
    })
    try {
      // a.ts (400) + .gitignore (8)
      expect(estimateTokens(project.root)).toBe(102)
      expect(estimateTokens(project.root, 'src')).toBe(100)
    } finally {
      project.cleanup()
    }
  })

  it('lets a small Project start without a Focus', async () => {
    const project = fixtureProject({ 'a.ts': 'x\n' })
    const h = await startHarness(project.root, 300, 1000)
    try {
      const res = await h.agent.call('start_interview', { topics: TOPICS(['a.ts']) })
      expect(res.isError).toBe(false)
    } finally {
      await h.close()
      project.cleanup()
    }
  })

  describe('over the threshold', () => {
    const files = {
      'api/server.ts': 'x'.repeat(4000),
      'api/routes.ts': 'x'.repeat(400),
      'web/app.ts': 'x'.repeat(4000),
    }

    it('rejects a start without a Focus and tells the agent to ask the user', async () => {
      const project = fixtureProject(files)
      const h = await startHarness(project.root, 300, 1000)
      try {
        const res = await h.agent.call('start_interview', {})
        expect(res.isError).toBe(true)
        expect(res.text).toMatch(/2k tokens.*Ask the user which folder/)
        expect(h.opened).toEqual([])
      } finally {
        await h.close()
        project.cleanup()
      }
    })

    it('starts with a Focus folder, shows it, and keeps Topic files inside it', async () => {
      const project = fixtureProject(files)
      const h = await startHarness(project.root, 300, 1000)
      try {
        expect((await h.agent.call('start_interview', { focus: 'api/' })).isError).toBe(false)
        const outside = await h.agent.call('start_interview', {
          focus: 'api',
          topics: TOPICS(['api/server.ts', 'web/app.ts']),
        })
        expect(outside.isError).toBe(true)
        expect(outside.text).toContain('web/app.ts (Topic "B") is outside the Focus api/')
        const inside = await h.agent.call('start_interview', {
          focus: 'api',
          topics: TOPICS(['api/server.ts', 'api/routes.ts']),
        })
        expect(inside.isError).toBe(false)
        expect((await h.page.state()).focus).toBe('api')
      } finally {
        await h.close()
        project.cleanup()
      }
    })

    it('refuses a Focus that is not a folder of the Project', async () => {
      const project = fixtureProject(files)
      const h = await startHarness(project.root, 300, 1000)
      try {
        for (const focus of ['../', 'nope', 'api/server.ts']) {
          const res = await h.agent.call('start_interview', { focus })
          expect(res.isError, focus).toBe(true)
        }
      } finally {
        await h.close()
        project.cleanup()
      }
    })
  })
})
