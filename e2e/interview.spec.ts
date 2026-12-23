import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { expect, test } from '@playwright/test';

const BIN = join(import.meta.dirname, '../packages/cli/dist/main.js');

const FILES: Record<string, string> = {
  'src/grade.ts': `export function grade(score: number) {\n  return score > 50 ? "pass" : "fail"\n}\n${'// more\n'.repeat(200)}`,
  'src/Page.vue':
    '<script setup lang="ts">\n\n\n\n\nconst total = 1\n</script>\n\n<template>\n  <p>{{ total }}</p>\n</template>\n',
  'src/store.ts': 'export const store = new Map<string, number>()\n',
};
const citation = { file: 'src/grade.ts', startLine: 2, endLine: 2 };
const question = (n: number) => ({
  kind: 'overview',
  topic: 'Grading',
  question: `What does grade return, case ${n}?`,
  correct: `correct ${n}`,
  wrong: [`trap a${n}`, `trap b${n}`, `trap c${n}`],
  explanation: '50 is not greater than 50.',
  hint: `Compare with 50, case ${n}.`,
  citation,
});

/** The real server over stdio, driven by a scripted agent: an MCP client calling its tools. */
async function startAgent(root: string, home: string) {
  const client = new Client({ name: 'scripted-agent', version: '0' });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [BIN],
      env: {
        ...(process.env as Record<string, string>),
        CODEBROIL_ROOT: root,
        CODEBROIL_HOME: home,
        CODEBROIL_NO_BROWSER: '1',
      },
      stderr: 'ignore',
    }),
  );
  async function call(name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args });
    const first = (result.content as { type: string; text?: string }[])[0];
    const text = first?.text ?? '';
    if (result.isError) throw new Error(`${name}: ${text}`);
    return text;
  }
  /** wait_for_user until something other than still_waiting arrives. */
  async function waitFor(type: string) {
    for (;;) {
      const event = JSON.parse((await call('wait_for_user')).split('\n')[0] ?? '');
      if (event.type === 'still_waiting') continue;
      expect(event.type).toBe(type);
      return event;
    }
  }
  return { call, waitFor, close: () => client.close() };
}

test('Learn, then a quiz on it, with the real server, page and a scripted agent', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const root = mkdtempSync(join(tmpdir(), 'codebroil-e2e-project-'));
  const home = mkdtempSync(join(tmpdir(), 'codebroil-e2e-home-'));
  for (const [file, content] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  }
  execFileSync('git', ['init', '-q'], { cwd: root });
  const agent = await startAgent(root, home);
  try {
    // Main screen: what, which part, level, how many
    const opened = await agent.call('start_session');
    await page.goto(/http:\/\/\S+\//.exec(opened)?.[0] ?? '');
    await expect(page.getByText('Which part?')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Learn/ })).toHaveCount(0);
    // History, from the main screen, and back
    await page.getByRole('button', { name: 'History' }).click();
    await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
    await page.getByRole('button', { name: '← Back' }).click();
    await page.getByRole('button', { name: /^Architecture/ }).click();
    await page.getByRole('button', { name: /^Learn/ }).click();
    // The part: a tree that opens and closes folders, and picks with checkboxes
    const tree = page.getByRole('list', { name: 'Folders and files' });
    await tree.getByRole('button', { name: 'src/' }).click();
    await expect(tree.getByRole('button', { name: 'grade.ts' })).toBeVisible();
    await tree.getByRole('button', { name: 'src/' }).click();
    await expect(tree.getByRole('button', { name: 'grade.ts' })).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Level' })).toHaveCount(0);
    await tree.getByRole('button', { name: 'src/' }).click();
    await tree.getByRole('checkbox', { name: 'Pick src/store.ts' }).check();
    await tree.getByRole('checkbox', { name: 'Pick src', exact: true }).check();
    await expect(tree.getByRole('checkbox', { name: 'Pick src/store.ts' })).toBeDisabled();
    await page.getByRole('button', { name: 'OK' }).click();
    await expect(page.locator('.picked')).toContainText('src');
    await page.getByText('Mid-level dev', { exact: true }).click();
    await page.getByText('5', { exact: true }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    expect(await agent.waitFor('started')).toMatchObject({
      mode: 'learn',
      scope: { label: 'src' },
    });
    // While the agent reads: about how long, and the name at the top
    await expect(page.getByText(/About \d+ s left/)).toBeVisible();
    await expect(page.getByRole('img', { name: 'CodeBroil' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'History' })).toHaveCount(0);

    // Learn, with the steps arriving in two batches
    const step = (n: number) => ({
      kind: 'overview',
      title: `Title ${n}`,
      explanation: `Explains ${n}.`,
      citation,
    });
    await agent.call('add_steps', { steps: [1, 2].map(step) });
    await expect(page.getByText('Explains 2.')).toBeVisible();
    await expect(page.getByText('Writing more…')).toBeVisible();

    // The window holds the whole file, and polling leaves the user's scrolling alone
    const code = page.getByRole('region', { name: 'Code of src/grade.ts' }).first();
    await expect(code.locator('.line')).toHaveCount(203);
    await code.evaluate((el) => {
      el.scrollTop = 900;
    });
    await page.waitForTimeout(2500);
    expect(await code.evaluate((el) => el.scrollTop)).toBe(900);
    await agent.call('add_steps', { steps: [3, 4, 5].map(step) });
    const quiz = agent.waitFor('started');
    await page.getByRole('button', { name: 'Yes, quiz me' }).click();
    expect((await quiz).basedOn).toHaveLength(5);

    // The quiz: right, wrong, then skips
    await agent.call('add_questions', { questions: [1, 2, 3, 4, 5].map(question) });
    await page.getByRole('radio', { name: 'correct 1' }).click();
    await page.getByRole('button', { name: 'Answer' }).click();
    await expect(page.getByRole('meter')).toContainText('1 / 5 pts');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('radio', { name: 'trap a2' }).click();
    await page.getByRole('button', { name: 'Answer' }).click();
    await expect(page.getByText('50 is not greater than 50.')).toBeVisible();
    await expect(page.getByRole('meter')).toContainText('0.5 / 5 pts');
    // A hint costs 0.25, whatever the answer
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Hint −0.25' }).click();
    await expect(page.getByRole('note')).toContainText('Compare with 50, case 3.');
    await expect(page.getByRole('button', { name: 'Hint −0.25' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page.getByRole('meter')).toContainText('0.25 / 5 pts');
    for (let i = 0; i < 2; i++) {
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('button', { name: 'Skip' }).click();
    }
    await page.getByRole('button', { name: 'See result' }).click();
    await expect(page.getByText('✕ 1 wrong (−0.5)')).toBeVisible();
    await expect(page.getByText('1 hint (−0.25)')).toBeVisible();
    expect(await agent.waitFor('completed')).toMatchObject({ points: 0.25, outOf: 5 });

    // The result is also where the next run starts, with the last choices already picked
    await expect(page.getByRole('heading', { name: 'Go again' })).toBeVisible();
    // As on the main screen: the focus first, then the mode; the part and level are kept
    await expect(page.getByRole('button', { name: /^Interview/ })).toHaveCount(0);
    await page.getByRole('button', { name: /^Syntax/ }).click();
    await page.getByRole('button', { name: /^Interview/ }).click();
    await expect(page.locator('.picked')).toContainText('src');
    // Change opens the tree, and the page's polling leaves it open
    await page.getByRole('button', { name: 'Change' }).click();
    await page.waitForTimeout(2500);
    await expect(page.getByRole('list', { name: 'Folders and files' })).toBeVisible();
    await page.getByRole('button', { name: 'OK' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    expect(await agent.waitFor('started')).toMatchObject({ focus: 'syntax', mode: 'interview' });

    // Leaving half-way: asks once when answers were given
    const vue = { file: 'src/Page.vue', startLine: 6, endLine: 6 };
    await agent.call('add_questions', {
      questions: [1, 2].map((n) => ({ ...question(n), kind: 'detail', citation: vue })),
    });
    // A slice from the middle of a .vue file is coloured as TypeScript
    const colour = (text: string) =>
      page
        .locator('.tok', { hasText: text })
        .first()
        .evaluate((el) => getComputedStyle(el).color);
    await expect.poll(() => colour('const')).not.toBe(await colour('total'));
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('button', { name: 'Exit' }).click();
    await page.getByRole('button', { name: 'Stay' }).click();
    // The name at the top leads home too, asking the same question first
    await page.getByRole('link', { name: 'CodeBroil' }).click();
    await page.getByRole('button', { name: 'Leave' }).click();
    await expect(page.getByRole('heading', { name: 'Know your own code.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Website' })).toBeVisible();
    await agent.waitFor('ended_early');
  } finally {
    await agent.close();
    rmSync(root, { recursive: true, force: true });
    rmSync(home, { recursive: true, force: true });
  }
});
