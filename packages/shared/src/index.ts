import { z } from 'zod'

/** Lines of one file that a Question or a Step points at. Lines are 1-based and inclusive. */
export const Citation = z
  .object({
    file: z.string().min(1).describe('Path relative to the Project root'),
    startLine: z.number().int().min(1),
    endLine: z.number().int().min(1),
  })
  .refine((c) => c.endLine >= c.startLine, { message: 'endLine must be >= startLine' })
export type Citation = z.infer<typeof Citation>

/** Cited lines with a little context around them. */
export interface Excerpt {
  file: string
  /** 1-based number of the first line in `lines`. */
  firstLine: number
  lines: string[]
  /** Earlier lines the highlighter needs to know where it is, e.g. `<script>`. Not shown. */
  lead?: string[]
  highlight: { startLine: number; endLine: number }
}

/** Interview: a quiz with points. Learn: short explanations, Step by Step. */
export const Mode = z.enum(['interview', 'learn'])
export type Mode = z.infer<typeof Mode>

/** Sets the vocabulary and what matters, not the amount of text. */
export const Audience = z.enum([
  'non_developer',
  'junior_dev',
  'mid_level_dev',
  'senior_dev',
  'recruiter',
])
export type Audience = z.infer<typeof Audience>

export const AUDIENCES: Record<Audience, { label: string; hint: string }> = {
  non_developer: { label: 'Non-developer', hint: 'Plain words, no code talk' },
  junior_dev: { label: 'Junior dev', hint: 'What the code does' },
  mid_level_dev: { label: 'Mid-level dev', hint: 'Why it is built this way' },
  senior_dev: { label: 'Senior dev', hint: 'Trade-offs and edge cases' },
  recruiter: { label: 'Recruiter', hint: 'The story behind the work' },
}

/** How many Questions (Interview) or Steps (Learn). */
export const COUNTS = [5, 10, 20, 50] as const
export const DEFAULT_COUNT = 10
const Count = z.number().int().min(1).max(50)

/** What the user picks on the main screen. */
export const StartChoice = z.object({
  mode: Mode,
  audience: Audience,
  count: Count.refine((n) => (COUNTS as readonly number[]).includes(n)),
  /** Folders, files or packages, comma-separated. Empty means the whole Project. */
  scope: z.string().trim().max(500),
})
export type StartChoice = z.infer<typeof StartChoice>

/** The part of the Project a run is about. */
export interface Scope {
  label: string
  /** Folders and files, relative to the Project root. Empty means the whole Project. */
  paths: string[]
}

/** What the page offers under "Which part?". */
export interface ScopeOptions {
  project: string
  /** False when the Project is too big to cover whole. */
  wholeAllowed: boolean
  suggestions: string[]
}

export const StartSessionInput = z.object({
  mode: Mode.optional().describe('Preselect, if the user said interview/quiz or learn/explain'),
  audience: Audience.optional().describe('Preselect, if the user named a level'),
  scope: z
    .string()
    .optional()
    .describe('Preselect, if the user named folders, files or a package (comma-separated)'),
  from: z
    .string()
    .optional()
    .describe('Record id, only when the prompt gives one. Starts at once on the same code.'),
})

export const QuestionInput = z.object({
  topic: z.string().trim().min(1).max(40).describe('1-3 words naming the part of the code'),
  question: z.string().trim().min(1),
  correct: z.string().trim().min(1).describe('The one correct option'),
  wrong: z
    .array(z.string().trim().min(1))
    .length(3)
    .describe('Three wrong but tempting options, as long and as precise as the correct one'),
  explanation: z
    .string()
    .trim()
    .min(1)
    .describe('Why the correct option is right and where the trap is. Never mention letters.'),
  citation: Citation,
})
export const AddQuestionsInput = z.object({ questions: z.array(QuestionInput).min(1).max(10) })

export const KeyTerm = z.object({
  term: z.string().trim().min(1),
  meaning: z.string().trim().min(1),
})
export type KeyTerm = z.infer<typeof KeyTerm>

export const StepInput = z.object({
  title: z.string().trim().min(1).max(60),
  explanation: z.string().trim().min(1),
  citation: Citation,
  keyTerms: z.array(KeyTerm).max(2).default([]),
})
export const AddStepsInput = z.object({ steps: z.array(StepInput).min(1).max(10) })

export const GradeNoteInput = z.object({
  questionId: z.string().min(1),
  accepted: z
    .boolean()
    .describe('True only if the Note is correct and adds something to the answer'),
  comment: z.string().trim().min(1).describe('Why, in at most 20 words'),
})

export const NOTE_MAX_CHARS = 300

/** From the page. No choice means Skip. */
export const AnswerInput = z.object({
  questionId: z.string().min(1),
  choice: z.number().int().min(0).max(3).optional(),
  note: z.string().trim().max(NOTE_MAX_CHARS).optional(),
})
export type AnswerInput = z.infer<typeof AnswerInput>

/** What a run built on an earlier one is about: the Steps learned, or the Questions missed. */
export interface BasedOn {
  title: string
  text: string
  file: string
  startLine: number
  endLine: number
}

/** What one wait_for_user call returns. Exactly one per call. */
export type AgentEvent =
  | {
      type: 'started'
      mode: Mode
      audience: Audience
      count: number
      scope: Scope
      rules: string
      basedOn?: BasedOn[]
    }
  | { type: 'note_added'; questionId: string; question: string; answer: string; note: string }
  | { type: 'completed'; points: number; outOf: number; grade: string }
  | { type: 'ended_early' }
  | { type: 'still_waiting' }
  /** Nothing more will come. */
  | { type: 'closed' }

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length

export * from './record.js'
export * from './score.js'
