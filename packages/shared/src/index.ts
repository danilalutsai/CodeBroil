import { z } from 'zod'

/** Lines of one file that a Question points at. Lines are 1-based and inclusive. */
export const Citation = z
  .object({
    file: z.string().min(1).describe('Path relative to the Project root'),
    startLine: z.number().int().min(1),
    endLine: z.number().int().min(1),
  })
  .refine((c) => c.endLine >= c.startLine, { message: 'endLine must be >= startLine' })
export type Citation = z.infer<typeof Citation>

/** Who the user is explaining to. Order is the picker order: rising depth, then Recruiter. */
export const Audience = z.enum([
  'non_developer',
  'junior_dev',
  'mid_level_dev',
  'senior_dev',
  'recruiter',
])
export type Audience = z.infer<typeof Audience>

export const AUDIENCES: Record<Audience, { label: string; example: string }> = {
  non_developer: {
    label: 'Non-developer',
    example: 'What does this part do for the people who use the app?',
  },
  junior_dev: {
    label: 'Junior dev',
    example: 'Walk me through what happens when the user presses Save.',
  },
  mid_level_dev: {
    label: 'Mid-level dev',
    example: 'Why did you build it this way, and how would you test it?',
  },
  senior_dev: {
    label: 'Senior dev',
    example: 'What happens if 10,000 of these run at the same moment?',
  },
  recruiter: {
    label: 'Recruiter',
    example: 'What was the hardest part, and what would you change now?',
  },
}

export const QUESTION_COUNTS = [3, 5, 10, 25] as const
export const QuestionCount = z.union(QUESTION_COUNTS.map((n) => z.literal(n)))
export type QuestionCount = (typeof QUESTION_COUNTS)[number]
export const DEFAULT_QUESTION_COUNT: QuestionCount = 5

/** A named part of the code with its files, declared at the start. */
export const Topic = z.object({
  name: z.string().trim().min(1),
  files: z.array(z.string().min(1)).min(1).describe('Paths relative to the Project root'),
})
export type Topic = z.infer<typeof Topic>

export const StartInterviewInput = z.object({
  topics: z
    .array(Topic)
    .min(1)
    .max(8)
    .optional()
    .describe(
      '4-8 Topics (fewer only when copying the Topics of an earlier session). Omit on the first call to open the page while you read the code.',
    ),
  focus: z
    .string()
    .min(1)
    .optional()
    .describe(
      'Folder the Interview is limited to, relative to the Project root (for a feature: the folder that holds it). Required for big Projects.',
    ),
  audience: Audience.optional().describe(
    'If the user named who should ask (e.g. "senior dev", "recruiter"), pass it on the very first call so the start screen preselects it',
  ),
  from: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Id of the CodeBroil Recap or Interview this one follows, when the user's prompt gives one",
    ),
})
export type StartInterviewInput = z.infer<typeof StartInterviewInput>

/** What the user starts: an Interview (Questions and Feedback) or a Recap (an explanation, Topic by Topic). */
export type SessionKind = 'interview' | 'recap'

/** The earlier session this one follows: a Recap before an Interview, an Interview before a Recap. */
export interface SessionLink {
  id: string
  kind: SessionKind
  createdAt: string
}

/** From the page, after a Recap or a Report: what to do next. */
export const NextRequest = z.discriminatedUnion('action', [
  z.object({ action: z.literal('interview') }),
  z.object({ action: z.literal('study'), topic: z.string().min(1) }),
])
export type NextRequest = z.infer<typeof NextRequest>

/** Noted on a session whose Topics could not be copied from the one it follows. */
export const TOPICS_REDECLARED = 'Topics re-declared: files changed'

/** The user's choices on the start screen. A Recap has no Question count. */
export const StartChoice = z.object({ audience: Audience, count: QuestionCount.optional() })
export type StartChoice = z.infer<typeof StartChoice>

export const Verdict = z.enum(['good', 'partly_right', 'weak'])
export type Verdict = z.infer<typeof Verdict>

export const AskQuestionInput = z.object({
  topic: z.string().min(1).describe('Name of the declared Topic this Question belongs to'),
  question: z.string().min(1),
  citations: z.array(Citation).min(1),
})
export type AskQuestionInput = z.infer<typeof AskQuestionInput>

/** From the agent. After an Answer: everything. After a Skip: only strongAnswer. */
export const FeedbackInput = z.object({
  verdict: Verdict.optional().describe('Required after an Answer; omit after a Skip'),
  good: z.array(z.string().min(1)).optional().describe('What the Answer got right'),
  missing: z.array(z.string().min(1)).optional().describe('What the Answer missed or got wrong'),
  citations: z
    .array(Citation)
    .optional()
    .describe("Lines the Feedback refers to; files of the Question's Topic"),
  strongAnswer: z
    .string()
    .min(1)
    .describe(
      'A model Answer pitched at the Audience, within its word limit. Hidden until the user asks.',
    ),
})
export type FeedbackInput = z.infer<typeof FeedbackInput>

export const HintInput = z.object({
  text: z.string().min(1).describe('At most 40 words, pitched at the Audience'),
})

/** Feedback as the page shows it. */
export interface FeedbackView {
  /** Absent after a Skip. */
  verdict?: Verdict
  good: string[]
  missing: string[]
  excerpts: Excerpt[]
  strongAnswer: string
}

/** Count words the way limits are enforced. */
export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length
}

/** The cited lines plus a little context, as stored and shown. Never a whole file. */
export interface Excerpt {
  file: string
  /** Line number of lines[0]. */
  firstLine: number
  lines: string[]
  highlight: { startLine: number; endLine: number }
}

export interface QuestionView {
  id: string
  /** 1-based position in the Interview. */
  number: number
  topic: string
  text: string
  excerpts: Excerpt[]
  /** The user asked for the one Hint; text arrives when the agent sends it. */
  hintRequested?: boolean
  hint?: string
}

export type PageStatus =
  | 'idle'
  /** Recap: the user pressed Start, the agent is writing it. */
  | 'waiting_for_recap'
  /** Recap: shown. */
  | 'recap'
  | 'setup'
  | 'waiting_for_question'
  | 'waiting_for_answer'
  | 'waiting_for_feedback'
  | 'feedback'
  | 'ended'

/** Everything the page needs to render; the page holds no state of its own. */
export interface PageState {
  status: PageStatus
  /** Absent for an Interview. */
  kind?: 'recap'
  /** Declared Topics; absent while the agent is still preparing them. */
  topics?: Topic[]
  focus?: string
  /** Audience the agent preselected from the chat, shown on the start screen. */
  preselectedAudience?: Audience
  /** The user's choices, once they pressed Start. */
  interview?: StartChoice
  question?: QuestionView
  answer?: string
  /** The user skipped this Question: its Outcome is Skipped. */
  skipped?: boolean
  feedback?: FeedbackView
  /** One per Question that got its Outcome, in order. */
  outcomes?: Outcome[]
  /** Set once the Interview is over. */
  ended?: 'completed' | 'ended_early'
  /** The agent's Study next advice, once sent. */
  advice?: StudyAdvice[]
  /** The Recap, one part per Topic, once the agent sent it. */
  recap?: RecapPart[]
  /** The session this one follows. */
  from?: SessionLink
  /** E.g. that the Topics had to be re-declared. */
  note?: string
  /** Live session only, not from events: id of its record. */
  recordId?: string
  /**
   * Live session only, not from events. After a Recap or a Report: "live" while the agent
   * waits, so a click starts the next session; "copy" after that, so a click copies a prompt.
   */
  followUp?: 'live' | 'copy'
}

export const KeyTerm = z.object({
  term: z.string().trim().min(1),
  meaning: z.string().trim().min(1).describe('What the term means, in plain words'),
})
export type KeyTerm = z.infer<typeof KeyTerm>

export const RecapPartInput = z.object({
  topic: z.string().min(1).describe('Name of the declared Topic this part explains'),
  explanation: z
    .string()
    .trim()
    .min(1)
    .describe("The Topic explained at the Audience's depth, within its word limit"),
  citations: z
    .array(Citation)
    .min(1)
    .describe('The lines the explanation is about; files of this Topic'),
  keyTerms: z
    .array(KeyTerm)
    .describe("Terms worth knowing, each explained in plain words; at most the Audience's limit"),
})

export const ShowRecapInput = z.object({
  parts: z
    .array(RecapPartInput)
    .min(1)
    .describe('One part per declared Topic, in the order to read them'),
})
export type ShowRecapInput = z.infer<typeof ShowRecapInput>

/** One Topic of a Recap as the page shows it. */
export interface RecapPart {
  topic: string
  explanation: string
  excerpts: Excerpt[]
  keyTerms: KeyTerm[]
}

/** How one Question ended: a Verdict, or Skipped. */
export interface Outcome {
  questionId: string
  number: number
  topic: string
  question: string
  verdict?: Verdict
  skipped?: true
  hintUsed: boolean
}

export const StudyAdvice = z.object({
  topic: z.string().min(1).describe('A Topic listed in Study next'),
  text: z.string().min(1).describe('One concrete suggestion: what to read or try'),
  files: z
    .array(z.string().min(1))
    .optional()
    .describe('Project files the suggestion points at; they must exist'),
})
export type StudyAdvice = z.infer<typeof StudyAdvice>

export const FinishInput = z.object({
  advice: z.array(StudyAdvice).describe('One item per Study next Topic'),
})

export const QuestionRef = z.object({ questionId: z.string().min(1) })

export const AnswerInput = z.object({
  questionId: z.string().min(1),
  answer: z.string().trim().min(1),
})
export type AnswerInput = z.infer<typeof AnswerInput>

/** What one wait_for_answer call returns. Exactly one per call. */
export type AgentEvent =
  | { type: 'started'; audience: Audience; count?: QuestionCount; rules: string }
  | { type: 'answered'; questionId: string; answer: string }
  | { type: 'hint_requested'; questionId: string }
  | { type: 'skipped'; questionId: string }
  | { type: 'ended_early' }
  | { type: 'still_waiting' }
  /** After a Recap: the user wants an Interview on the same Topics. */
  | { type: 'interview_requested'; topicsCopied: boolean }
  /** After a Report: the user wants a Recap of one Topic. */
  | { type: 'study_requested'; topic: string; topicsCopied: boolean }
  /** The follow-up window is over; nothing more will come. */
  | { type: 'closed' }

export * from './record.js'

export * from './report.js'
