import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { AgentEvent, PageState, RunRecord } from '@codebroil/shared';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { type CodebroilOptions, createCodebroil } from '../src/codebroil.js';

/** A throwaway git repo standing in for the user's Project. */
export function fixtureProject(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'codebroil-project-'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
  }
  execFileSync('git', ['init', '-q'], { cwd: root });
  return { root, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

export const FILES = {
  '.gitignore': 'ignored.ts\n',
  '.env': 'KEY=1\n',
  'ignored.ts': 'x\n',
  'src/a.ts': Array.from({ length: 40 }, (_, i) => `const a${i + 1} = ${i + 1}`).join('\n'),
  'src/b.ts': 'export const b = 1\n',
  'packages/api/package.json': '{ "name": "@demo/api" }',
  'packages/api/index.ts': 'export const api = 1\n',
};

/** A valid quiz question; `n` keeps questions distinct. */
export const question = (n: number | string, extra: Record<string, unknown> = {}) => ({
  topic: 'Values',
  question: `What is value ${n}?`,
  correct: `right ${n}`,
  wrong: [`wrong x${n}`, `wrong y${n}`, `wrong z${n}`],
  kind: 'overview',
  explanation: 'Because line 1 says so.',
  hint: 'Look at line 1.',
  citation: { file: 'src/a.ts', startLine: 1, endLine: 2 },
  ...extra,
});
export const step = (n: number | string, extra: Record<string, unknown> = {}) => ({
  title: `Step ${n}`,
  kind: 'overview',
  explanation: `Explains ${n}.`,
  citation: { file: 'src/a.ts', startLine: 1, endLine: 2 },
  keyTerms: [{ term: 'const', meaning: 'a name that keeps its value' }],
  ...extra,
});
export const times = <T>(n: number, make: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => make(i + 1));

/**
 * Starts CodeBroil with a scripted agent (an MCP client calling its tools)
 * and a fake page (plain HTTP calls to the page API).
 */
export async function startHarness(root: string, options: Partial<CodebroilOptions> = {}) {
  const opened: string[] = [];
  const home = mkdtempSync(join(tmpdir(), 'codebroil-home-'));
  const codebroil = createCodebroil({
    root,
    home,
    openBrowser: (url) => {
      opened.push(url);
    },
    waitMs: 200,
    ...options,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await codebroil.server.connect(serverSide);
  const client = new Client({ name: 'scripted-agent', version: '0' });
  await client.connect(clientSide);

  const agent = {
    async call(name: string, args: Record<string, unknown> = {}) {
      const result = (await client.callTool({ name, arguments: args })) as CallToolResult;
      const first = result.content[0];
      return { isError: result.isError === true, text: first?.type === 'text' ? first.text : '' };
    },
    async wait(): Promise<AgentEvent> {
      const { text } = await agent.call('wait_for_user');
      return JSON.parse(text.split('\n')[0] ?? '');
    },
  };

  const url = (path: string) => new URL(path, codebroil.pageUrl() ?? 'http://page-not-started/');
  async function post(path: string, body: unknown = {}) {
    const res = await fetch(url(path), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as PageState & { error?: string };
    return { status: res.status, body: data };
  }
  const page = {
    get: async (path: string) => (await fetch(url(path))).json(),
    state: async (): Promise<PageState> => (await fetch(url('api/state'))).json(),
    post,
    /** Answer the open Question: right, wrong, or skip. */
    async answer(how: 'right' | 'wrong' | 'skip') {
      const open = (await page.state()).questions.find((q) => !q.answer);
      if (!open) throw new Error('no open question');
      const right = open.options.findIndex((o) => o.startsWith('right'));
      const choice = how === 'skip' ? undefined : how === 'right' ? right : (right + 1) % 4;
      return post('api/answer', { questionId: open.id, choice });
    },
  };

  /** Open the page and press Start; returns the started event. */
  async function begin(choice: Record<string, unknown> = {}) {
    await agent.call('start_session');
    const res = await page.post('api/start', {
      focus: 'architecture',
      mode: 'interview',
      audience: 'junior_dev',
      count: 5,
      scope: '',
      ...choice,
    });
    if (res.status !== 200) throw new Error(res.body.error);
    const event = await agent.wait();
    if (event.type !== 'started') throw new Error(`expected started, got ${event.type}`);
    return event;
  }

  return {
    home,
    opened,
    agent,
    page,
    begin,
    /** Any saved record by id, e.g. of a run the user has left. */
    saved: (id: string) => {
      const file = readdirSync(home, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.json'))
        .map((f) => JSON.parse(readFileSync(join(home, f), 'utf8')) as RunRecord)
        .find((r) => r.id === id);
      if (!file) throw new Error(`no record ${id}`);
      return file;
    },
    record: () => JSON.parse(readFileSync(codebroil.recordPath() ?? '', 'utf8')) as RunRecord,
    close: async () => {
      await client.close();
      await codebroil.close();
      rmSync(home, { recursive: true, force: true });
    },
  };
}
