import { readFileSync } from 'node:fs'
import { buildReport, type InterviewRecord, type QuestionCount } from '@codebroil/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fixtureProject, startHarness } from './harness.js'

const SOURCE = Array.from({ length: 10 }, (_, i) => `// ${i + 1}`).join('\n')
const NAMES = ['Grading', 'Reports', 'Totals', 'Rounding', 'Export']
const TOPICS = NAMES.map((name) => ({ name, files: [`${name.toLowerCase()}.ts`] }))

type Plan = { topic: string; outcome: 'good' | 'partly_right' | 'weak' | 'skip' }

describe('ending an Interview and its Report', () => {
  let project: ReturnType<typeof fixtureProject>
  let h: Awaited<ReturnType<typeof startHarness>>

  beforeEach(async () => {
    project = fixtureProject(Object.fromEntries(TOPICS.map((t) => [t.files[0], SOURCE])))
    h = await startHarness(project.root)
  })
  afterEach(async () => {
    await h.close()
    project.cleanup()
  })

  async function play(count: QuestionCount, plan: Plan[]) {
    await h.begin(TOPICS, { audience: 'junior_dev', count })
    let last = ''
    for (const { topic, outcome } of plan) {
      await h.agent.call('ask_question', {
        topic,
        question: `About ${topic}?`,
        citations: [{ file: `${topic.toLowerCase()}.ts`, startLine: 1, endLine: 1 }],
      })
      const id = (await h.page.state()).question?.id ?? ''
      if (outcome === 'skip') {
        await h.page.skip(id)
        await h.agent.waitForAnswer()
        last = (await h.agent.call('show_feedback', { strongAnswer: 'x' })).text
      } else {
        await h.page.answer(id, 'An answer')
        await h.agent.waitForAnswer()
        last = (await h.agent.call('show_feedback', { verdict: outcome, strongAnswer: 'x' })).text
      }
    }
    return last
  }

  it('ends after the chosen number of Outcomes, Skipped included', async () => {
    const last = await play(3, [
      { topic: 'Grading', outcome: 'good' },
      { topic: 'Reports', outcome: 'skip' },
      { topic: 'Totals', outcome: 'weak' },
    ])
    expect(last).toContain('That was the last Question')
    expect(last).toContain('"Totals", "Reports"') // Study next order: red, then skipped
    const state = await h.page.state()
    expect(state.status).toBe('ended')
    expect(state.ended).toBe('completed')
    const ask = await h.agent.call('ask_question', {
      topic: 'Grading',
      question: 'More?',
      citations: [{ file: 'grading.ts', startLine: 1, endLine: 1 }],
    })
    expect(ask.text).toContain('has ended')
    const record: InterviewRecord = JSON.parse(readFileSync(h.recordPath() ?? '', 'utf8'))
    expect(record.status).toBe('completed')
  })

  it('colours the Confidence map: worst Verdict wins, skipped mark, grey when never asked', async () => {
    await play(5, [
      { topic: 'Grading', outcome: 'good' },
      { topic: 'Grading', outcome: 'partly_right' },
      { topic: 'Reports', outcome: 'skip' },
      { topic: 'Totals', outcome: 'weak' },
      { topic: 'Rounding', outcome: 'good' },
    ])
    const report = buildReport(await h.page.state())
    expect(Object.fromEntries(report?.topics.map((t) => [t.name, t.color]) ?? [])).toEqual({
      Grading: 'yellow',
      Reports: 'skipped',
      Totals: 'red',
      Rounding: 'green',
      Export: 'grey',
    })
    expect(report?.studyNext.map((s) => s.topic)).toEqual(['Totals', 'Reports', 'Grading'])
    expect(report).toMatchObject({ ended: 'completed', reached: 5, planned: 5 })
  })

  it('lists a Topic with a skip in Study next even when it also has a good Verdict', async () => {
    await play(3, [
      { topic: 'Grading', outcome: 'good' },
      { topic: 'Grading', outcome: 'skip' },
      { topic: 'Reports', outcome: 'good' },
    ])
    const report = buildReport(await h.page.state())
    expect(report?.topics.find((t) => t.name === 'Grading')?.color).toBe('green')
    expect(report?.studyNext.map((s) => s.topic)).toEqual(['Grading'])
  })

  it('ends early: the agent is told, and the Report covers only Questions reached', async () => {
    await play(10, [{ topic: 'Grading', outcome: 'weak' }])
    await h.agent.call('ask_question', {
      topic: 'Reports',
      question: 'Unanswered?',
      citations: [{ file: 'reports.ts', startLine: 1, endLine: 1 }],
    })
    expect((await h.page.end()).status).toBe(200)
    const { text } = await h.agent.call('wait_for_answer')
    expect(JSON.parse(text.split('\n')[0] ?? '')).toEqual({ type: 'ended_early' })
    expect(text).toContain('finish_interview')
    const report = buildReport(await h.page.state())
    expect(report).toMatchObject({ ended: 'ended_early', reached: 1, planned: 10 })
    expect((await h.page.end()).status).toBe(409)
    const record: InterviewRecord = JSON.parse(readFileSync(h.recordPath() ?? '', 'utf8'))
    expect(record.status).toBe('ended_early')
  })

  it('has no Report when nothing got an Outcome', async () => {
    await h.begin(TOPICS, { audience: 'junior_dev', count: 5 })
    await h.page.end()
    const { text } = await h.agent.call('wait_for_answer')
    expect(text).toContain('no Report')
    expect(buildReport(await h.page.state())).toBeUndefined()
  })

  describe('finish_interview', () => {
    beforeEach(async () => {
      await play(3, [
        { topic: 'Grading', outcome: 'weak' },
        { topic: 'Reports', outcome: 'skip' },
        { topic: 'Totals', outcome: 'good' },
      ])
    })

    it('adds the agent’s advice to Study next', async () => {
      const res = await h.agent.call('finish_interview', {
        advice: [
          { topic: 'Grading', text: 'Re-read how grades are picked.', files: ['grading.ts'] },
          { topic: 'reports', text: 'Walk through the export.' },
        ],
      })
      expect(res.isError).toBe(false)
      const report = buildReport(await h.page.state())
      expect(report?.studyNext).toEqual([
        {
          topic: 'Grading',
          color: 'red',
          advice: {
            topic: 'Grading',
            text: 'Re-read how grades are picked.',
            files: ['grading.ts'],
          },
        },
        {
          topic: 'Reports',
          color: 'skipped',
          advice: { topic: 'Reports', text: 'Walk through the export.' },
        },
      ])
    })

    it('rejects advice for a Topic not in Study next, missing files, or twice', async () => {
      const notListed = await h.agent.call('finish_interview', {
        advice: [{ topic: 'Totals', text: 'x' }],
      })
      expect(notListed.text).toContain('not in Study next')
      const ghost = await h.agent.call('finish_interview', {
        advice: [{ topic: 'Grading', text: 'x', files: ['ghost.ts'] }],
      })
      expect(ghost.text).toContain('does not exist')
      const twice = await h.agent.call('finish_interview', {
        advice: [
          { topic: 'Grading', text: 'x' },
          { topic: 'Grading', text: 'y' },
        ],
      })
      expect(twice.text).toContain('twice')
      expect((await h.agent.call('finish_interview', { advice: [] })).isError).toBe(false)
      expect((await h.agent.call('finish_interview', { advice: [] })).text).toContain(
        'already sent',
      )
    })
  })

  it('refuses finish_interview before the end', async () => {
    await h.begin(TOPICS, { audience: 'junior_dev', count: 5 })
    const res = await h.agent.call('finish_interview', { advice: [] })
    expect(res.isError).toBe(true)
  })
})
