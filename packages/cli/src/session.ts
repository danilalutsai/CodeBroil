import { randomUUID } from 'node:crypto'
import type {
  AgentEvent,
  AnswerInput,
  Audience,
  Excerpt,
  FeedbackInput,
  PageState,
  StartChoice,
  Topic,
} from '@codebroil/shared'

export class SessionError extends Error {}

/**
 * The state of the current Interview, shared by the agent-facing tools and the page.
 * The page only reads state and posts user actions; the agent only receives events.
 */
export class Session {
  private state: PageState = { status: 'idle' }
  private events: AgentEvent[] = []
  private wake: (() => void) | undefined

  /** @param rulesFor the agent-facing rules for an Audience, sent with the started event. */
  constructor(private readonly rulesFor: (audience: Audience) => string) {}

  getState(): PageState {
    return this.state
  }

  /**
   * From the agent: open (or update) the start screen. Topics may come later;
   * they can be re-declared until the user presses Start.
   */
  setUp(topics: Topic[] | undefined, focus: string | undefined, audience: Audience | undefined) {
    const { status } = this.state
    if (status !== 'idle' && status !== 'setup') {
      throw new SessionError(
        'An Interview is already running: end or finish the current one before starting another',
      )
    }
    this.state = {
      ...this.state,
      status: 'setup',
      ...(topics && { topics }),
      ...(focus && { focus }),
      ...(audience && { preselectedAudience: audience }),
    }
  }

  /** From the page: the user pressed Start. */
  start(choice: StartChoice): void {
    if (this.state.status !== 'setup') throw new SessionError('The Interview has already started')
    if (!this.state.topics) throw new SessionError('The Topics are not ready yet')
    this.state = { ...this.state, status: 'waiting_for_question', interview: choice }
    this.push({ type: 'started', ...choice, rules: this.rulesFor(choice.audience) })
  }

  /** The declared Topic with this name (case-insensitive), or an error the agent can act on. */
  topic(name: string): Topic {
    const topics = this.state.topics ?? []
    const found = topics.find((t) => t.name.toLowerCase() === name.trim().toLowerCase())
    if (!found) {
      throw new SessionError(
        `"${name}" is not a declared Topic. Use one of: ${topics.map((t) => t.name).join(', ')}`,
      )
    }
    return found
  }

  askQuestion(topic: string, text: string, excerpts: Excerpt[]): string {
    const { status } = this.state
    if (status === 'idle' || status === 'setup') {
      throw new SessionError(
        'The user has not pressed Start yet: call start_interview first, then wait_for_answer until it returns a started event',
      )
    }
    if (status === 'waiting_for_answer' || status === 'waiting_for_feedback') {
      throw new SessionError(
        'A Question is still open: wait for its answer and send Feedback before asking the next one',
      )
    }
    const id = randomUUID()
    const number = (this.state.question?.number ?? 0) + 1
    const { answer: _a, feedback: _f, ...rest } = this.state
    this.state = {
      ...rest,
      status: 'waiting_for_answer',
      question: { id, number, topic, text, excerpts },
    }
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
    // Only one call waits at a time: an older call returns still_waiting, so no event is lost.
    this.wake?.()
    let wakeOf: (() => void) | undefined
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, ms)
      wakeOf = done
      function done() {
        clearTimeout(timer)
        resolve()
      }
      this.wake = done
    })
    if (this.wake === wakeOf) this.wake = undefined
    return this.events.shift() ?? { type: 'still_waiting' }
  }

  private push(event: AgentEvent) {
    this.events.push(event)
    this.wake?.()
  }
}
