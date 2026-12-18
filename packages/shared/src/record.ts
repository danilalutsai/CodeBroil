import type {
  Audience,
  Excerpt,
  FeedbackView,
  Outcome,
  PageState,
  QuestionCount,
  RecapPart,
  SessionKind,
  SessionLink,
  StudyAdvice,
  Topic,
} from './index.js'

/** Bump when the record format changes; readers keep accepting older versions. */
export const SCHEMA_VERSION = 1

/** One thing that happened in an Interview, in order. The record is a list of these. */
export type RecordEvent = { at: string } & (
  | {
      type: 'setup'
      /** Absent for an Interview. */
      kind?: 'recap'
      topics?: Topic[]
      focus?: string
      preselectedAudience?: Audience
      from?: SessionLink
      note?: string
    }
  | { type: 'started'; audience: Audience; count?: QuestionCount }
  /** A Recap: the agent's explanation, one part per Topic. */
  | { type: 'recap'; parts: RecapPart[] }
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
  kind: SessionKind
  /** The session this one follows. */
  from?: SessionLink
  status: RecordStatus
  /** git remote (credentials stripped, one form for SSH and HTTPS) or, without one, the folder. */
  project: string
  /** HEAD when the Interview started; null outside git or before the first commit. */
  commit: string | null
  /** Whether the working tree had uncommitted changes when the Interview started. */
  dirty: boolean
  createdAt: string
  /** Process that writes the record; a record still in progress whose process is gone is Abandoned. */
  pid?: number
  events: RecordEvent[]
}

/** Everything that happened to one Question, for reading a past Interview. */
export interface QuestionHistory {
  id: string
  number: number
  topic: string
  text: string
  excerpts: Excerpt[]
  hint?: string
  answer?: string
  skipped?: boolean
  feedback?: FeedbackView
}

export function questionsFromEvents(events: RecordEvent[]): QuestionHistory[] {
  const list: QuestionHistory[] = []
  const byId = new Map<string, QuestionHistory>()
  for (const e of events) {
    if (e.type === 'question') {
      const q: QuestionHistory = {
        id: e.id,
        number: e.number,
        topic: e.topic,
        text: e.text,
        excerpts: e.excerpts,
      }
      list.push(q)
      byId.set(e.id, q)
      continue
    }
    const q = 'questionId' in e ? byId.get(e.questionId) : undefined
    if (!q) continue
    if (e.type === 'hint') q.hint = e.text
    else if (e.type === 'answered') q.answer = e.answer
    else if (e.type === 'skipped') q.skipped = true
    else if (e.type === 'feedback') q.feedback = e.feedback
  }
  return list
}

/** A past record as listed in the History viewer. */
export interface RecordSummary {
  /** Where to fetch it: "<project folder>/<file>". */
  ref: string
  id: string
  project: string
  createdAt: string
  status: RecordStatus
  kind: SessionKind
  audience?: Audience
  count?: QuestionCount
  /** Questions that got an Outcome. */
  reached: number
}

/** Apply one event to the page state. Pure: the same events always give the same state. */
export function applyEvent(state: PageState, e: RecordEvent): PageState {
  switch (e.type) {
    case 'setup':
      return {
        ...state,
        status: 'setup',
        ...(e.kind && { kind: e.kind }),
        ...(e.from && { from: e.from }),
        ...(e.note && { note: e.note }),
        ...(e.topics && { topics: e.topics }),
        ...(e.focus && { focus: e.focus }),
        ...(e.preselectedAudience && { preselectedAudience: e.preselectedAudience }),
      }
    case 'started':
      return {
        ...state,
        status: state.kind === 'recap' ? 'waiting_for_recap' : 'waiting_for_question',
        interview: { audience: e.audience, ...(e.count && { count: e.count }) },
      }
    case 'recap':
      return { ...state, status: 'recap', recap: e.parts }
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
