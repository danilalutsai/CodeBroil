import type { Run, RunRecord } from '@codebroil/shared';

/** Without earlier runs to go by: a fixed start, then more time the more code there is. */
const BASE_MS = { interview: 25_000, learn: 35_000 } as const;
const PER_1000_LINES_MS = 6_000;
/** Small parts still take a while: the agent starts, reads and writes. */
const OFFSET_LINES = 2_000;
const MIN_MS = 10_000;
const MAX_MS = 10 * 60_000;
/** Only the latest runs: agents and models change. */
const SAMPLES = 8;

const clamp = (ms: number) => Math.round(Math.min(MAX_MS, Math.max(MIN_MS, ms)));

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

/** How long one earlier run took from Start to its first Question or Step. */
function firstWait(record: RunRecord): { run: Run; ms: number } | undefined {
  const started = record.events.find((e) => e.type === 'started');
  const first = record.events.find((e) => e.type === 'questions' || e.type === 'steps');
  if (started?.type !== 'started' || !first) return undefined;
  const ms = Date.parse(first.at) - Date.parse(started.at);
  if (!Number.isFinite(ms) || ms <= 0 || ms > MAX_MS) return undefined;
  const { type: _t, at: _a, ...run } = started;
  return { run, ms };
}

/**
 * About how long until the first Question or Step of `run`: from the user's earlier runs of the
 * same mode (and focus, when there are enough), scaled to this part's size, or a guess from size.
 */
export function expectedWait(run: Run, past: RunRecord[]): number {
  const lines = run.lines ?? 0;
  const sameMode = past
    .flatMap((r) => {
      const w = firstWait(r);
      return w && w.run.mode === run.mode && w.run.lines !== undefined && !w.run.basedOn
        ? [{ ...w, at: r.createdAt }]
        : [];
    })
    .sort((a, b) => b.at.localeCompare(a.at));
  const sameFocus = sameMode.filter(
    (w) => (w.run.focus ?? 'architecture') === (run.focus ?? 'architecture'),
  );
  const samples = (sameFocus.length >= 2 ? sameFocus : sameMode).slice(0, SAMPLES);
  if (samples.length >= 2) {
    return clamp(
      median(
        samples.map((w) => (w.ms * (lines + OFFSET_LINES)) / ((w.run.lines ?? 0) + OFFSET_LINES)),
      ),
    );
  }
  return clamp(BASE_MS[run.mode] + (lines / 1000) * PER_1000_LINES_MS);
}
