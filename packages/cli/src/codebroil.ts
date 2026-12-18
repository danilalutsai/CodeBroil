import { randomUUID } from 'node:crypto'
import {
  AskQuestionInput,
  type Citation,
  type Excerpt,
  FeedbackInput,
  HintInput,
  type InterviewRecord,
  type RecordEvent,
  SCHEMA_VERSION,
  StartInterviewInput,
  type Topic,
  wordCount,
} from '@codebroil/shared'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { HINT_WORD_LIMIT, rulesFor, WORD_LIMIT } from './audiences.js'
import { CitationError, checkTopicFiles, readExcerpt } from './excerpt.js'
import { createPageApp, type RunningPage, startPageServer } from './page-server.js'
import { Session, SessionError } from './session.js'
import { codebroilHome, gitSnapshot, projectKey, RecordFile } from './store.js'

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
  /** Where Interview records are saved; defaults to ~/.codebroil. */
  home?: string
}

export interface Codebroil {
  server: McpServer
  /** URL of the page, once start_interview has opened it. */
  pageUrl(): string | undefined
  /** Path of the Interview record, once the Interview has begun. */
  recordPath(): string | undefined
  close(): Promise<void>
}

const INSTRUCTIONS = `CodeBroil interviews the user about their own code. Use it when the user asks to be interviewed on, quizzed about, or to practise explaining their code. If the request is unclear, ask the user in chat before starting.
Flow:
1. Call start_interview right away, without topics, so the user can pick an Audience and a Question count while you read the code. If the user named an Audience in chat ("senior dev", "recruiter"…), pass it as audience on this first call so it is preselected. The user's choice on the start screen wins.
2. Read the code, then call start_interview again with 4-8 Topics (a name and its files each).
3. Call wait_for_answer until it returns a started event. It carries the chosen Audience, the Question count and the rules to follow.
4. For each Question: call ask_question, then wait_for_answer until it returns an answered event, then show_feedback.
"still_waiting" only means the user is not done yet: call wait_for_answer again. There is no time limit.
If the user closed the page, call open_page.`

const text = (t: string): CallToolResult => ({ content: [{ type: 'text', text: t }] })
const error = (t: string): CallToolResult => ({ ...text(t), isError: true })

export function createCodebroil(options: CodebroilOptions): Codebroil {
  let file: RecordFile | undefined
  let record: InterviewRecord | undefined
  // Save the record after every event; it is created with the first one.
  function save(events: RecordEvent[]) {
    if (!record) {
      record = {
        schemaVersion: SCHEMA_VERSION,
        id: randomUUID(),
        kind: 'interview',
        status: 'in_progress',
        project: projectKey(options.root),
        ...gitSnapshot(options.root),
        createdAt: events[0]?.at ?? new Date().toISOString(),
        events: [],
      }
      file = new RecordFile(options.home ?? codebroilHome(), record)
    }
    record.events = [...events]
    file?.write(record)
  }
  const session = new Session(rulesFor, save)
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

  /** Read cited lines, checking every file belongs to the Topic (CitationError otherwise). */
  async function cite(topic: Topic, citations: Citation[]): Promise<Excerpt[]> {
    const excerpts = await Promise.all(citations.map((c) => readExcerpt(options.root, c)))
    const outside = excerpts.find((e) => !topic.files.includes(e.file))
    if (outside) {
      throw new CitationError(
        `${outside.file} is not a file of Topic "${topic.name}" (${topic.files.join(', ')}); cite a file of that Topic or pick another Topic`,
      )
    }
    return excerpts
  }

  server.registerTool(
    'start_interview',
    {
      description:
        'Open the start screen in the browser, where the user picks an Audience and a Question count. Call it first without topics, then again with 4-8 Topics once you have read the code; you may re-declare Topics until the user presses Start.',
      inputSchema: StartInterviewInput.shape,
    },
    async ({ topics, focus, audience }) => {
      try {
        let checked = topics
        if (topics) {
          const names = topics.map((t) => t.name.trim().toLowerCase())
          if (new Set(names).size !== names.length) return error('Topic names must be unique')
          checked = []
          for (const t of topics) {
            checked.push({
              name: t.name.trim(),
              files: await checkTopicFiles(options.root, t.files),
            })
          }
        }
        session.setUp(checked, focus, audience)
        const url = await ensurePage()
        return text(
          topics
            ? `Topics shown at ${url}. Now call wait_for_answer until it returns a started event.`
            : `Start screen open at ${url}. Read the code, then call start_interview again with 4-8 Topics.`,
        )
      } catch (e) {
        if (e instanceof CitationError || e instanceof SessionError) return error(e.message)
        throw e
      }
    },
  )

  server.registerTool(
    'ask_question',
    {
      description:
        "Show one Question to the user in the browser, beside the cited code. Every cited file must belong to the Question's Topic. Returns at once; then call wait_for_answer.",
      inputSchema: AskQuestionInput.shape,
    },
    async ({ topic: topicName, question, citations }) => {
      try {
        const topic = session.topic(topicName)
        const excerpts = await cite(topic, citations)
        const url = await ensurePage()
        const questionId = session.askQuestion(topic.name, question, excerpts)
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
      const next = {
        still_waiting: 'The user is not done yet. Call wait_for_answer again.',
        started: 'Follow these rules for the whole Interview. Now call ask_question.',
        answered: 'Grade the Answer, then call show_feedback with a verdict and a strongAnswer.',
        hint_requested: `Call show_hint with one Hint (at most ${HINT_WORD_LIMIT} words), then wait_for_answer again.`,
        skipped:
          'The Outcome is Skipped. Call show_feedback with only strongAnswer (no verdict, good or missing).',
      }[event.type]
      return text(`${JSON.stringify(event)}\n${next}`)
    },
  )

  server.registerTool(
    'open_page',
    {
      description:
        'Open the CodeBroil page in the browser again, e.g. when the user closed the tab. The Interview continues where it was.',
      inputSchema: {},
    },
    async () => {
      if (!page) return error('There is no Interview page yet: call start_interview first')
      await options.openBrowser(page.url)
      return text(`Page opened again at ${page.url}.`)
    },
  )

  server.registerTool(
    'show_hint',
    {
      description: `Show the one Hint the user asked for (after a hint_requested event). At most ${HINT_WORD_LIMIT} words, pitched at the Audience. It never changes the Verdict.`,
      inputSchema: HintInput.shape,
    },
    async ({ text: hint }) => {
      const words = wordCount(hint)
      if (words > HINT_WORD_LIMIT) {
        return error(`The Hint has ${words} words; keep it to ${HINT_WORD_LIMIT} at most`)
      }
      try {
        session.showHint(hint.trim())
        return text('Hint shown. Call wait_for_answer again.')
      } catch (e) {
        if (e instanceof SessionError) return error(e.message)
        throw e
      }
    },
  )

  server.registerTool(
    'show_feedback',
    {
      description:
        'Show Feedback for the open Question. After an Answer: verdict (good, partly_right or weak), good, missing, optional citations, and strongAnswer. After a Skip: only strongAnswer. The strongAnswer stays hidden until the user asks.',
      inputSchema: FeedbackInput.shape,
    },
    async (input) => {
      try {
        const open = session.awaitingFeedback()
        const state = session.getState()
        if (!open || !state.question || !state.interview) {
          return error('There is no answered or skipped Question waiting for Feedback')
        }
        const { verdict, good = [], missing = [], citations = [], strongAnswer } = input
        if (open.skipped && (verdict || good.length || missing.length || citations.length)) {
          return error(
            'The user skipped this Question: send only strongAnswer, no verdict, good, missing or citations',
          )
        }
        if (!open.skipped && !verdict) {
          return error('Send a verdict: good, partly_right or weak')
        }
        const limit = WORD_LIMIT[state.interview.audience]
        const words = wordCount(strongAnswer)
        if (words > limit) {
          return error(
            `The strongAnswer has ${words} words; for this Audience keep it to ${limit} at most`,
          )
        }
        const excerpts = await cite(session.topic(state.question.topic), citations)
        session.showFeedback({
          ...(verdict && { verdict }),
          good,
          missing,
          excerpts,
          strongAnswer: strongAnswer.trim(),
        })
        return text('Feedback shown to the user.')
      } catch (e) {
        if (e instanceof CitationError || e instanceof SessionError) return error(e.message)
        throw e
      }
    },
  )

  return {
    server,
    pageUrl: () => page?.url,
    recordPath: () => file?.path,
    async close() {
      await server.close()
      await page?.close()
    },
  }
}
