import type { PageState } from '@codebroil/shared'

/** The page's only link to the local server. Later a record file can stand in for it. */
export async function fetchState(): Promise<PageState> {
  const res = await fetch('./api/state')
  if (!res.ok) throw new Error(`state: HTTP ${res.status}`)
  return res.json()
}

export async function submitAnswer(questionId: string, answer: string): Promise<void> {
  const res = await fetch('./api/answer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ questionId, answer }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `answer: HTTP ${res.status}`)
  }
}
