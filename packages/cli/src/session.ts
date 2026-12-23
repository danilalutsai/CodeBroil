import {
  type AgentEvent,
  type AnswerInput,
  applyEvent,
  HOME,
  type NewRecordEvent,
  type PageState,
  type QuizQuestion,
  type RecordEvent,
  type Run,
  type Step,
  scoreOf,
} from '@codebroil/shared';

export class SessionError extends Error {}

/** How long after the last wait the agent still counts as waiting: it is between two calls. */
const BETWEEN_CALLS_MS = 10_000;

export interface NextWindow {
  /** After an Interview: the user looks at the result. */
  interviewMs: number;
  /** After the last Step was written: the user still has to read them all. */
  learnMs: number;
}

/**
 * The current run, shared by the agent-facing tools and the page. Runs follow each other
 * in one Session, so the agent keeps one queue of events whatever the user starts next.
 * Every change is a RecordEvent: the page state is derived from them and the record saved.
 */
export class Session {
  private state: PageState = HOME;
  private events: RecordEvent[] = [];
  private save: (events: RecordEvent[]) => void = () => {};
  private queue: AgentEvent[] = [];
  private wake: (() => void) | undefined;
  private lastWait = 0;
  /** While set, the user can start a next run and the agent should keep waiting. */
  private nextUntil: number | undefined;

  constructor(
    private readonly newRecorder: () => (events: RecordEvent[]) => void,
    private readonly rulesFor: (run: Run) => string,
    private readonly window: NextWindow,
  ) {}

  getState(): PageState {
    const { status, run, steps } = this.state;
    const over =
      status === 'ended' || (run?.mode === 'learn' && steps.length >= (run?.count ?? Infinity));
    return {
      ...this.state,
      ...(over && { next: this.agentWaits() ? 'live' : 'copy' }),
      ...(this.startPending() && !this.agentWaits() && { unheard: true }),
    };
  }

  /** Whether a click on the page reaches the agent now. */
  agentWaits(): boolean {
    if (this.nextUntil !== undefined && Date.now() >= this.nextUntil) return false;
    return this.wake !== undefined || Date.now() - this.lastWait < BETWEEN_CALLS_MS;
  }

  /** The user pressed Start and the agent does not know yet. */
  private startPending(): boolean {
    return this.queue.some((e) => e.type === 'started');
  }

  private record(event: NewRecordEvent): void {
    const full = { ...event, at: new Date().toISOString() } as RecordEvent;
    this.events.push(full);
    this.state = applyEvent(this.state, full);
    this.save(this.events);
  }

  /** From the agent: show the main screen. */
  home(preselect: NonNullable<PageState['preselect']>): void {
    if (this.state.status === 'active') {
      throw new SessionError('A run is open on the page: call wait_for_user to continue it');
    }
    this.queue = [];
    this.state = { ...HOME, preselect: { ...this.state.preselect, ...preselect } };
    this.nextUntil = undefined;
  }

  /** From the page: back to the main screen, at any time. A run left half-way ends early. */
  exit(): void {
    const unfinished = this.state.status === 'active';
    if (unfinished) this.record({ type: 'ended', reason: 'ended_early' });
    this.queue = [];
    this.state = HOME;
    this.nextUntil = undefined;
    if (unfinished) this.push({ type: 'ended_early' });
  }

  /** The user pressed Start, or a next-run button. */
  start(run: Run): void {
    if (this.state.status === 'active') throw new SessionError('Already started');
    this.state = HOME;
    this.events = [];
    this.save = this.newRecorder();
    this.nextUntil = undefined;
    this.record({ type: 'started', ...run });
    const { focus = 'architecture', mode, audience, count, scope, basedOn } = run;
    // Whatever the agent has not heard about the run before is outdated.
    this.queue = [];
    this.push({
      type: 'started',
      focus,
      mode,
      audience,
      count,
      scope,
      rules: this.rulesFor(run),
      ...(basedOn && { basedOn }),
    });
  }

  /** How many Questions or Steps the agent still has to send. */
  remaining(): number {
    const { status, run, questions, steps } = this.state;
    if (status !== 'active' || !run) return 0;
    return run.count - (run.mode === 'interview' ? questions.length : steps.length);
  }

  /** The active run, if it takes `n` more items of this mode. */
  accept(mode: Run['mode'], n: number): Run {
    const { status, run } = this.state;
    // What the agent is sending was written for the run before.
    if (this.startPending()) {
      throw new SessionError('The user started another run: call wait_for_user to get it');
    }
    if (status === 'ended') throw new SessionError('This run has ended: call wait_for_user');
    if (status !== 'active' || !run) {
      throw new SessionError(
        'No run is open: the user has not pressed Start, or has left. Call wait_for_user until started (start_session first if the page was never opened)',
      );
    }
    if (run.mode !== mode) {
      throw new SessionError(
        `The user chose ${run.mode === 'learn' ? 'Learn: use add_steps' : 'Interview: use add_questions'}`,
      );
    }
    if (n > this.remaining()) {
      throw new SessionError(`Only ${this.remaining()} more needed (${run.count} in total)`);
    }
    return run;
  }

  addQuestions(questions: QuizQuestion[]): void {
    this.accept('interview', questions.length);
    this.record({ type: 'questions', questions });
  }

  addSteps(steps: Step[]): void {
    this.accept('learn', steps.length);
    this.record({ type: 'steps', steps });
    if (this.remaining() === 0) {
      // The explanations are written; reading them is up to the user.
      this.record({ type: 'ended', reason: 'completed' });
      this.nextUntil = Date.now() + this.window.learnMs;
    }
  }

  /** From the page: show the open Question's hint. Asking twice costs nothing more. */
  hint(questionId: string): void {
    const open = this.state.questions.find((q) => !q.answer);
    if (this.state.status !== 'active' || !open || open.id !== questionId) {
      throw new SessionError('That question is no longer open');
    }
    if (!open.hint) throw new SessionError('This question has no hint');
    if (!open.hinted) this.record({ type: 'hinted', questionId });
  }

  /** From the page. The first answer wins; no choice means Skip. */
  answer({ questionId, choice }: AnswerInput): void {
    const open = this.state.questions.find((q) => !q.answer);
    if (this.state.status !== 'active' || !open || open.id !== questionId) {
      throw new SessionError('That question is no longer open');
    }
    this.record({
      type: 'answered',
      questionId,
      ...(choice !== undefined && { choice }),
    });
    const score = scoreOf(this.state);
    if (score.answered >= (this.state.run?.count ?? Infinity)) {
      this.end('completed');
      this.push({
        type: 'completed',
        points: score.points,
        outOf: score.outOf,
        grade: score.grade,
      });
    }
  }

  endEarly(): void {
    if (this.state.status !== 'active') throw new SessionError('Nothing to end');
    this.end('ended_early');
    this.push({ type: 'ended_early' });
  }

  private end(reason: 'completed' | 'ended_early') {
    this.record({ type: 'ended', reason });
    this.nextUntil = Date.now() + this.window.interviewMs;
  }

  /** Resolve with the next event, or still_waiting after `ms`. Never waits longer (ADR 0001). */
  async waitForEvent(ms: number): Promise<AgentEvent> {
    this.lastWait = Date.now();
    const ready = this.queue.shift();
    if (ready) return ready;
    const until = this.nextUntil;
    if (until !== undefined && Date.now() >= until) return { type: 'closed' };
    // Only one call waits at a time: an older one returns still_waiting, so no event is lost.
    this.wake?.();
    const wait = until === undefined ? ms : Math.min(ms, until - Date.now());
    let timedOut = false;
    let mine: (() => void) | undefined;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        timedOut = true;
        resolve();
      }, wait);
      mine = () => {
        clearTimeout(timer);
        resolve();
      };
      this.wake = mine;
    });
    if (this.wake === mine) this.wake = undefined;
    this.lastWait = Date.now();
    const next = this.queue.shift();
    if (next) return next;
    // Timers may fire a moment early: a wait that ran to the window's end closes it.
    if (timedOut && until !== undefined && wait < ms && this.nextUntil === until) {
      this.nextUntil = 0;
      return { type: 'closed' };
    }
    return { type: 'still_waiting' };
  }

  private push(event: AgentEvent) {
    this.queue.push(event);
    this.wake?.();
  }
}
