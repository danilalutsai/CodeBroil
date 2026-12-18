import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fixtureProject, startHarness } from './harness.js'

const TOPICS = ['Averages', 'Totals', 'Counting', 'Rounding'].map((name) => ({
  name,
  files: ['grading.ts'],
}))

const TOPIC = 'Averages'

const SOURCE = Array.from({ length: 20 }, (_, i) => `const line${i + 1} = ${i + 1}`).join('\n')

describe('one Question, start to finish', () => {
  let project: ReturnType<typeof fixtureProject>
  let h: Awaited<ReturnType<typeof startHarness>>

  beforeEach(async () => {
    project = fixtureProject({ 'grading.ts': `${SOURCE}\n` })
    h = await startHarness(project.root)
    await h.begin(TOPICS)
  })
  afterEach(async () => {
    await h.close()
    project.cleanup()
  })

  it('shows the Question, returns the Answer to the agent, then shows Feedback', async () => {
    const asked = await h.agent.call('ask_question', {
      topic: TOPIC,
      question: 'What does line 10 do?',
      citations: [{ file: 'grading.ts', startLine: 10, endLine: 11 }],
    })
    expect(asked.isError).toBe(false)
    expect(asked.text).toContain('call wait_for_answer')
    expect(h.opened).toHaveLength(1) // opened once, by start_interview

    const shown = await h.page.state()
    expect(shown.status).toBe('waiting_for_answer')
    const question = shown.question
    if (!question) throw new Error('no question shown')
    expect(question.text).toBe('What does line 10 do?')
    const [excerpt] = question.excerpts
    expect(excerpt?.highlight).toEqual({ startLine: 10, endLine: 11 })
    // Cited lines plus a little context, never the whole file.
    expect(excerpt?.firstLine).toBe(7)
    expect(excerpt?.lines).toHaveLength(8)
    expect(excerpt?.lines[3]).toBe('const line10 = 10')

    // No answer yet: the agent is told to call again.
    expect(await h.agent.waitForAnswer()).toEqual({ type: 'still_waiting' })

    expect((await h.page.answer(question.id, 'It sets line10 to 10.')).status).toBe(200)
    expect(await h.agent.waitForAnswer()).toEqual({
      type: 'answered',
      questionId: question.id,
      answer: 'It sets line10 to 10.',
    })
    expect((await h.page.state()).status).toBe('waiting_for_feedback')

    const fed = await h.agent.call('show_feedback', {
      verdict: 'good',
      good: ['Correct and short.'],
      strongAnswer: 'It sets line10 to 10.',
    })
    expect(fed.isError).toBe(false)
    const final = await h.page.state()
    expect(final.status).toBe('feedback')
    expect(final.feedback).toEqual({
      verdict: 'good',
      good: ['Correct and short.'],
      missing: [],
      excerpts: [],
      strongAnswer: 'It sets line10 to 10.',
    })
  })

  it('delivers an Answer submitted while the agent is already waiting', async () => {
    await h.agent.call('ask_question', {
      topic: TOPIC,
      question: 'Why?',
      citations: [{ file: 'grading.ts', startLine: 1, endLine: 1 }],
    })
    const id = (await h.page.state()).question?.id ?? ''
    const waiting = h.agent.waitForAnswer()
    await h.page.answer(id, 'Because.')
    expect(await waiting).toMatchObject({ type: 'answered', answer: 'Because.' })
  })

  it('keeps the first Answer and rejects a second one', async () => {
    await h.agent.call('ask_question', {
      topic: TOPIC,
      question: 'Why?',
      citations: [{ file: 'grading.ts', startLine: 1, endLine: 1 }],
    })
    const id = (await h.page.state()).question?.id ?? ''
    expect((await h.page.answer(id, 'First')).status).toBe(200)
    expect((await h.page.answer(id, 'Second')).status).toBe(409)
    expect((await h.page.state()).answer).toBe('First')
  })

  it('rejects an empty Answer', async () => {
    await h.agent.call('ask_question', {
      topic: TOPIC,
      question: 'Why?',
      citations: [{ file: 'grading.ts', startLine: 1, endLine: 1 }],
    })
    const id = (await h.page.state()).question?.id ?? ''
    expect((await h.page.answer(id, '   ')).status).toBe(400)
  })

  it.each([
    [{ file: 'missing.ts', startLine: 1, endLine: 1 }, 'does not exist'],
    [{ file: 'grading.ts', startLine: 19, endLine: 25 }, 'has 20 lines'],
    [{ file: '../outside.ts', startLine: 1, endLine: 1 }, 'outside the Project'],
  ])('rejects a bad citation %j', async (citation, message) => {
    const asked = await h.agent.call('ask_question', {
      topic: TOPIC,
      question: 'Q?',
      citations: [citation],
    })
    expect(asked.isError).toBe(true)
    expect(asked.text).toContain(message)
  })

  it('rejects Feedback before the Question is answered', async () => {
    await h.agent.call('ask_question', {
      topic: TOPIC,
      question: 'Why?',
      citations: [{ file: 'grading.ts', startLine: 1, endLine: 1 }],
    })
    const fed = await h.agent.call('show_feedback', { verdict: 'weak', strongAnswer: 'Too early.' })
    expect(fed.isError).toBe(true)
  })

  it('rejects a new Question while one is still open', async () => {
    const q = {
      topic: TOPIC,
      question: 'Why?',
      citations: [{ file: 'grading.ts', startLine: 1, endLine: 1 }],
    }
    await h.agent.call('ask_question', q)
    const second = await h.agent.call('ask_question', q)
    expect(second.isError).toBe(true)
    expect(second.text).toContain('still open')
  })
})
