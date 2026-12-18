import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { AgentEvent, PageState, StartChoice, Topic } from '@codebroil/shared'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { createCodebroil } from '../src/codebroil.js'

/** A throwaway git repo standing in for the user's Project. */
export function fixtureProject(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'codebroil-project-'))
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), content)
  }
  execFileSync('git', ['init', '-q'], { cwd: root })
  return { root, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

/**
 * Starts CodeBroil with a scripted agent (an MCP client calling its tools)
 * and a fake page (plain HTTP calls to the page API).
 */
export async function startHarness(
  root: string,
  waitMs = 300,
  maxTokens?: number,
  followUpMs?: number,
) {
  const opened: string[] = []
  const home = mkdtempSync(join(tmpdir(), 'codebroil-home-'))
  const codebroil = createCodebroil({
    root,
    home,
    openBrowser: (url) => {
      opened.push(url)
    },
    waitMs,
    ...(maxTokens !== undefined && { maxTokens }),
    ...(followUpMs !== undefined && { followUpMs }),
  })
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  await codebroil.server.connect(serverSide)
  const client = new Client({ name: 'scripted-agent', version: '0' })
  await client.connect(clientSide)

  const pageUrl = () => {
    const url = codebroil.pageUrl()
    if (!url) throw new Error('The page has not been started')
    return url
  }

  const agent = {
    async call(name: string, args: Record<string, unknown> = {}) {
      const result = (await client.callTool({ name, arguments: args })) as CallToolResult
      const first = result.content[0]
      return { isError: result.isError === true, text: first?.type === 'text' ? first.text : '' }
    },
    async waitForAnswer(): Promise<AgentEvent> {
      const { text } = await agent.call('wait_for_answer')
      return JSON.parse(text.split('\n')[0] ?? '')
    },
  }

  const page = {
    async state(): Promise<PageState> {
      return (await fetch(new URL('api/state', pageUrl()))).json()
    },
    async next(request: unknown) {
      const res = await fetch(new URL('api/next', pageUrl()), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
      })
      return { status: res.status, body: await res.json() }
    },
    async start(choice: unknown) {
      const res = await fetch(new URL('api/start', pageUrl()), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(choice),
      })
      return { status: res.status, body: await res.json() }
    },
    async end() {
      const res = await fetch(new URL('api/end', pageUrl()), { method: 'POST' })
      return { status: res.status, body: await res.json() }
    },
    async skip(questionId: string) {
      const res = await fetch(new URL('api/skip', pageUrl()), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ questionId }),
      })
      return { status: res.status, body: await res.json() }
    },
    async hint(questionId: string) {
      const res = await fetch(new URL('api/hint', pageUrl()), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ questionId }),
      })
      return { status: res.status, body: await res.json() }
    },
    async answer(questionId: string, answer: string) {
      const res = await fetch(new URL('api/answer', pageUrl()), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ questionId, answer }),
      })
      return { status: res.status, body: await res.json() }
    },
  }

  /** Takes the Interview to its first Question: Topics declared, Start pressed, started received. */
  async function begin(
    topics: Topic[],
    choice: StartChoice = { audience: 'junior_dev', count: 5 },
  ) {
    const started = await agent.call('start_interview', { topics })
    if (started.isError) throw new Error(started.text)
    await page.start(choice)
    const event = await agent.waitForAnswer()
    if (event.type !== 'started') throw new Error(`expected started, got ${event.type}`)
    return event
  }

  return {
    home,
    recordPath: () => codebroil.recordPath(),
    begin,
    agent,
    page,
    opened,
    close: async () => {
      await client.close()
      await codebroil.close()
      rmSync(home, { recursive: true, force: true })
    },
  }
}
