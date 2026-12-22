import type {
  AnswerInput,
  Mode,
  PageState,
  RecordSummary,
  RunRecord,
  ScopeOptions,
  StartChoice,
} from '@codebroil/shared'

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return res.json()
}

/** Every action answers with the new state. */
async function post(path: string, body: unknown): Promise<PageState> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `${path}: HTTP ${res.status}`)
  return data
}

export const fetchAppMode = () => get<{ mode: 'live' | 'history' }>('./api/mode')
export const fetchState = () => get<PageState>('./api/state')
export const fetchScopes = () => get<ScopeOptions>('./api/scopes')
export const postStart = (choice: StartChoice) => post('./api/start', choice)
export const postAnswer = (answer: AnswerInput) => post('./api/answer', answer)
export const postHint = (questionId: string) => post('./api/hint', { questionId })
export const postEnd = () => post('./api/end', {})
export const postExit = () => post('./api/home', {})
export const postNext = (mode: Mode) => post('./api/next', { mode })

export const fetchFile = async (path: string) =>
  (await get<{ lines: string[] }>(`./api/file?path=${encodeURIComponent(path)}`)).lines

export const fetchHistory = () => get<RecordSummary[]>('./api/history')
export const fetchRecord = (ref: string) =>
  get<RunRecord>(`./api/records/${ref.split('/').map(encodeURIComponent).join('/')}`)
