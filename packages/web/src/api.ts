import type {
  InterviewRecord,
  NextRequest,
  PageState,
  RecordSummary,
  StartChoice,
} from '@codebroil/shared'

/** The page's only link to the local server. Later a record file can stand in for it. */
export async function fetchState(): Promise<PageState> {
  const res = await fetch('./api/state')
  if (!res.ok) throw new Error(`state: HTTP ${res.status}`)
  return res.json()
}

async function post(path: string, body: unknown): Promise<void> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error ?? `${path}: HTTP ${res.status}`)
  }
}

export const submitAnswer = (questionId: string, answer: string) =>
  post('./api/answer', { questionId, answer })

export const submitStart = (choice: StartChoice) => post('./api/start', choice)

export const requestSkip = (questionId: string) => post('./api/skip', { questionId })

export const requestHint = (questionId: string) => post('./api/hint', { questionId })

export const requestEnd = () => post('./api/end', {})

export const requestNext = (request: NextRequest) => post('./api/next', request)

export type Mode = 'interview' | 'history'

export async function fetchMode(): Promise<Mode> {
  const res = await fetch('./api/mode')
  if (!res.ok) throw new Error(`mode: HTTP ${res.status}`)
  return (await res.json()).mode
}

export async function fetchHistory(): Promise<RecordSummary[]> {
  const res = await fetch('./api/history')
  if (!res.ok) throw new Error(`history: HTTP ${res.status}`)
  return res.json()
}

export async function fetchRecord(ref: string): Promise<InterviewRecord> {
  const res = await fetch(`./api/records/${ref.split('/').map(encodeURIComponent).join('/')}`)
  if (!res.ok) throw new Error(`record: HTTP ${res.status}`)
  return res.json()
}
