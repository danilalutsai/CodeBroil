import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { expect, test } from '@playwright/test'

const BIN = join(import.meta.dirname, '../packages/cli/dist/main.js')

const FILES: Record<string, string> = {
  'src/grade.ts':
    'export function grade(score: number) {\n  return score > 50 ? "pass" : "fail"\n}\n',
  'src/Page.vue':
    '<script setup lang="ts">\n\n\n\n\nconst total = 1\n</script>\n\n<template>\n  <p>{{ total }}</p>\n</template>\n',
  'src/store.ts': 'export const store = new Map<string, number>()\n',
}
const citation = { file: 'src/grade.ts', startLine: 2, endLine: 2 }
const question = (n: number) => ({
  topic: 'Grading',
  question: `What does grade return, case ${n}?`,
  correct: `correct ${n}`,
  wrong: [`trap a${n}`, `trap b${n}`, `trap c${n}`],
  explanation: '50 is not greater than 50.',
  citation,
})

/** The real server over stdio, driven by a scripted agent: an MCP client calling its tools. */
async function startAgent(root: string, home: string) {
  const client = new Client({ name: 'scripted-agent', version: '0' })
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
  )
  async function call(name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args })
    const first = (result.content as { type: string; text?: string }[])[0]
    const text = first?.text ?? ''
    if (result.isError) throw new Error(`${name}: ${text}`)
    return text
  }
  /** wait_for_user until something other than still_waiting arrives. */
  async function waitFor(type: string) {
    for (;;) {
      const event = JSON.parse((await call('wait_for_user')).split('\n')[0] ?? '')
      if (event.type === 'still_waiting') continue
      expect(event.type).toBe(type)
      return event
    }
  }
  return { call, waitFor, close: () => client.close() }
}

test('Learn, then a quiz on it, with the real server, page and a scripted agent', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const root = mkdtempSync(join(tmpdir(), 'codebroil-e2e-project-'))
  const home = mkdtempSync(join(tmpdir(), 'codebroil-e2e-home-'))
  for (const [file, content] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), content)
  }
  execFileSync('git', ['init', '-q'], { cwd: root })
  const agent = await startAgent(root, home)
  try {
    // Main screen: what, which part, level, how many
    const opened = await agent.call('start_session')
    await page.goto(/http:\/\/\S+\//.exec(opened)?.[0] ?? '')
    await expect(page.getByLabel('Which part?')).toHaveCount(0)
    await page.getByRole('button', { name: /^Learn/ }).click()
    await page.getByLabel('Which part?').fill('nope')
    await page.getByText('Mid-level dev', { exact: true }).click()
    await page.getByText('5', { exact: true }).click()
    await page.getByRole('button', { name: 'Start' }).click()
    await expect(page.getByRole('alert')).toContainText('"nope"')
    await page.getByRole('button', { name: 'src', exact: true }).click()
    await page.getByRole('button', { name: 'Start' }).click()
    expect(await agent.waitFor('started')).toMatchObject({ mode: 'learn', scope: { label: 'src' } })

    // Learn, with the steps arriving in two batches
    const step = (n: number) => ({ title: `Title ${n}`, explanation: `Explains ${n}.`, citation })
    await agent.call('add_steps', { steps: [1, 2].map(step) })
    await expect(page.getByText('Explains 2.')).toBeVisible()
    await expect(page.getByText('Writing more…')).toBeVisible()
    await agent.call('add_steps', { steps: [3, 4, 5].map(step) })
    const quiz = agent.waitFor('started')
    await page.getByRole('button', { name: 'Yes, quiz me' }).click()
    expect((await quiz).basedOn).toHaveLength(5)

    // The quiz: right with a Note, wrong, then skips
    await agent.call('add_questions', { questions: [1, 2, 3, 4, 5].map(question) })
    const noted = agent.waitFor('note_added')
    await page.getByRole('radio', { name: 'correct 1' }).click()
    await page.getByRole('button', { name: '+ Note (+0.25)' }).click()
    await page.getByLabel('Add what your answer leaves out').fill('The check is strict')
    await page.getByRole('button', { name: 'Answer' }).click()
    await expect(page.getByText('Your agent is checking it…')).toBeVisible()
    const { questionId } = await noted
    await agent.call('grade_note', { questionId, accepted: true, comment: 'True and new.' })
    await expect(page.getByText('True and new.')).toBeVisible()
    await expect(page.getByRole('meter')).toContainText('1.25 / 5 pts')
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('radio', { name: 'trap a2' }).click()
    await page.getByRole('button', { name: 'Answer' }).click()
    await expect(page.getByText('50 is not greater than 50.')).toBeVisible()
    await expect(page.getByRole('meter')).toContainText('0.75 / 5 pts')
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: 'Next' }).click()
      await page.getByRole('button', { name: 'Skip' }).click()
    }
    await page.getByRole('button', { name: 'See result' }).click()
    await expect(page.getByText('✕ 1 wrong (−0.5)')).toBeVisible()
    expect(await agent.waitFor('completed')).toMatchObject({ points: 0.75, outOf: 5 })
    await page.getByRole('button', { name: 'Back to main page' }).click()
    await expect(page.getByRole('heading', { name: 'Know your code.' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Website' })).toBeVisible()

    // Leaving half-way: asks once when answers were given
    await page.getByRole('button', { name: /^Interview/ }).click()
    await page.getByText('Mid-level dev', { exact: true }).click()
    await page.getByText('5', { exact: true }).click()
    await page.getByRole('button', { name: 'Start' }).click()
    await agent.waitFor('started')
    const vue = { file: 'src/Page.vue', startLine: 6, endLine: 6 }
    await agent.call('add_questions', {
      questions: [1, 2].map((n) => ({ ...question(n), citation: vue })),
    })
    // A slice from the middle of a .vue file is coloured as TypeScript
    const colour = (text: string) =>
      page
        .locator('.tok', { hasText: text })
        .first()
        .evaluate((el) => getComputedStyle(el).color)
    await expect.poll(() => colour('const')).not.toBe(await colour('total'))
    await page.getByRole('button', { name: 'Skip' }).click()
    await page.getByRole('button', { name: 'Exit' }).click()
    await page.getByRole('button', { name: 'Stay' }).click()
    await page.getByRole('button', { name: 'Exit' }).click()
    await page.getByRole('button', { name: 'Leave' }).click()
    await expect(page.getByRole('heading', { name: 'Know your code.' })).toBeVisible()
    await agent.waitFor('ended_early')
  } finally {
    await agent.close()
    rmSync(root, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
})
