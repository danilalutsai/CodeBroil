import {
  type PageState,
  type QuizQuestion,
  type RecordSummary,
  type RunRecord,
  stateFromEvents,
} from './record.js';

export const POINTS = { right: 1, wrong: -0.5, skipped: 0 } as const;
/** Taken off whatever the answer gets, when the hint was shown. */
export const HINT_COST = 0.25;

export type Outcome = 'right' | 'wrong' | 'skipped';

/** How an answered Question went; undefined while it is open. */
export function outcomeOf(q: QuizQuestion): Outcome | undefined {
  if (!q.answer) return undefined;
  if (q.answer.choice === undefined) return 'skipped';
  return q.answer.choice === q.correct ? 'right' : 'wrong';
}

export function pointsOf(q: QuizQuestion): number {
  const outcome = outcomeOf(q);
  if (!outcome) return 0;
  return POINTS[outcome] - (q.hinted ? HINT_COST : 0);
}

/** The grading scale, as shares of one point per Question. */
export const GRADES = [
  { from: 0, label: 'Not yet' },
  { from: 0.4, label: 'Getting there' },
  { from: 0.7, label: 'Solid' },
  { from: 0.9, label: 'Interview-ready' },
] as const;

export interface Score {
  points: number;
  /** One point per Question. */
  outOf: number;
  /** points / outOf, kept between 0 and 1. */
  ratio: number;
  grade: string;
  right: number;
  wrong: number;
  skipped: number;
  /** Answered Questions whose hint was shown. */
  hinted: number;
  answered: number;
}

/** An Interview ended early is graded on the Questions reached. */
export function scoreOf(state: PageState): Score {
  const answered = state.questions.filter((q) => q.answer);
  const n = (o: Outcome) => answered.filter((q) => outcomeOf(q) === o).length;
  const points = answered.reduce((sum, q) => sum + pointsOf(q), 0);
  const planned = state.run?.count ?? state.questions.length;
  const outOf = state.ended === 'ended_early' ? answered.length : planned;
  const ratio = outOf ? Math.min(1, Math.max(0, points / outOf)) : 0;
  return {
    points,
    outOf,
    ratio,
    grade: GRADES.findLast((g) => ratio >= g.from)?.label ?? GRADES[0].label,
    right: n('right'),
    wrong: n('wrong'),
    skipped: n('skipped'),
    hinted: answered.filter((q) => q.hinted).length,
    answered: answered.length,
  };
}

/** "+1", "−0.5", "0". */
export function formatPoints(points: number, sign = true): string {
  if (points < 0) return `−${Math.abs(points)}`;
  return sign && points > 0 ? `+${points}` : `${points}`;
}

/** Questions worth learning: wrong first, then skipped. */
export const missed = (state: PageState): QuizQuestion[] => [
  ...state.questions.filter((q) => outcomeOf(q) === 'wrong'),
  ...state.questions.filter((q) => outcomeOf(q) === 'skipped'),
];

/** How a record shows in the History list; undefined for a record with no run in it. */
export function summaryOf(ref: string, record: RunRecord): RecordSummary | undefined {
  const state = stateFromEvents(record.events);
  if (!state.run) return undefined;
  const score = scoreOf(state);
  return {
    ref,
    id: record.id,
    project: record.project,
    createdAt: record.createdAt,
    status: record.status,
    run: state.run,
    reached: state.run.mode === 'learn' ? state.steps.length : score.answered,
    points: score.points,
  };
}
