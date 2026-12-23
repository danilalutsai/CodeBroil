import { randomInt, randomUUID } from 'node:crypto';
import {
  AddQuestionsInput,
  AddStepsInput,
  type BasedOn,
  type Citation,
  type Excerpt,
  type Focus,
  hideAnswers,
  type Kind,
  type Mode,
  missed,
  type PageState,
  type QuizQuestion,
  type RecordEvent,
  type Run,
  type RunRecord,
  SCHEMA_VERSION,
  type Scope,
  type StartChoice,
  StartSessionInput,
  type Step,
  stateFromEvents,
  wordCount,
} from '@codebroil/shared';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { citedLinesMax, LIMITS, rulesFor } from './audiences.js';
import { CitationError, readExcerpt, readWhole } from './excerpt.js';
import { createPageApp, type RunningPage, startPageServer } from './page-server.js';
import { resolveScope, scopeOptions } from './scope.js';
import { Session, SessionError } from './session.js';
import { codeFiles, DEFAULT_MAX_TOKENS, inScope } from './size.js';
import {
  codebroilHome,
  findRecords,
  gitSnapshot,
  listRecords,
  markAbandoned,
  projectKey,
  RecordFile,
  readRecord,
} from './store.js';
import { expectedWait } from './wait.js';

/** The package version; a test keeps it equal to package.json. */
export const VERSION = '1.1.0';

/** How long one wait_for_user call waits: under the ~60s tool timeout of Codex and Cursor CLI (ADR 0001). */
export const DEFAULT_WAIT_MS = 45_000;

export interface CodebroilOptions {
  /** The Project root; citations are relative to it. */
  root: string;
  /** The built page, or undefined when only the API is needed (tests). */
  webDir?: string;
  /** Opens the page for the user. Tests pass a no-op. */
  openBrowser: (url: string) => unknown;
  waitMs?: number;
  /** Where records are saved; defaults to ~/.codebroil. */
  home?: string;
  /** Size of code, in estimated tokens, one run may cover. */
  maxTokens?: number;
  /** How long the agent keeps waiting for a next run. Defaults: 10 min after an Interview, 30 after Learn. */
  nextMs?: number;
}

export interface Codebroil {
  server: McpServer;
  /** URL of the page, once start_session has opened it. */
  pageUrl(): string | undefined;
  /** Path of the current record, once a run has started. */
  recordPath(): string | undefined;
  close(): Promise<void>;
}

const INSTRUCTIONS = `CodeBroil teaches the user their own code, or quizzes them on it, on a local page. Use it when they ask to be interviewed, quizzed or tested on their code (Interview), or to learn, review or understand it (Learn).
Flow:
1. Call start_session right away. Do not read code yet: the user picks the focus (Architecture or Syntax), the mode, the part of the code, the level and the count on the page. Preselect only what they said in chat.
2. Call wait_for_user until it returns started. It carries the choices and the rules.
3. Read the code in scope, then send everything in batches: add_questions for an Interview, add_steps for Learn. The page grades the quiz itself.
4. Keep calling wait_for_user. On started the user began another run: go to 3. Stop on closed.
"still_waiting" only means the user is busy: call wait_for_user again. There is no time limit.
If the user closed the page, call open_page.`;

const text = (t: string): CallToolResult => ({ content: [{ type: 'text', text: t }] });
const error = (t: string): CallToolResult => ({ ...text(t), isError: true });

/** Turns expected failures into messages the agent can act on. */
function guarded<A>(handler: (args: A) => Promise<CallToolResult>) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return await handler(args);
    } catch (e) {
      if (e instanceof CitationError || e instanceof SessionError) return error(e.message);
      throw e;
    }
  };
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

function checkWords(where: string, value: string, max: number) {
  const words = wordCount(value);
  if (words > max) throw new SessionError(`${where} has ${words} words; at most ${max}`);
}

export function createCodebroil(options: CodebroilOptions): Codebroil {
  const home = options.home ?? codebroilHome();
  const waitMs = options.waitMs ?? DEFAULT_WAIT_MS;
  const maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS;
  let current: { record: RunRecord; file: RecordFile } | undefined;
  let page: RunningPage | undefined;

  /** One record per run, saved after every event. */
  function newRecorder() {
    const createdAt = new Date().toISOString();
    const record: RunRecord = {
      schemaVersion: SCHEMA_VERSION,
      id: randomUUID(),
      status: 'in_progress',
      project: projectKey(options.root),
      ...gitSnapshot(options.root),
      createdAt,
      pid: process.pid,
      events: [],
    };
    const file = new RecordFile(home, record);
    current = { record, file };
    return (events: RecordEvent[]) => {
      record.events = events;
      const ended = events.findLast((e) => e.type === 'ended');
      if (ended?.type === 'ended') record.status = ended.reason;
      file.write(record);
    };
  }

  /** The code files of the current run, as they were when it started. */
  let files: { file: string; lines: number }[] = [];
  /** Files read for a run about to start, so starting reads them once. */
  let readFor: { paths: string; files: typeof files } | undefined;
  function filesOf(paths: string[]) {
    const key = paths.join('\n');
    if (readFor?.paths !== key) readFor = { paths: key, files: codeFiles(options.root, paths) };
    return readFor.files;
  }
  const withLines = (run: Run): Run => ({
    ...run,
    lines: filesOf(run.scope.paths).reduce((n, f) => n + f.lines, 0),
  });
  const rules = (run: Run) => {
    files = filesOf(run.scope.paths);
    readFor = undefined;
    return rulesFor(run, files);
  };

  /** About how long the first Question or Step takes, worked out once per run. */
  let wait: { id: string; since: string; expectMs: number } | undefined;
  function waiting(state: PageState): PageState['waiting'] {
    if (!current || !state.run || state.status !== 'active') return undefined;
    if (state.questions.length || state.steps.length) return undefined;
    if (wait?.id !== current.record.id) {
      const started = current.record.events.find((e) => e.type === 'started');
      const past = findRecords(home)
        .map((f) => f.record)
        .filter((r) => r.id !== current?.record.id);
      wait = {
        id: current.record.id,
        since: started?.at ?? new Date().toISOString(),
        expectMs: expectedWait(state.run, past),
      };
    }
    return { since: wait.since, expectMs: wait.expectMs };
  }

  const session = new Session(newRecorder, rules, {
    interviewMs: options.nextMs ?? 10 * 60_000,
    learnMs: options.nextMs ?? 30 * 60_000,
  });

  /** A run built on an earlier one: a quiz on the Steps learned, or Steps on what was missed. */
  async function follow(record: RunRecord, mode: Mode): Promise<Run> {
    const state = stateFromEvents(record.events);
    if (!state.run) throw new SessionError('That record is empty');
    if (state.run.mode === mode) {
      throw new SessionError(
        mode === 'learn' ? 'Learn follows an Interview' : 'An Interview follows Learn',
      );
    }
    const at = ({ file, highlight }: Excerpt) => ({ file, ...highlight });
    const basedOn: BasedOn[] =
      mode === 'interview'
        ? state.steps.map((s) => ({
            title: s.title,
            text: [s.explanation, ...(s.sections ?? []).map((x) => `${x.heading}: ${x.text}`)].join(
              '\n',
            ),
            ...at(s.excerpt),
          }))
        : missed(state).map((q) => ({
            title: q.topic,
            text: `${q.text} ${q.options[q.correct ?? 0]}`,
            ...at(q.excerpt),
          }));
    if (!basedOn.length) throw new SessionError('There is nothing to build on');
    const scope: Scope = await resolveScope(
      options.root,
      state.run.scope.paths.join(','),
      maxTokens,
    );
    return withLines({
      focus: state.run.focus ?? 'architecture',
      mode,
      audience: state.run.audience,
      count: mode === 'interview' ? state.run.count : basedOn.length,
      scope,
      from: { id: record.id, mode: state.run.mode, createdAt: record.createdAt },
      basedOn,
    });
  }

  async function ensurePage(): Promise<string> {
    if (page) return page.url;
    page = await startPageServer(
      createPageApp(
        {
          session,
          state: (): PageState => {
            const state = session.getState();
            const waits = waiting(state);
            return {
              ...hideAnswers(state),
              ...(current && { recordId: current.record.id }),
              ...(waits && { waiting: waits }),
            };
          },
          history: () => {
            markAbandoned(home);
            return listRecords(home);
          },
          record: (ref) => readRecord(home, ref),
          scopes: () => scopeOptions(options.root, maxTokens),
          async file(path, ref) {
            // Only what the run cites, or a past run of this Project: the page is no file browser.
            if (!citedFiles(ref).has(path)) return undefined;
            return readWhole(options.root, path).catch(() => undefined);
          },
          async start(choice: StartChoice) {
            // From the main screen, or from the result of the run before.
            if (session.getState().status === 'active') throw new SessionError('Already started');
            const { focus, mode, audience } = choice;
            const scope = await resolveScope(options.root, choice.scope, maxTokens);
            session.start(withLines({ focus, mode, audience, count: choice.count, scope }));
          },
          async next(mode: Mode) {
            if (!current || session.getState().next !== 'live') {
              throw new SessionError('Your agent is no longer waiting: copy the prompt instead');
            }
            session.start(await follow(current.record, mode));
          },
        },
        options.webDir,
      ),
    );
    await options.openBrowser(page.url);
    return page.url;
  }

  const excerptsOf = (x: { excerpt: Excerpt; more?: Excerpt[] }) => [x.excerpt, ...(x.more ?? [])];
  /** Files the current run cites, or with `ref` a past run of this same Project. */
  function citedFiles(ref?: string): Set<string> {
    let state = session.getState();
    if (ref) {
      const record = readRecord(home, ref);
      if (!record || record.project !== projectKey(options.root)) return new Set();
      state = stateFromEvents(record.events);
    }
    const { questions, steps } = state;
    return new Set([...questions, ...steps].flatMap(excerptsOf).map((e) => e.file));
  }

  /** The Kind an item gets in this Focus, or why it does not fit. */
  function kindFor(focus: Focus, where: string, kind: Kind | undefined): Kind {
    if (focus === 'syntax') {
      if (kind && kind !== 'detail') {
        throw new SessionError(`${where}: the user chose Syntax, so every one is kind detail`);
      }
      return 'detail';
    }
    if (kind !== 'overview' && kind !== 'file') {
      throw new SessionError(
        `${where}: the user chose Architecture, so give kind overview or file. Ask about what files are for and how they work together, not about single lines`,
      );
    }
    return kind;
  }

  /** Architecture starts with the whole. */
  function checkBreadth(run: Run, batch: { kind?: Kind; excerpt: Excerpt; more?: Excerpt[] }[]) {
    if (run.basedOn || run.focus !== 'architecture') return;
    const { questions, steps } = session.getState();
    const sent = run.mode === 'interview' ? questions : steps;
    if (!sent.length && files.length > 1 && batch[0]?.kind !== 'overview') {
      throw new SessionError('Start with the whole: the first one must be kind overview');
    }
  }

  async function citeAll(where: string, run: Run, citation: Citation, alsoSee: Citation[]) {
    const excerpt = await cite(where, run, citation);
    const more: Excerpt[] = [];
    // Files work together: Architecture may show a related file from outside the part beside it.
    const outside = run.focus === 'architecture';
    for (const c of alsoSee) more.push(await cite(where, run, c, outside));
    return { excerpt, ...(more.length && { more }) };
  }

  /** The page shows the whole file; the cited lines are what the user should look at. */
  async function cite(
    where: string,
    run: Run,
    citation: Citation,
    outside = false,
  ): Promise<Excerpt> {
    const { startLine, endLine } = citation;
    const lines = endLine - startLine + 1;
    const max = citedLinesMax(run.focus);
    if (lines > max) {
      throw new CitationError(
        `${where} cites ${lines} lines of ${citation.file}; at most ${max}: mark only the part that matters`,
      );
    }
    const excerpt = await readExcerpt(options.root, citation);
    if (!outside && !inScope(excerpt.file, run.scope.paths)) {
      throw new CitationError(
        `${where} cites ${excerpt.file}, outside the scope (${run.scope.label})${
          run.focus === 'architecture' ? ': only alsoSee may show a related file from outside' : ''
        }`,
      );
    }
    return excerpt;
  }

  /** What to do after a batch. */
  function afterBatch(what: string): string {
    const left = session.remaining();
    return left
      ? `Shown. ${left} more ${what} to send: keep going.`
      : 'All sent. Now call wait_for_user until it returns closed.';
  }

  const server = new McpServer(
    { name: 'codebroil', version: VERSION },
    { instructions: INSTRUCTIONS },
  );

  server.registerTool(
    'start_session',
    {
      description:
        'Open the CodeBroil page, where the user picks Architecture or Syntax, Interview (quiz) or Learn, the part of the code, the level and the count. Call it first, before reading any code; then call wait_for_user.',
      inputSchema: StartSessionInput.shape,
    },
    guarded(async ({ focus, mode, audience, scope, from }) => {
      if (from) {
        const found = findRecords(home).find((r) => r.record.id === from)?.record;
        if (!found) return error(`There is no record with id ${from}; start without from`);
        if (!mode) return error('Pass mode together with from');
        session.start(await follow(found, mode));
      } else {
        session.home({
          ...(focus && { focus }),
          ...(mode && { mode }),
          ...(audience && { audience }),
          ...(scope && { scope }),
        });
      }
      const url = await ensurePage();
      return text(`Page open at ${url}. Now call wait_for_user until it returns started.`);
    }),
  );

  server.registerTool(
    'add_questions',
    {
      description:
        'Interview: add 1-10 quiz questions. Give the correct option, three wrong ones and a hint; the server shuffles them and grades the answers. Call it until all are sent.',
      inputSchema: AddQuestionsInput.shape,
    },
    guarded(async ({ questions }) => {
      const run = session.accept('interview', questions.length);
      const known = new Set(session.getState().questions.map((q) => q.text.toLowerCase()));
      const out: QuizQuestion[] = [];
      for (const [i, q] of questions.entries()) {
        const where = `Question ${i + 1} of this batch`;
        if (known.has(q.question.toLowerCase())) return error(`${where} was already asked`);
        known.add(q.question.toLowerCase());
        const options = [q.correct, ...q.wrong];
        if (new Set(options.map((o) => o.toLowerCase())).size < 4) {
          return error(`${where}: the four options must differ`);
        }
        checkWords(`${where}: the question`, q.question, LIMITS.question);
        for (const o of options) checkWords(`${where}: option "${o}"`, o, LIMITS.option);
        checkWords(`${where}: the explanation`, q.explanation, LIMITS.quizExplanation);
        checkWords(`${where}: the hint`, q.hint, LIMITS.hint);
        if (q.hint.toLowerCase().includes(q.correct.toLowerCase())) {
          return error(`${where}: the hint gives the answer away. Point to where to look instead`);
        }
        const longestWrong = Math.max(...q.wrong.map((o) => o.length));
        if (q.correct.length > longestWrong * 1.3 + 5) {
          return error(
            `${where}: the correct option is clearly the longest, which gives it away. Make the options equally long`,
          );
        }
        const shuffled = shuffle(options);
        out.push({
          id: randomUUID(),
          topic: q.topic,
          text: q.question,
          kind: kindFor(run.focus ?? 'architecture', where, q.kind),
          ...(await citeAll(where, run, q.citation, q.alsoSee)),
          options: shuffled,
          correct: shuffled.indexOf(q.correct),
          explanation: q.explanation,
          hint: q.hint,
        });
      }
      checkBreadth(run, out);
      session.addQuestions(out);
      return text(afterBatch('questions'));
    }),
  );

  server.registerTool(
    'add_steps',
    {
      description: 'Learn: add 1-10 explanations. Call it until all are sent.',
      inputSchema: AddStepsInput.shape,
    },
    guarded(async ({ steps }) => {
      const run = session.accept('learn', steps.length);
      const out: Step[] = [];
      for (const [i, s] of steps.entries()) {
        const where = `Step ${i + 1} of this batch`;
        checkWords(`${where}: the explanation`, s.explanation, LIMITS.stepExplanation);
        for (const x of s.sections) {
          checkWords(`${where}: section "${x.heading}"`, x.text, LIMITS.stepSection);
        }
        for (const k of s.keyTerms) {
          checkWords(`${where}: key term "${k.term}"`, k.meaning, LIMITS.keyTermMeaning);
        }
        out.push({
          id: randomUUID(),
          title: s.title,
          explanation: s.explanation,
          ...(s.sections.length && { sections: s.sections }),
          kind: kindFor(run.focus ?? 'architecture', where, s.kind),
          ...(await citeAll(where, run, s.citation, s.alsoSee)),
          keyTerms: s.keyTerms,
        });
      }
      checkBreadth(run, out);
      session.addSteps(out);
      return text(afterBatch('steps'));
    }),
  );

  server.registerTool(
    'wait_for_user',
    {
      description: `Wait up to ${Math.round(waitMs / 1000)}s for the user and return exactly one event as JSON. On "still_waiting", call it again.`,
      inputSchema: {},
    },
    async () => {
      // Never sit idle while the user is short of questions.
      const event = await session.waitForEvent(session.remaining() ? 0 : waitMs);
      const left = session.remaining();
      const tool = session.getState().run?.mode === 'learn' ? 'add_steps' : 'add_questions';
      const nextStep = {
        started: `Read the code in scope (${event.type === 'started' ? event.scope.label : ''}), follow the rules, and send the first batch with ${tool}.${
          event.type === 'started' && event.basedOn
            ? event.mode === 'interview'
              ? ' Quiz the user on exactly what basedOn explains: that is what they just learned.'
              : ' Write one step per item of basedOn: the user got these wrong.'
            : ''
        }`,
        completed:
          'The result is on the page. Keep calling wait_for_user: the user may start another run.',
        ended_early:
          'The user stopped this run: send nothing more for it. Keep calling wait_for_user: the user may start another run.',
        still_waiting: left
          ? `${left} more to send: call ${tool}.`
          : 'The user is busy. Call wait_for_user again.',
        closed: 'Done. Stop calling wait_for_user.',
      }[event.type];
      return text(`${JSON.stringify(event)}\n${nextStep}`);
    },
  );

  server.registerTool(
    'open_page',
    {
      description: 'Open the CodeBroil page again, e.g. when the user closed the tab.',
      inputSchema: {},
    },
    async () => {
      if (!page) return error('There is no page yet: call start_session first');
      await options.openBrowser(page.url);
      return text(`Page open at ${page.url}. Continue where you were.`);
    },
  );

  return {
    server,
    pageUrl: () => page?.url,
    recordPath: () => current?.file.path,
    async close() {
      await server.close();
      await page?.close();
    },
  };
}
