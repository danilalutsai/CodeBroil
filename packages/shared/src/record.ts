import type {
  Audience,
  Excerpt,
  FeedbackView,
  Outcome,
  PageState,
  QuestionCount,
  StudyAdvice,
  Topic,
} from './index.js'

/** Bump when the record format changes; readers keep accepting older versions. */
export const SCHEMA_VERSION = 1

/** One thing that happened in an Interview, in order. The record is a list of these. */
export type RecordEvent = { at: string } & (
  | { type: 'setup'; topics?: Topic[]; focus?: string; preselectedAudience?: Audience }
  | { type: 'started'; audience: Audience; count: QuestionCount }
  | {
      type: 'question'
      id: string
      number: number
      topic: string
      text: string
      excerpts: Excerpt[]
    }
  | { type: 'hint_requested'; questionId: string }
  | { type: 'hint'; questionId: string; text: string }
  | { type: 'answered'; questionId: string; answer: string }
  | { type: 'skipped'; questionId: string }
  | { type: 'feedback'; questionId: string; feedback: FeedbackView }
  /** The Interview is over: every Question has its Outcome, or the user ended it early. */
  | { type: 'ended'; reason: 'completed' | 'ended_early' }
  /** The agent's advice for Study next, sent after the end. */
  | { type: 'advice'; items: StudyAdvice[] }
)

/** Distributes Omit over the union, so each event type keeps its own fields. */
export type NewRecordEvent = RecordEvent extends infer E
  ? E extends RecordEvent
    ? Omit<E, 'at'>
    : never
  : never

export type RecordStatus = 'in_progress' | 'completed' | 'ended_early' | 'abandoned'

/** The complete, ordered history of one Interview. Report and replay are derived from it. */
export interface InterviewRecord {
  schemaVersion: number
  id: string
  kind: 'interview'
  status: RecordStatus
  /** git remote (credentials stripped, one form for SSH and HTTPS) or, without one, the folder. */
  project: string
  /** HEAD when the Interview started; null outside git or before the first commit. */
  commit: string | null
  /** Whether the working tree had uncommitted changes when the Interview started. */
  dirty: boolean
  createdAt: string
  events: RecordEvent[]
}

/** Apply one event to the page state. Pure: the same events always give the same state. */
export function applyEvent(state: PageState, e: RecordEvent): PageState {
  switch (e.type) {
    case 'setup':
      return {
        ...state,
        status: 'setup',
        ...(e.topics && { topics: e.topics }),
        ...(e.focus && { focus: e.focus }),
        ...(e.preselectedAudience && { preselectedAudience: e.preselectedAudience }),
      }
    case 'started':
      return {
        ...state,
        status: 'waiting_for_question',
        interview: { audience: e.audience, count: e.count },
      }
    case 'question': {
      const { answer: _a, feedback: _f, skipped: _s, ...rest } = state
      const { id, number, topic, text, excerpts } = e
      return {
        ...rest,
        status: 'waiting_for_answer',
        question: { id, number, topic, text, excerpts },
      }
    }
    case 'hint_requested':
      return state.question
        ? { ...state, question: { ...state.question, hintRequested: true } }
        : state
    case 'hint':
      return state.question ? { ...state, question: { ...state.question, hint: e.text } } : state
    case 'answered':
      return { ...state, status: 'waiting_for_feedback', answer: e.answer }
    case 'skipped':
      return { ...state, status: 'waiting_for_feedback', skipped: true }
    case 'feedback': {
      const q = state.question
      const outcome: Outcome | undefined = q && {
        questionId: q.id,
        number: q.number,
        topic: q.topic,
        question: q.text,
        ...(state.skipped ? { skipped: true } : { verdict: e.feedback.verdict }),
        hintUsed: q.hintRequested === true,
      }
      return {
        ...state,
        status: 'feedback',
        feedback: e.feedback,
        outcomes: [...(state.outcomes ?? []), ...(outcome ? [outcome] : [])],
      }
    }
    case 'ended':
      return { ...state, status: 'ended', ended: e.reason }
    case 'advice':
      return { ...state, advice: e.items }
  }
}

export function stateFromEvents(events: RecordEvent[]): PageState {
  return events.reduce(applyEvent, { status: 'idle' } as PageState)
}
