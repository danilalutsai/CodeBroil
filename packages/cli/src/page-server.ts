import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import {
  AnswerInput,
  HintInput,
  Mode,
  type PageState,
  type RecordSummary,
  type RunRecord,
  type ScopeOptions,
  StartChoice,
} from '@codebroil/shared';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { z } from 'zod';
import { CitationError } from './excerpt.js';
import { type Session, SessionError } from './session.js';
import { listRecords, markAbandoned, readRecord } from './store.js';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

/** The built page itself, with SPA fallback to index.html. */
function serveWeb(app: Hono, webDir: string | undefined) {
  app.get('*', async (c) => {
    if (c.req.path.startsWith('/api/')) return c.json({ error: 'No such route' }, 404);
    if (!webDir) return c.text('The page is not built', 404);
    const path = normalize(c.req.path).replace(/^(\.\.[/\\])+/, '');
    for (const candidate of [join(webDir, path), join(webDir, 'index.html')]) {
      try {
        const body = await readFile(candidate);
        const type = TYPES[extname(candidate)] ?? 'application/octet-stream';
        return c.body(body, 200, { 'content-type': type });
      } catch {
        // try the next candidate (SPA fallback to index.html)
      }
    }
    return c.text('Not found', 404);
  });
}

/** What the page talks to. */
export interface PageHost {
  session: Session;
  /** The state the page may see. */
  state(): PageState;
  scopes(): ScopeOptions;
  /** A whole file the current run cites, or undefined when it cannot be shown. */
  /** With `ref`, a file a past record of this Project cites. */
  file(path: string, ref?: string): Promise<string[] | undefined>;
  start(choice: StartChoice): Promise<void>;
  /** Start a run built on the one just finished, while the agent waits. */
  next(mode: Mode): Promise<void>;
  /** Past records, newest first. */
  history(): RecordSummary[];
  record(ref: string): RunRecord | undefined;
}

/** Read-only access to past records, in the main page and in the History viewer. */
function historyRoutes(app: Hono, history: () => RecordSummary[], record: PageHost['record']) {
  app.get('/api/history', (c) => c.json(history()));
  app.get('/api/records/:dir/:file', (c) => {
    const found = record(`${c.req.param('dir')}/${c.req.param('file')}`);
    return found ? c.json(found) : c.json({ error: 'No such record' }, 404);
  });
}

/** HTTP surface used by the page: read state, post user actions, and the built page itself. */
export function createPageApp(host: PageHost, webDir: string | undefined): Hono {
  const app = new Hono();

  app.get('/api/mode', (c) => c.json({ mode: 'live' }));
  app.get('/api/state', (c) => c.json(host.state()));
  app.get('/api/scopes', (c) => c.json(host.scopes()));
  app.get('/api/file', async (c) => {
    const lines = await host.file(c.req.query('path') ?? '', c.req.query('record') || undefined);
    return lines ? c.json({ lines }) : c.json({ error: 'Not available' }, 404);
  });

  function action<T>(path: string, schema: z.ZodType<T>, run: (body: T) => unknown) {
    app.post(path, async (c) => {
      const parsed = schema.safeParse(await c.req.json().catch(() => null));
      if (!parsed.success) return c.json({ error: 'Invalid request' }, 400);
      try {
        await run(parsed.data);
      } catch (e) {
        if (e instanceof SessionError || e instanceof CitationError) {
          return c.json({ error: e.message }, 409);
        }
        throw e;
      }
      return c.json(host.state());
    });
  }
  action('/api/start', StartChoice, (choice) => host.start(choice));
  action('/api/hint', HintInput, ({ questionId }) => host.session.hint(questionId));
  action('/api/answer', AnswerInput, (answer) => host.session.answer(answer));
  action('/api/end', z.object({}), () => host.session.endEarly());
  action('/api/home', z.object({}), () => host.session.exit());
  action('/api/next', z.object({ mode: Mode }), ({ mode }) => host.next(mode));
  historyRoutes(app, host.history, host.record);

  serveWeb(app, webDir);
  return app;
}

/** The History viewer (`codebroil open`): read-only access to past records. */
export function createHistoryApp(home: string, webDir: string | undefined): Hono {
  const app = new Hono();
  app.get('/api/mode', (c) => c.json({ mode: 'history' }));
  historyRoutes(
    app,
    () => {
      markAbandoned(home);
      return listRecords(home);
    },
    (ref) => readRecord(home, ref),
  );
  serveWeb(app, webDir);
  return app;
}

export interface RunningPage {
  url: string;
  close(): Promise<void>;
}

/** Start the page on a free localhost port. */
export function startPageServer(app: Hono): Promise<RunningPage> {
  return new Promise((resolve) => {
    const server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, (info) => {
      const { port } = info as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}/`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}
