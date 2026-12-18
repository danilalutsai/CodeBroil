import { readFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize } from 'node:path'
import {
  AnswerInput,
  NextRequest,
  type PageState,
  QuestionRef,
  StartChoice,
} from '@codebroil/shared'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { type Session, SessionError } from './session.js'
import { listRecords, markAbandoned, readRecord } from './store.js'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

/** The built page itself, with SPA fallback to index.html. */
function serveWeb(app: Hono, webDir: string | undefined) {
  app.get('*', async (c) => {
    if (!webDir) return c.text('The page is not built', 404)
    const path = normalize(c.req.path).replace(/^(\.\.[/\\])+/, '')
    for (const candidate of [join(webDir, path), join(webDir, 'index.html')]) {
      try {
        const body = await readFile(candidate)
        const type = TYPES[extname(candidate)] ?? 'application/octet-stream'
        return c.body(body, 200, { 'content-type': type })
      } catch {
        // try the next candidate (SPA fallback to index.html)
      }
    }
    return c.text('Not found', 404)
  })
}

/** What the page talks to: the current session (it changes when a new one starts) and the next-step action. */
export interface PageHost {
  session(): Session
  /** State the page needs that is not derived from the session's events. */
  extras(): Partial<PageState>
  /** "Interview me on this" / "Study this Topic" while the agent waits; SessionError otherwise. */
  next(request: NextRequest): Promise<void>
}

/** HTTP surface used by the page: read state, post user actions, and the built page itself. */
export function createPageApp(host: PageHost, webDir: string | undefined): Hono {
  const app = new Hono()

  app.get('/api/mode', (c) => c.json({ mode: 'interview' }))
  app.get('/api/state', (c) => c.json({ ...host.session().getState(), ...host.extras() }))

  app.post('/api/next', async (c) => {
    const parsed = NextRequest.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) return c.json({ error: 'Say what to do next' }, 400)
    try {
      await host.next(parsed.data)
    } catch (e) {
      if (e instanceof SessionError) return c.json({ error: e.message }, 409)
      throw e
    }
    return c.json({ ok: true })
  })

  app.post('/api/start', async (c) => {
    const parsed = StartChoice.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) return c.json({ error: 'Pick an Audience and a Question count' }, 400)
    try {
      host.session().start(parsed.data)
    } catch (e) {
      if (e instanceof SessionError) return c.json({ error: e.message }, 409)
      throw e
    }
    return c.json({ ok: true })
  })

  for (const [path, act] of [
    ['/api/skip', (id: string) => host.session().skip(id)],
    ['/api/hint', (id: string) => host.session().requestHint(id)],
  ] as const) {
    app.post(path, async (c) => {
      const parsed = QuestionRef.safeParse(await c.req.json().catch(() => null))
      if (!parsed.success) return c.json({ error: 'questionId is required' }, 400)
      try {
        act(parsed.data.questionId)
      } catch (e) {
        if (e instanceof SessionError) return c.json({ error: e.message }, 409)
        throw e
      }
      return c.json({ ok: true })
    })
  }

  app.post('/api/end', (c) => {
    try {
      host.session().endEarly()
    } catch (e) {
      if (e instanceof SessionError) return c.json({ error: e.message }, 409)
      throw e
    }
    return c.json({ ok: true })
  })

  app.post('/api/answer', async (c) => {
    const parsed = AnswerInput.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) return c.json({ error: 'An Answer needs questionId and some text' }, 400)
    try {
      host.session().submitAnswer(parsed.data)
    } catch (e) {
      if (e instanceof SessionError) return c.json({ error: e.message }, 409)
      throw e
    }
    return c.json({ ok: true })
  })

  serveWeb(app, webDir)
  return app
}

/** The History viewer (`codebroil open`): read-only access to past records. */
export function createHistoryApp(home: string, webDir: string | undefined): Hono {
  const app = new Hono()
  app.get('/api/mode', (c) => c.json({ mode: 'history' }))
  app.get('/api/history', (c) => {
    markAbandoned(home)
    return c.json(listRecords(home))
  })
  app.get('/api/records/:dir/:file', (c) => {
    const record = readRecord(home, `${c.req.param('dir')}/${c.req.param('file')}`)
    return record ? c.json(record) : c.json({ error: 'No such record' }, 404)
  })
  serveWeb(app, webDir)
  return app
}

export interface RunningPage {
  url: string
  close(): Promise<void>
}

/** Start the page on a free localhost port. */
export function startPageServer(app: Hono): Promise<RunningPage> {
  return new Promise((resolve) => {
    const server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, (info) => {
      const { port } = info as AddressInfo
      resolve({
        url: `http://127.0.0.1:${port}/`,
        close: () => new Promise((done) => server.close(() => done())),
      })
    })
  })
}
