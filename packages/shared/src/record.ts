import type { Audience, BasedOn, Excerpt, KeyTerm, Mode, Scope } from './index.js'

/** Bump when the record format changes. Version 1 (typed Answers) is no longer read. */
export const SCHEMA_VERSION = 2

/** A Question as recorded: options already shuffled. */
export interface QuizQuestion {
  id: string
  topic: string
  text: string
  excerpt: Excerpt
  options: string[]
  /** Index in options. Hidden from the page until the Question is answered. */
  correct?: number
  explanation?: string
  /** Set once answered. No choice means Skipped. */
  answer?: { choice?: number; note?: string }
  noteGrade?: { accepted: boolean; comment: string }
}

/** One explanation in Learn. */
export interface Step {
  id: string
  title: string
  explanation: string
  excerpt: Excerpt
  keyTerms: KeyTerm[]
}

/** The run this one is built on. */
export interface RunLink {
  id: string
  mode: Mode
  createdAt: string
}

export interface Run {
  mode: Mode
  audience: Audience
  count: number
  scope: Scope
  from?: RunLink
  basedOn?: BasedOn[]
}

/** One thing that happened, in order. A record is a list of these. */
export type RecordEvent = { at: string } & (
  | ({ type: 'started' } & Run)
  | { type: 'questions'; questions: QuizQuestion[] }
  | { type: 'steps'; steps: Step[] }
  | { type: 'answered'; questionId: string; choice?: number; note?: string }
  | { type: 'note_graded'; questionId: string; accepted: boolean; comment: string }
  | { type: 'ended'; reason: 'completed' | 'ended_early' }
)

/** Distributes Omit over the union, so each event type keeps its own fields. */
export type NewRecordEvent = RecordEvent extends infer E
  ? E extends RecordEvent
    ? Omit<E, 'at'>
    : never
  : never

export type RecordStatus = 'in_progress' | 'completed' | 'ended_early' | 'abandoned'

/** The ordered history of one Interview or Learn. Everything shown later is derived from it. */
export interface RunRecord {
  schemaVersion: number
  id: string
  status: RecordStatus
  /** git remote (credentials stripped) or, without one, the folder. */
  project: string
  commit: string | null
  dirty: boolean
  createdAt: string
  /** Process that writes the record; in progress with that process gone means Abandoned. */
  pid?: number
  events: RecordEvent[]
}

/** A past record as listed in the history. */
export interface RecordSummary {
  /** Where to fetch it: "<project folder>/<file>". */
  ref: string
  id: string
  project: string
  createdAt: string
  status: RecordStatus
  run: Run
  /** Questions answered, or Steps written. */
  reached: number
  points: number
}

/** What the page renders. */
export interface PageState {
  /** home: nothing started yet. */
  status: 'home' | 'active' | 'ended'
  /** What the agent preselected from the chat. */
  preselect?: { mode?: Mode; audience?: Audience; scope?: string }
  run?: Run
  questions: QuizQuestion[]
  steps: Step[]
  ended?: 'completed' | 'ended_early'
  recordId?: string
  /** Whether a next run can be started: "live" while the agent waits, then as a prompt to "copy". */
  next?: 'live' | 'copy'
  /** The user pressed Start, but no agent has picked it up and none is waiting. */
  unheard?: boolean
}

export const HOME: PageState = { status: 'home', questions: [], steps: [] }

const patch = (state: PageState, id: string, change: Partial<QuizQuestion>): PageState => ({
  ...state,
  questions: state.questions.map((q) => (q.id === id ? { ...q, ...change } : q)),
})

/** Apply one event. Pure: the same events always give the same state. */
export function applyEvent(state: PageState, e: RecordEvent): PageState {
  switch (e.type) {
    case 'started': {
      const { type: _t, at: _a, ...run } = e
      return { ...HOME, status: 'active', run }
    }
    case 'questions':
      return { ...state, questions: [...state.questions, ...e.questions] }
    case 'steps':
      return { ...state, steps: [...state.steps, ...e.steps] }
    case 'answered':
      return patch(state, e.questionId, {
        answer: {
          ...(e.choice !== undefined && { choice: e.choice }),
          ...(e.note && { note: e.note }),
        },
      })
    case 'note_graded':
      return patch(state, e.questionId, { noteGrade: { accepted: e.accepted, comment: e.comment } })
    case 'ended':
      return { ...state, status: 'ended', ended: e.reason }
  }
}

export const stateFromEvents = (events: RecordEvent[]): PageState => events.reduce(applyEvent, HOME)

/** The state the page may see: no answer key for open Questions. */
export function hideAnswers(state: PageState): PageState {
  return {
    ...state,
    questions: state.questions.map((q) => {
      if (q.answer) return q
      const { correct: _c, explanation: _e, ...open } = q
      return open
    }),
  }
}
