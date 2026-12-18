import { randomUUID } from 'node:crypto'
import type { AgentEvent, AnswerInput, Excerpt, FeedbackInput, PageState } from '@codebroil/shared'

export class SessionError extends Error {}

/**
 * The state of the current Interview, shared by the agent-facing tools and the page.
 * The page only reads state and posts user actions; the agent only receives events.
 */
export class Session {
  private state: PageState = { status: 'idle' }
  private events: AgentEvent[] = []
  private wake: (() => void) | undefined

  getState(): PageState {
    return this.state
  }

  askQuestion(text: string, excerpts: Excerpt[]): string {
    if (
      this.state.status === 'waiting_for_answer' ||
      this.state.status === 'waiting_for_feedback'
    ) {
      throw new SessionError(
        'A Question is still open: wait for its answer and send Feedback before asking the next one',
      )
    }
    const id = randomUUID()
    this.state = { status: 'waiting_for_answer', question: { id, text, excerpts } }
    return id
  }

  /** From the page. The first Answer for a Question wins; later ones are rejected. */
  submitAnswer({ questionId, answer }: AnswerInput): void {
    const { question, status } = this.state
    if (!question || question.id !== questionId) {
      throw new SessionError('That Question is no longer current')
    }
    if (status !== 'waiting_for_answer') throw new SessionError('This Question is already answered')
    this.state = { ...this.state, status: 'waiting_for_feedback', answer }
    this.push({ type: 'answered', questionId, answer })
  }

  showFeedback(feedback: FeedbackInput): void {
    if (this.state.status !== 'waiting_for_feedback') {
      throw new SessionError('There is no answered Question waiting for Feedback')
    }
    this.state = { ...this.state, status: 'feedback', feedback }
  }

  /** Resolve with the next event, or still_waiting after `ms`. Never waits longer. */
  async waitForEvent(ms: number): Promise<AgentEvent> {
    const ready = this.events.shift()
    if (ready) return ready
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, ms)
      function done() {
        clearTimeout(timer)
        resolve()
      }
      this.wake = done
    })
    this.wake = undefined
    return this.events.shift() ?? { type: 'still_waiting' }
  }

  private push(event: AgentEvent) {
    this.events.push(event)
    this.wake?.()
  }
}
