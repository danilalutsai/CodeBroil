import { randomUUID } from 'node:crypto'
import {
  type AgentEvent,
  type AnswerInput,
  type Audience,
  applyEvent,
  type Excerpt,
  type FeedbackView,
  type NewRecordEvent,
  type PageState,
  type RecapPart,
  type RecordEvent,
  type SessionKind,
  type SessionLink,
  type StartChoice,
  type StudyAdvice,
  type Topic,
} from '@codebroil/shared'

export class SessionError extends Error {}

/**
 * The current Interview, shared by the agent-facing tools and the page.
 * Every change is a RecordEvent: the page state is derived from them, and they are
 * handed to `onEvent` so the Interview record can be saved after each one.
 * The page only reads state and posts user actions; the agent only receives AgentEvents.
 */
export class Session {
  private state: PageState = { status: 'idle' }
  private agentEvents: AgentEvent[] = []
  private wake: (() => void) | undefined
  /** After a Recap or a Report: until when the user's next step reaches the waiting agent. */
  private followUp: { until: number; done: boolean } | undefined
  private lastWait = 0

  /**
   * @param rulesFor the agent-facing rules for an Audience, sent with the started event.
   * @param onEvent called after every recorded event, with the event list so far.
   */
  constructor(
    private readonly rulesFor: (audience: Audience, kind: SessionKind) => string,
    private readonly onEvent: (events: RecordEvent[]) => void = () => {},
  ) {}

  private readonly events: RecordEvent[] = []

  getState(): PageState {
    return this.state
  }

  private record(event: NewRecordEvent): void {
    const full = { ...event, at: new Date().toISOString() } as RecordEvent
    this.events.push(full)
    this.state = applyEvent(this.state, full)
    this.onEvent(this.events)
  }

  /**
   * From the agent: open (or update) the start screen. Topics may come later;
   * they can be re-declared until the user presses Start.
   */
  setUp(
    kind: SessionKind,
    topics: Topic[] | undefined,
    focus: string | undefined,
    audience: Audience | undefined,
    link: { from?: SessionLink; note?: string } = {},
  ) {
    const { status } = this.state
    const current = this.kind()
    if (status !== 'idle' && status !== 'setup') {
      throw new SessionError(
        `${current === 'recap' ? 'A Recap' : 'An Interview'} is already running: end or finish the current one before starting another`,
      )
    }
    if (status === 'setup' && current !== kind) {
      throw new SessionError(
        `The start screen is set up for ${current === 'recap' ? 'a Recap: call start_recap' : 'an Interview: call start_interview'}`,
      )
    }
    this.record({
      type: 'setup',
      ...(kind === 'recap' && { kind }),
      ...(topics && { topics }),
      ...(focus && { focus }),
      ...(audience && { preselectedAudience: audience }),
      ...(link.from && { from: link.from }),
      ...(link.note && { note: link.note }),
    })
  }

  /** From the page: the user pressed Start. */
  start(choice: StartChoice): void {
    if (this.state.status !== 'setup') throw new SessionError('The Interview has already started')
    if (!this.state.topics) throw new SessionError('The Topics are not ready yet')
    const kind = this.kind()
    if (kind === 'interview' && !choice.count) throw new SessionError('Pick a Question count')
    const started = kind === 'recap' ? { audience: choice.audience } : choice
    this.record({ type: 'started', ...started })
    this.push({ type: 'started', ...started, rules: this.rulesFor(choice.audience, kind) })
  }

  kind(): SessionKind {
    return this.state.kind ?? 'interview'
  }

  /** Over: the Recap was sent, or the Interview ended. A new session may start. */
  finished(): boolean {
    return this.state.status === 'recap' || this.state.status === 'ended'
  }

  /** Open the follow-up window: for `ms`, wait_for_answer can return the user's next step. */
  openFollowUp(ms: number): void {
    this.followUp = { until: Date.now() + ms, done: false }
  }

  /** Whether a click on the page reaches the agent now: the window is open and the agent is waiting. */
  followUpLive(): boolean {
    const f = this.followUp
    if (!f || f.done || Date.now() >= f.until) return false
    return this.wake !== undefined || Date.now() - this.lastWait < 10_000
  }

  /** Whether the page should offer next steps at all (live, or as a prompt to copy). */
  followUpOpened(): boolean {
    return this.followUp !== undefined
  }

  /** An event the agent has not picked up yet, if any. */
  takeEvent(): AgentEvent | undefined {
    return this.agentEvents.shift()
  }

  /** From the page, through the server: hand the user's next step to the waiting agent. */
  requestNext(event: AgentEvent): void {
    if (!this.followUp || !this.followUpLive()) {
      throw new SessionError('Your agent is no longer waiting: copy the prompt instead')
    }
    this.followUp.done = true
    this.push(event)
  }

  /** From the agent: the Recap, one part per Topic. Sent once. */
  showRecap(parts: RecapPart[]): void {
    this.assertRecapOpen()
    this.record({ type: 'recap', parts })
  }

  /** Throws unless this is a started Recap still waiting for its parts. */
  assertRecapOpen(): void {
    if (this.kind() !== 'recap') {
      throw new SessionError('This is an Interview, not a Recap: ask Questions with ask_question')
    }
    const { status } = this.state
    if (status === 'idle' || status === 'setup') {
      throw new SessionError(
        'The user has not pressed Start yet: call wait_for_answer until it returns a started event',
      )
    }
    if (status === 'recap') throw new SessionError('The Recap was already sent')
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
    if (this.kind() === 'recap') {
      throw new SessionError('This is a Recap, not an Interview: send it with show_recap')
    }
    const { status } = this.state
    if (status === 'ended') {
      throw new SessionError('The Interview has ended: call finish_interview instead')
    }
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
    this.record({ type: 'question', id, number, topic, text, excerpts })
    return id
  }

  /** The open Question the page refers to, or an error if it moved on. */
  private openQuestion(questionId: string) {
    const { question, status } = this.state
    if (!question || question.id !== questionId) {
      throw new SessionError('That Question is no longer current')
    }
    if (status !== 'waiting_for_answer') throw new SessionError('This Question is already answered')
    return question
  }

  /** From the page. The first Answer (or Skip) for a Question wins; later ones are rejected. */
  submitAnswer({ questionId, answer }: AnswerInput): void {
    this.openQuestion(questionId)
    this.record({ type: 'answered', questionId, answer })
    this.push({ type: 'answered', questionId, answer })
  }

  /** From the page: the user declines to answer. The Outcome is Skipped, not a weak Verdict. */
  skip(questionId: string): void {
    this.openQuestion(questionId)
    this.record({ type: 'skipped', questionId })
    this.push({ type: 'skipped', questionId })
  }

  /** From the page: one Hint per Question. */
  requestHint(questionId: string): void {
    const question = this.openQuestion(questionId)
    if (question.hintRequested) throw new SessionError('Only one Hint per Question')
    this.record({ type: 'hint_requested', questionId })
    this.push({ type: 'hint_requested', questionId })
  }

  /** From the agent, answering hint_requested. */
  showHint(text: string): void {
    const { question, status } = this.state
    if (
      !question?.hintRequested ||
      question.hint !== undefined ||
      status !== 'waiting_for_answer'
    ) {
      throw new SessionError(
        'The user has not asked for a Hint on the open Question (or already got one); only send a Hint after a hint_requested event',
      )
    }
    this.record({ type: 'hint', questionId: question.id, text })
  }

  /** Whether the open Question was skipped; undefined if no Question waits for Feedback. */
  awaitingFeedback(): { skipped: boolean } | undefined {
    if (this.state.status !== 'waiting_for_feedback') return undefined
    return { skipped: this.state.skipped === true }
  }

  showFeedback(feedback: FeedbackView): void {
    const { status, question } = this.state
    if (status !== 'waiting_for_feedback' || !question) {
      throw new SessionError('There is no answered or skipped Question waiting for Feedback')
    }
    this.record({ type: 'feedback', questionId: question.id, feedback })
    if ((this.state.outcomes?.length ?? 0) >= (this.state.interview?.count ?? Infinity)) {
      this.record({ type: 'ended', reason: 'completed' })
    }
  }

  /** From the page: stop now. Questions without an Outcome are not counted. */
  endEarly(): void {
    if (this.kind() === 'recap') throw new SessionError('A Recap has nothing to end early')
    const { status } = this.state
    if (status === 'idle' || status === 'setup')
      throw new SessionError('The Interview has not started')
    if (status === 'ended') throw new SessionError('The Interview has already ended')
    this.record({ type: 'ended', reason: 'ended_early' })
    this.push({ type: 'ended_early' })
  }

  /** From the agent, after the end: advice for the Study next Topics. Sent once. */
  giveAdvice(items: StudyAdvice[]): void {
    if (this.state.status !== 'ended') {
      throw new SessionError('The Interview has not ended yet: keep asking Questions')
    }
    if (this.state.advice) throw new SessionError('Study next advice was already sent')
    this.record({ type: 'advice', items })
  }

  /** Resolve with the next event, or still_waiting after `ms`. Never waits longer. */
  async waitForEvent(ms: number): Promise<AgentEvent> {
    const ready = this.agentEvents.shift()
    if (ready) return ready
    const f = this.followUp
    if (f && (f.done || Date.now() >= f.until)) {
      f.done = true
      return { type: 'closed' }
    }
    this.lastWait = Date.now()
    const wait = f ? Math.min(ms, f.until - Date.now()) : ms
    // Only one call waits at a time: an older call returns still_waiting, so no event is lost.
    this.wake?.()
    let wakeOf: (() => void) | undefined
    let timedOut = false
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        timedOut = true
        done()
      }, wait)
      wakeOf = done
      function done() {
        clearTimeout(timer)
        resolve()
      }
      this.wake = done
    })
    if (this.wake === wakeOf) this.wake = undefined
    this.lastWait = Date.now()
    const next = this.agentEvents.shift()
    if (next) return next
    // Timers may fire a moment early: a wait that ran to the window's end closes it.
    if (f && ((timedOut && wait < ms) || Date.now() >= f.until)) {
      f.done = true
      return { type: 'closed' }
    }
    return { type: 'still_waiting' }
  }

  private push(event: AgentEvent) {
    this.agentEvents.push(event)
    this.wake?.()
  }
}
