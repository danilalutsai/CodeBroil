import { AskQuestionInput, FeedbackInput } from '@codebroil/shared'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { CitationError, readExcerpt } from './excerpt.js'
import { createPageApp, type RunningPage, startPageServer } from './page-server.js'
import { Session, SessionError } from './session.js'

/** How long one wait_for_answer call waits: under the ~60s tool timeout of Codex and Cursor CLI (ADR 0001). */
export const DEFAULT_WAIT_MS = 45_000

export interface CodebroilOptions {
  /** The Project root; citations are relative to it. */
  root: string
  /** The built page, or undefined when only the API is needed (tests). */
  webDir?: string
  /** Opens the page for the user. Tests pass a no-op. */
  openBrowser: (url: string) => unknown
  waitMs?: number
}

export interface Codebroil {
  server: McpServer
  /** URL of the page, once the first Question has started it. */
  pageUrl(): string | undefined
  close(): Promise<void>
}

const INSTRUCTIONS = `CodeBroil interviews the user about their own code. Use it when the user asks to be interviewed on, or quizzed about, their code.
Flow: call ask_question with a Question and the lines it is about. Then call wait_for_answer repeatedly until it returns an answered event; "still_waiting" means the user is still typing, so call it again. There is no time limit. Grade the Answer on whether it is correct and on point, never on its length, then call show_feedback.`

const text = (t: string): CallToolResult => ({ content: [{ type: 'text', text: t }] })
const error = (t: string): CallToolResult => ({ ...text(t), isError: true })

export function createCodebroil(options: CodebroilOptions): Codebroil {
  const session = new Session()
  const waitMs = options.waitMs ?? DEFAULT_WAIT_MS
  let page: RunningPage | undefined

  const server = new McpServer(
    { name: 'codebroil', version: '0.0.0' },
    { instructions: INSTRUCTIONS },
  )

  async function ensurePage(): Promise<string> {
    if (page) return page.url
    page = await startPageServer(createPageApp(session, options.webDir))
    await options.openBrowser(page.url)
    return page.url
  }

  server.registerTool(
    'ask_question',
    {
      description:
        'Show one Question to the user in the browser, beside the cited code. Returns at once; then call wait_for_answer.',
      inputSchema: AskQuestionInput.shape,
    },
    async ({ question, citations }) => {
      try {
        const excerpts = await Promise.all(citations.map((c) => readExcerpt(options.root, c)))
        const url = await ensurePage()
        const questionId = session.askQuestion(question, excerpts)
        return text(
          `Question shown to the user at ${url} (questionId ${questionId}). Now call wait_for_answer.`,
        )
      } catch (e) {
        if (e instanceof CitationError || e instanceof SessionError) return error(e.message)
        throw e
      }
    },
  )

  server.registerTool(
    'wait_for_answer',
    {
      description: `Wait up to ${Math.round(waitMs / 1000)}s for the user and return exactly one event as JSON. On "still_waiting", call this tool again.`,
      inputSchema: {},
    },
    async () => {
      const event = await session.waitForEvent(waitMs)
      const next =
        event.type === 'still_waiting'
          ? 'The user is still answering. Call wait_for_answer again.'
          : 'Grade the Answer, then call show_feedback.'
      return text(`${JSON.stringify(event)}\n${next}`)
    },
  )

  server.registerTool(
    'show_feedback',
    {
      description:
        'Show Feedback for the answered Question: a Verdict (good, partly_right or weak) and what was good or missing.',
      inputSchema: FeedbackInput.shape,
    },
    async (feedback) => {
      try {
        session.showFeedback(feedback)
        return text('Feedback shown to the user.')
      } catch (e) {
        if (e instanceof SessionError) return error(e.message)
        throw e
      }
    },
  )

  return {
    server,
    pageUrl: () => page?.url,
    async close() {
      await server.close()
      await page?.close()
    },
  }
}
