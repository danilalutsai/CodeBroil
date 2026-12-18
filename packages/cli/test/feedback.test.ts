import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fixtureProject, startHarness } from './harness.js'

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ')
const TOPICS = ['Grading', 'Reports', 'Totals', 'Rounding'].map((name) => ({
  name,
  files: [name === 'Reports' ? 'report.ts' : 'grading.ts'],
}))
const source = Array.from({ length: 10 }, (_, i) => `// line ${i + 1}`).join('\n')

describe('Feedback, Hint and Skip', () => {
  let project: ReturnType<typeof fixtureProject>
  let h: Awaited<ReturnType<typeof startHarness>>
  let questionId: string

  // Non-developer: Strong answer limit 120 words.
  beforeEach(async () => {
    project = fixtureProject({ 'grading.ts': source, 'report.ts': source })
    h = await startHarness(project.root)
    await h.begin(TOPICS, { audience: 'non_developer', count: 5 })
    await h.agent.call('ask_question', {
      topic: 'Grading',
      question: 'What does this do for users?',
      citations: [{ file: 'grading.ts', startLine: 2, endLine: 4 }],
    })
    questionId = (await h.page.state()).question?.id ?? ''
  })
  afterEach(async () => {
    await h.close()
    project.cleanup()
  })

  const answer = async (text = 'It grades their work.') => {
    await h.page.answer(questionId, text)
    await h.agent.waitForAnswer()
  }

  describe('after an Answer', () => {
    it('shows the full Feedback with the cited lines', async () => {
      await answer()
      const res = await h.agent.call('show_feedback', {
        verdict: 'partly_right',
        good: ['Says what it is for'],
        missing: ['How the grade is chosen'],
        citations: [{ file: 'grading.ts', startLine: 3, endLine: 3 }],
        strongAnswer: 'It looks at your work and gives it a grade.',
      })
      expect(res.isError).toBe(false)
      const { feedback, status } = await h.page.state()
      expect(status).toBe('feedback')
      expect(feedback).toMatchObject({
        verdict: 'partly_right',
        good: ['Says what it is for'],
        missing: ['How the grade is chosen'],
        strongAnswer: 'It looks at your work and gives it a grade.',
      })
      expect(feedback?.excerpts[0]?.highlight).toEqual({ startLine: 3, endLine: 3 })
    })

    it('requires a verdict', async () => {
      await answer()
      const res = await h.agent.call('show_feedback', { strongAnswer: 'x' })
      expect(res.isError).toBe(true)
      expect(res.text).toContain('Send a verdict')
    })

    it('rejects a verdict outside good / partly_right / weak', async () => {
      await answer()
      const res = await h.agent.call('show_feedback', { verdict: 'great', strongAnswer: 'x' })
      expect(res.isError).toBe(true)
    })

    it('limits the Strong answer to the Audience’s word limit', async () => {
      await answer()
      const long = await h.agent.call('show_feedback', {
        verdict: 'good',
        strongAnswer: words(121),
      })
      expect(long.isError).toBe(true)
      expect(long.text).toContain('121 words')
      expect(long.text).toContain('120')
      const ok = await h.agent.call('show_feedback', { verdict: 'good', strongAnswer: words(120) })
      expect(ok.isError).toBe(false)
    })

    it('rejects Feedback citations outside the Question’s Topic', async () => {
      await answer()
      const res = await h.agent.call('show_feedback', {
        verdict: 'good',
        citations: [{ file: 'report.ts', startLine: 1, endLine: 1 }],
        strongAnswer: 'x',
      })
      expect(res.isError).toBe(true)
      expect(res.text).toContain('not a file of Topic "Grading"')
    })
  })

  describe('Skip', () => {
    it('records Skipped and asks the agent for only a Strong answer', async () => {
      expect((await h.page.skip(questionId)).status).toBe(200)
      expect(await h.agent.waitForAnswer()).toEqual({ type: 'skipped', questionId })
      expect((await h.page.state()).skipped).toBe(true)

      const withVerdict = await h.agent.call('show_feedback', {
        verdict: 'weak',
        strongAnswer: 'x',
      })
      expect(withVerdict.isError).toBe(true)
      expect(withVerdict.text).toContain('skipped')

      const res = await h.agent.call('show_feedback', {
        strongAnswer: 'It gives your work a grade.',
      })
      expect(res.isError).toBe(false)
      const { feedback } = await h.page.state()
      expect(feedback?.verdict).toBeUndefined()
      expect(feedback?.strongAnswer).toBe('It gives your work a grade.')
    })

    it('cannot skip after answering, or answer after skipping', async () => {
      await h.page.skip(questionId)
      expect((await h.page.answer(questionId, 'late')).status).toBe(409)
      expect((await h.page.skip(questionId)).status).toBe(409)
    })

    it('counts toward the total: the next Question is number 2', async () => {
      await h.page.skip(questionId)
      await h.agent.waitForAnswer()
      await h.agent.call('show_feedback', { strongAnswer: 'x' })
      await h.agent.call('ask_question', {
        topic: 'Reports',
        question: 'Next?',
        citations: [{ file: 'report.ts', startLine: 1, endLine: 1 }],
      })
      const { question, skipped } = await h.page.state()
      expect(question?.number).toBe(2)
      expect(skipped).toBeUndefined()
    })
  })

  describe('Hint', () => {
    it('allows one Hint per Question, shown on the page', async () => {
      expect((await h.page.hint(questionId)).status).toBe(200)
      expect(await h.agent.waitForAnswer()).toEqual({ type: 'hint_requested', questionId })
      expect((await h.agent.call('show_hint', { text: 'Think about who sees it.' })).isError).toBe(
        false,
      )
      expect((await h.page.state()).question?.hint).toBe('Think about who sees it.')

      expect((await h.page.hint(questionId)).status).toBe(409)
      const second = await h.agent.call('show_hint', { text: 'Another one' })
      expect(second.isError).toBe(true)
    })

    it('rejects a Hint nobody asked for', async () => {
      const res = await h.agent.call('show_hint', { text: 'Unasked' })
      expect(res.isError).toBe(true)
      expect(res.text).toContain('hint_requested')
    })

    it('limits a Hint to 40 words', async () => {
      await h.page.hint(questionId)
      await h.agent.waitForAnswer()
      const res = await h.agent.call('show_hint', { text: words(41) })
      expect(res.isError).toBe(true)
      expect(res.text).toContain('41 words')
      expect((await h.agent.call('show_hint', { text: words(40) })).isError).toBe(false)
    })

    it('never changes the Verdict: a good Answer after a Hint stays good', async () => {
      await h.page.hint(questionId)
      await h.agent.waitForAnswer()
      await h.agent.call('show_hint', { text: 'Think about who sees it.' })
      await answer()
      await h.agent.call('show_feedback', { verdict: 'good', strongAnswer: 'x' })
      const { feedback, question } = await h.page.state()
      expect(feedback?.verdict).toBe('good')
      expect(question?.hintRequested).toBe(true) // noted, nothing more
    })
  })
})
