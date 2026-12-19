import type { PageState, QuizQuestion } from './record.js'

export const POINTS = { right: 1, wrong: -0.5, note: 0.25 } as const

export type Outcome = 'right' | 'wrong' | 'skipped'

/** How an answered Question went; undefined while it is open. */
export function outcomeOf(q: QuizQuestion): Outcome | undefined {
  if (!q.answer) return undefined
  if (q.answer.choice === undefined) return 'skipped'
  return q.answer.choice === q.correct ? 'right' : 'wrong'
}

/** A Note can only add to a right answer. */
export const notePending = (q: QuizQuestion) =>
  outcomeOf(q) === 'right' && Boolean(q.answer?.note) && !q.noteGrade

export function pointsOf(q: QuizQuestion): number {
  const outcome = outcomeOf(q)
  if (outcome === 'wrong') return POINTS.wrong
  if (outcome !== 'right') return 0
  return POINTS.right + (q.noteGrade?.accepted ? POINTS.note : 0)
}

/** The grading scale, as shares of one point per Question. */
export const GRADES = [
  { from: 0, label: 'Not yet' },
  { from: 0.4, label: 'Getting there' },
  { from: 0.7, label: 'Solid' },
  { from: 0.9, label: 'Interview-ready' },
] as const

export interface Score {
  points: number
  /** One point per Question; Notes can push points above it. */
  outOf: number
  /** points / outOf, kept between 0 and 1. */
  ratio: number
  grade: string
  right: number
  wrong: number
  skipped: number
  answered: number
  notePoints: number
}

/** An Interview ended early is graded on the Questions reached. */
export function scoreOf(state: PageState): Score {
  const answered = state.questions.filter((q) => q.answer)
  const n = (o: Outcome) => answered.filter((q) => outcomeOf(q) === o).length
  const points = answered.reduce((sum, q) => sum + pointsOf(q), 0)
  const planned = state.run?.count ?? state.questions.length
  const outOf = state.ended === 'ended_early' ? answered.length : planned
  const ratio = outOf ? Math.min(1, Math.max(0, points / outOf)) : 0
  return {
    points,
    outOf,
    ratio,
    grade: GRADES.findLast((g) => ratio >= g.from)?.label ?? GRADES[0].label,
    right: n('right'),
    wrong: n('wrong'),
    skipped: n('skipped'),
    answered: answered.length,
    notePoints: answered.filter((q) => pointsOf(q) > POINTS.right).length * POINTS.note,
  }
}

/** "+1", "−0.5", "0". */
export function formatPoints(points: number, sign = true): string {
  if (points < 0) return `−${Math.abs(points)}`
  return sign && points > 0 ? `+${points}` : `${points}`
}

/** Questions worth learning: wrong first, then skipped. */
export const missed = (state: PageState): QuizQuestion[] => [
  ...state.questions.filter((q) => outcomeOf(q) === 'wrong'),
  ...state.questions.filter((q) => outcomeOf(q) === 'skipped'),
]
