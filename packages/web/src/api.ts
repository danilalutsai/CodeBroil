import type {
  AnswerInput,
  Mode,
  PageState,
  RecordSummary,
  RunRecord,
  ScopeOptions,
  StartChoice,
} from '@codebroil/shared';

/** The page is newer than the server that serves it: the agent still runs the old one. */
export const OUTDATED =
  'CodeBroil was updated, but your agent still runs the old version. Restart CodeBroil in your agent (in Claude Code: /mcp, then codebroil, then Reconnect), then say “Use CodeBroil.” again.';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  // An older server answers routes it does not know with the page itself.
  if (!res.headers.get('content-type')?.includes('json')) throw new Error(OUTDATED);
  return res.json();
}

/** Every action answers with the new state. */
async function post(path: string, body: unknown): Promise<PageState> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `${path}: HTTP ${res.status}`);
  return data;
}

export const fetchAppMode = () => get<{ mode: 'live' | 'history' }>('./api/mode');
export const fetchState = () => get<PageState>('./api/state');
export const fetchScopes = () => get<ScopeOptions>('./api/scopes');
export const postStart = (choice: StartChoice) => post('./api/start', choice);
export const postAnswer = (answer: AnswerInput) => post('./api/answer', answer);
export const postHint = (questionId: string) => post('./api/hint', { questionId });
export const postEnd = () => post('./api/end', {});
export const postExit = () => post('./api/home', {});
export const postNext = (mode: Mode) => post('./api/next', { mode });


/** A whole file the current run cites, or with `record` (a ref) one a past run cites. */
export const fetchFile = async (path: string, record?: string) =>
  (
    await get<{ lines: string[] }>(
      `./api/file?path=${encodeURIComponent(path)}${record ? `&record=${encodeURIComponent(record)}` : ''}`,
    )
  ).lines;

export const fetchHistory = () => get<RecordSummary[]>('./api/history');
export const fetchRecord = (ref: string) =>
  get<RunRecord>(`./api/records/${ref.split('/').map(encodeURIComponent).join('/')}`);

/** Where the History gets past runs from. */
export interface HistoryStore {
  list(): Promise<RecordSummary[]>;
  record(ref: string): Promise<RunRecord>;
  /** A whole file the record cites, when it can still be read. */
  file(path: string, ref: string): Promise<string[] | undefined>;
  /** Made-up runs, as on the website: nothing can be built on them. */
  sample?: boolean;
}

export const LIVE_HISTORY: HistoryStore = {
  list: fetchHistory,
  record: fetchRecord,
  file: fetchFile,
};
