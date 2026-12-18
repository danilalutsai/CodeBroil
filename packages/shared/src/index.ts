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

export const Verdict = z.enum(['good', 'partly_right', 'weak'])
export type Verdict = z.infer<typeof Verdict>

export const AskQuestionInput = z.object({
  question: z.string().min(1),
  citations: z.array(Citation).min(1),
})
export type AskQuestionInput = z.infer<typeof AskQuestionInput>

export const FeedbackInput = z.object({
  verdict: Verdict,
  text: z.string().min(1),
})
export type FeedbackInput = z.infer<typeof FeedbackInput>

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
  text: string
  excerpts: Excerpt[]
}

export type PageStatus = 'idle' | 'waiting_for_answer' | 'waiting_for_feedback' | 'feedback'

/** Everything the page needs to render; the page holds no state of its own. */
export interface PageState {
  status: PageStatus
  question?: QuestionView
  answer?: string
  feedback?: FeedbackInput
}

export const AnswerInput = z.object({
  questionId: z.string().min(1),
  answer: z.string().trim().min(1),
})
export type AnswerInput = z.infer<typeof AnswerInput>

/** What one wait_for_answer call returns. Exactly one per call. */
export type AgentEvent =
  { type: 'answered'; questionId: string; answer: string } | { type: 'still_waiting' }
