import { z } from 'zod'

/**
 * What a Question or a Step points at: the lines that matter in a file (1-based and inclusive).
 * The page shows the whole file around them.
 */
export const Citation = z
  .object({
    file: z.string().min(1).describe('Path relative to the Project root'),
    startLine: z.number().int().min(1).describe('First line of the part that matters'),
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
  /** The cited lines. Missing in records from before 1.2 that cited a whole file. */
  highlight?: { startLine: number; endLine: number }
  /** How many lines the file had. */
  totalLines?: number
}

/** Interview: a quiz with points. Learn: explanations, Step by Step. */
export const Mode = z.enum(['interview', 'learn'])
export type Mode = z.infer<typeof Mode>
export const MODES: Record<Mode, { label: string; hint: string }> = {
  interview: { label: 'Interview', hint: 'A tricky quiz, with points' },
  learn: { label: 'Learn', hint: 'Your app explained to you' },
}

/** For buttons: the values in order, with their label and hint. */
export const choicesOf = <T extends string>(all: Record<T, { label: string; hint: string }>) =>
  (Object.keys(all) as T[]).map((value) => ({ value, ...all[value] }))

/** Architecture: what the files are for and how they fit. Syntax: what some lines do, up close. */
export const Focus = z.enum(['architecture', 'syntax'])
export type Focus = z.infer<typeof Focus>
export const FOCUSES: Record<Focus, { label: string; hint: string }> = {
  architecture: { label: 'Architecture', hint: 'What each file is for and how they fit' },
  syntax: { label: 'Syntax', hint: 'What the code does, line by line' },
}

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

/** How wide a Question or a Step looks: the whole part, one file, or some lines. */
export const Kind = z.enum(['overview', 'file', 'detail'])
export type Kind = z.infer<typeof Kind>
export const KINDS: Record<Kind, string> = {
  overview: 'Big picture',
  file: 'Whole file',
  detail: 'Detail',
}

/** How many Questions (Interview) or Steps (Learn). */
export const COUNTS = [5, 10, 20, 50] as const
export const DEFAULT_COUNT = 10
export const MAX_COUNT = 50
const Count = z.number().int().min(1).max(MAX_COUNT)

/** What the user picks on the main screen. */
export const StartChoice = z.object({
  focus: Focus,
  mode: Mode,
  audience: Audience,
  /** "all": as many as it takes to cover every file of the part. Architecture only. */
  count: z.union([
    z.literal('all'),
    Count.refine((n) => (COUNTS as readonly number[]).includes(n)),
  ]),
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

/** What the page offers under "Which part?": a tree of folders and files. */
export interface ScopeOptions {
  project: string
  /** False when the Project is too big to cover whole. */
  wholeAllowed: boolean
  /** Code files the user may pick, relative to the Project root; folders follow from them. */
  files: string[]
}

export const StartSessionInput = z.object({
  focus: Focus.optional().describe(
    'Preselect, if the user asked about architecture/structure or about syntax/what lines do',
  ),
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

const kind = Kind.optional().describe(
  'Architecture: overview (the whole part and how its files work together) or file (what one file is responsible for). Syntax: detail, the default.',
)
const alsoSee = z
  .array(Citation)
  .max(8)
  .default([])
  .describe('Other files the user should be able to open beside it, most important first')

export const QuestionInput = z.object({
  kind,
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
  hint: z
    .string()
    .trim()
    .min(1)
    .describe(
      'Shown only if the user asks, for 0.25 points: where to look or what to think about. Never the answer.',
    ),
  citation: Citation,
  alsoSee,
})
export const AddQuestionsInput = z.object({ questions: z.array(QuestionInput).min(1).max(10) })

export const KeyTerm = z.object({
  term: z.string().trim().min(1),
  meaning: z.string().trim().min(1),
})
export type KeyTerm = z.infer<typeof KeyTerm>

/** A titled part of a longer explanation. */
export const Section = z.object({
  heading: z.string().trim().min(1).max(40),
  text: z.string().trim().min(1),
})
export type Section = z.infer<typeof Section>

export const StepInput = z.object({
  kind,
  title: z.string().trim().min(1).max(60),
  explanation: z.string().trim().min(1).describe('The main point, before the sections'),
  sections: z.array(Section).max(4).default([]),
  citation: Citation,
  alsoSee,
  keyTerms: z.array(KeyTerm).max(2).default([]),
})
export const AddStepsInput = z.object({ steps: z.array(StepInput).min(1).max(10) })

/** From the page. No choice means Skip. */
export const AnswerInput = z.object({
  questionId: z.string().min(1),
  choice: z.number().int().min(0).max(3).optional(),
})
export type AnswerInput = z.infer<typeof AnswerInput>

/** From the page: show the hint of the open Question. */
export const HintInput = z.object({ questionId: z.string().min(1) })
export type HintInput = z.infer<typeof HintInput>

/** What a run built on an earlier one is about: the Steps learned, or the Questions missed. */
export interface BasedOn {
  title: string
  text: string
  file: string
  /** Missing when it was about the whole file. */
  startLine?: number
  endLine?: number
}

/** What one wait_for_user call returns. Exactly one per call. */
export type AgentEvent =
  | {
      type: 'started'
      focus: Focus
      mode: Mode
      audience: Audience
      count: number
      scope: Scope
      rules: string
      basedOn?: BasedOn[]
    }
  | { type: 'completed'; points: number; outOf: number; grade: string }
  | { type: 'ended_early' }
  | { type: 'still_waiting' }
  /** Nothing more will come. */
  | { type: 'closed' }

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length

export * from './record.js'
export * from './score.js'
