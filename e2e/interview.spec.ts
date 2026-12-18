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
  'src/report.ts': 'export const report = (grades: string[]) => grades.join(", ")\n',
  'src/store.ts': 'export const store = new Map<string, number>()\n',
  'src/login.ts': 'export const login = (user: string) => user.length > 0\n',
}
const TOPICS = [
  { name: 'Grading', files: ['src/grade.ts'] },
  { name: 'Reports', files: ['src/report.ts'] },
  { name: 'Storage', files: ['src/store.ts'] },
  { name: 'Login', files: ['src/login.ts'] },
]
const cite = (file: string) => [{ file, startLine: 1, endLine: 1 }]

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
  /** wait_for_answer until something other than still_waiting arrives. */
  async function waitFor(type: string) {
    for (;;) {
      const event = JSON.parse((await call('wait_for_answer')).split('\n')[0] ?? '')
      if (event.type === 'still_waiting') continue
      expect(event.type).toBe(type)
      return event
    }
  }
  return { call, waitFor, close: () => client.close() }
}

test('a whole Interview, then "Study this Topic", with the real server, page and a scripted agent', async ({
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
    // Start screen: the Audience named in chat is preselected; Topics arrive while it is open
    const opened = await agent.call('start_interview', { audience: 'senior_dev' })
    const url = /http:\/\/\S+\//.exec(opened)?.[0] ?? ''
    await page.goto(url)
    await expect(page.getByRole('heading', { name: 'Interview' })).toBeVisible()
    await expect(page.getByText('Preparing Topics…')).toBeVisible()
    await agent.call('start_interview', { topics: TOPICS })
    await expect(page.getByText('src/grade.ts')).toBeVisible()
    await expect(page.getByRole('radio', { name: /Senior dev/ })).toBeChecked()
    await page.getByText('3', { exact: true }).click()
    await page.getByRole('button', { name: 'Start' }).click()
    const started = await agent.waitFor('started')
    expect(started).toMatchObject({ audience: 'senior_dev', count: 3 })

    // 1: answered, graded good, Strong answer revealed on request
    await agent.call('ask_question', {
      topic: 'Grading',
      question: 'What happens at exactly 50?',
      citations: [{ file: 'src/grade.ts', startLine: 2, endLine: 2 }],
    })
    await expect(page.getByText('What happens at exactly 50?')).toBeVisible()
    await expect(page.locator('.code')).toContainText('score > 50')
    await page.getByLabel('Your Answer').fill('It fails: 50 is not greater than 50.')
    await page.getByRole('button', { name: 'Submit' }).click()
    expect(await agent.waitFor('answered')).toMatchObject({
      answer: 'It fails: 50 is not greater than 50.',
    })
    await agent.call('show_feedback', {
      verdict: 'good',
      good: ['Spots the strict comparison'],
      strongAnswer: 'A score of 50 fails because the check is strictly greater than.',
    })
    await expect(page.getByText('Verdict: Good')).toBeVisible()
    await expect(page.getByText('strictly greater than')).toHaveCount(0)
    await page.getByRole('button', { name: 'Show strong answer' }).click()
    await expect(page.getByText('strictly greater than')).toBeVisible()

    // 2: one Hint, then a Skip
    await agent.call('ask_question', {
      topic: 'Reports',
      question: 'What does report return for no grades?',
      citations: cite('src/report.ts'),
    })
    await expect(page.getByText('What does report return for no grades?')).toBeVisible()
    await page.getByRole('button', { name: 'Hint' }).click()
    await agent.waitFor('hint_requested')
    await agent.call('show_hint', { text: 'What does join do on an empty array?' })
    await expect(page.getByText('What does join do on an empty array?')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Hint' })).toBeDisabled()
    await page.getByRole('button', { name: 'Skip' }).click()
    await agent.waitFor('skipped')
    await agent.call('show_feedback', { strongAnswer: 'An empty string.' })

    // 3: a weak Answer, the last one
    await agent.call('ask_question', {
      topic: 'Storage',
      question: 'Is store shared between requests?',
      citations: cite('src/store.ts'),
    })
    await page.getByLabel('Your Answer').fill('No.')
    await page.getByRole('button', { name: 'Submit' }).click()
    await agent.waitFor('answered')
    const last = await agent.call('show_feedback', {
      verdict: 'weak',
      missing: ['A module-level Map lives as long as the process'],
      strongAnswer: 'Yes: it is created once per process and shared.',
    })
    expect(last).toContain('That was the last Question')

    // Report, with Study next advice
    await agent.call('finish_interview', {
      advice: [
        { topic: 'Storage', text: 'Read about module scope.', files: ['src/store.ts'] },
        { topic: 'Reports', text: 'Try report([]).' },
      ],
    })
    await page.getByRole('button', { name: 'See your Report' }).click()
    await expect(page.getByRole('heading', { name: 'Report', exact: true })).toBeVisible()
    await expect(page.getByText('Completed · 3 / 3 Questions')).toBeVisible()
    await expect(page.locator('.map [data-color="green"]')).toContainText('Grading')
    await expect(page.locator('.map [data-color="red"]')).toContainText('Storage')
    await expect(page.locator('.study li').first()).toContainText('Read about module scope.')

    // "Study this Topic" while the agent waits: a one-Topic Recap starts
    const studied = agent.waitFor('study_requested')
    await page.getByRole('button', { name: 'Study this Topic' }).first().click()
    expect(await studied).toMatchObject({ topic: 'Storage', topicsCopied: true })
    await expect(page.getByRole('heading', { name: 'Recap' })).toBeVisible()
    await expect(page.getByRole('radio', { name: /Senior dev/ })).toBeChecked()
    await page.getByRole('button', { name: 'Start' }).click()
    await agent.waitFor('started')
    await agent.call('show_recap', {
      parts: [
        {
          topic: 'Storage',
          explanation: 'store is created once, when the module loads, and every caller shares it.',
          citations: cite('src/store.ts'),
          keyTerms: [
            { term: 'module scope', meaning: 'Values that live as long as the program runs.' },
          ],
        },
      ],
    })
    await expect(page.locator('.recap-part')).toContainText('every caller shares it')
    await expect(page.locator('.key-terms dt')).toHaveText('module scope')
    await expect(page.getByText(/after the Interview on/)).toBeVisible()
  } finally {
    await agent.close()
    rmSync(root, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
})
