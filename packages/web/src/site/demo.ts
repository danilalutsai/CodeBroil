import {
  applyEvent,
  type Excerpt,
  HOME,
  type Mode,
  type NewRecordEvent,
  type PageState,
  type RecordEvent,
} from '@codebroil/shared'
import { ref } from 'vue'
import codebroil from '../../../cli/src/codebroil.ts?raw'
import excerpt from '../../../cli/src/excerpt.ts?raw'
import pageServer from '../../../cli/src/page-server.ts?raw'
import session from '../../../cli/src/session.ts?raw'
import store from '../../../cli/src/store.ts?raw'
import type { Source } from '../source'

// The demo is about CodeBroil's own server, from its real source, so it cannot go stale.
const DIR = 'packages/cli/src/'
const FILES: Record<string, string[]> = Object.fromEntries(
  Object.entries({
    'codebroil.ts': codebroil,
    'excerpt.ts': excerpt,
    'page-server.ts': pageServer,
    'session.ts': session,
    'store.ts': store,
  }).map(([name, text]) => [DIR + name, text.trimEnd().split('\n')]),
)

function whole(name: string): Excerpt {
  const lines = FILES[DIR + name] ?? []
  return { file: DIR + name, firstLine: 1, lines: lines.slice(0, 40), totalLines: lines.length }
}

/** From the line that contains `from` to the next one that is exactly `to`. */
function part(name: string, from: string, to: string): Excerpt {
  const all = FILES[DIR + name] ?? []
  const start = all.findIndex((l) => l.includes(from))
  const end = all.indexOf(to, start)
  if (start < 0 || end < 0) throw new Error(`Demo: "${from}" is no longer in ${name}`)
  const first = Math.max(0, start - 3)
  return {
    file: DIR + name,
    firstLine: first + 1,
    lines: all.slice(first, end + 4),
    highlight: { startLine: start + 1, endLine: end + 1 },
    totalLines: all.length,
  }
}

const questions: PageState['questions'] = [
  {
    id: 'q1',
    kind: 'overview',
    topic: 'Server',
    text: 'The agent and the page never talk to each other directly. Where do they meet?',
    excerpt: whole('session.ts'),
    more: [whole('codebroil.ts'), whole('page-server.ts'), whole('store.ts')],
    options: [
      'In store.ts, through the record saved on disk',
      'In session.ts, the one run they both change',
      'In page-server.ts, which calls the agent back',
      'In codebroil.ts, which keeps polling the page',
    ],
    correct: 1,
    explanation:
      'codebroil.ts gives the agent its tools and page-server.ts serves the page, but both change the same Session object. The trap is the record: it is written after every event, yet nobody reads it to talk.',
  },
  {
    id: 'q2',
    kind: 'file',
    topic: 'Storage',
    text: 'What is store.ts responsible for?',
    excerpt: whole('store.ts'),
    more: [whole('session.ts')],
    options: [
      'Holding the current run while the user plays it',
      'Deciding which project files may be shown',
      'Grading answers and adding up the points',
      'Saving runs to disk and finding them again',
    ],
    correct: 3,
    explanation:
      'It names the project, writes one record per run and reads old ones for the history. The current run lives in session.ts, which hands store.ts its events to save.',
  },
  {
    id: 'q3',
    kind: 'file',
    topic: 'Session',
    text: 'You delete the queue from session.ts. What stops working?',
    excerpt: whole('session.ts'),
    more: [whole('codebroil.ts')],
    options: [
      'The agent no longer hears what the user did',
      'The page no longer shows new questions',
      'Answers are no longer saved to disk',
      'The user can answer the same question twice',
    ],
    correct: 0,
    explanation:
      'The queue holds events for the agent, such as started and completed, until it asks. The page reads the state and the record gets every event, and neither uses the queue.',
  },
  {
    id: 'q4',
    kind: 'detail',
    topic: 'Secrets',
    text: 'A tracked config.ts has an API key pasted inside. Will it be shown?',
    excerpt: part('excerpt.ts', 'export async function allowedFile', '}'),
    options: [
      'No, the secret check catches it',
      'No, git ignores files like that',
      'Yes, but only outside the project',
      'Yes, only the file name is checked',
    ],
    correct: 3,
    explanation:
      'looksSecret sees the path, never the content. Tracked files also pass the git check. So keys belong in files like .env, which are always refused.',
  },
  {
    id: 'q5',
    kind: 'detail',
    topic: 'Saving',
    text: 'Why write to a .tmp file first, then rename it?',
    excerpt: part('store.ts', '  write(record', '  }'),
    options: [
      'It makes the write faster on slow disks',
      'It stops two servers from sharing a file',
      'A crash mid-write leaves the old file intact',
      'It keeps a backup of the previous record',
    ],
    correct: 2,
    explanation:
      'Rename swaps the file in one move. The trap is the backup: the old version is gone once the rename succeeds.',
  },
]

const steps: PageState['steps'] = [
  {
    id: 's1',
    kind: 'overview',
    title: 'What the server is for',
    explanation:
      'This part is the bridge between your coding agent and the page in your browser. The agent reads code and writes the questions. The page shows them and takes your clicks. The server keeps the run in between, so both always see the same thing.',
    sections: [
      {
        heading: 'The files',
        text: '- codebroil.ts: the tools the agent can call, and the checks on what it sends\n- page-server.ts: the web server behind the page\n- session.ts: the current run and its rules\n- store.ts: saves runs and finds them again\n- excerpt.ts: reads the cited code and refuses secrets',
      },
      {
        heading: 'Follow one click',
        text: 'You press Answer. The page posts your choice to page-server.ts, which passes it to session.ts. The session records it, and store.ts writes it to disk. After the last answer the session also puts an event in a queue. The agent gets it the next time it asks.',
      },
      {
        heading: 'Why a server at all',
        text: 'The agent cannot be trusted to keep score the same way each time, and it cannot push anything to a browser. So it only writes the content. Everything that must be exact happens here.',
      },
    ],
    excerpt: whole('codebroil.ts'),
    more: [whole('page-server.ts'), whole('session.ts'), whole('store.ts'), whole('excerpt.ts')],
    keyTerms: [
      { term: 'MCP', meaning: 'the standard way for agents to call tools of other programs' },
    ],
  },
  {
    id: 's2',
    kind: 'file',
    title: 'session.ts: the run itself',
    explanation:
      'This file owns the current run. It knows what was asked, what you answered and whether the run is over, and it decides what is allowed next. No other file changes that state.',
    sections: [
      {
        heading: 'What is inside',
        text: 'One class, Session. start, exit and answer come from the page. addQuestions, addSteps and waitForEvent come from the agent.',
      },
      {
        heading: 'How it works',
        text: 'Every change is an event. record adds the event to a list, computes the new state from it and saves the list. So the page, the result and the history can never disagree: they are all made from the same events.',
      },
      {
        heading: 'Works with',
        text: 'codebroil.ts creates it and passes in how to save. page-server.ts calls it for every click. The points come from the shared package, which the page uses too.',
      },
      {
        heading: 'Without it',
        text: 'The agent and the page would each keep their own version of the run, and one missed message would leave them out of step.',
      },
    ],
    excerpt: whole('session.ts'),
    more: [whole('page-server.ts')],
    keyTerms: [
      { term: 'Event', meaning: 'a small note of one thing that happened, never changed later' },
    ],
  },
  {
    id: 's3',
    kind: 'file',
    title: 'store.ts: runs on disk',
    explanation:
      'This file saves each run in your home folder and finds old ones for the history. It never writes into your project, so a bad result cannot be committed by accident.',
    sections: [
      {
        heading: 'What is inside',
        text: '- projectKey names the project after its git remote\n- RecordFile writes one run to one file\n- findRecords reads them all back\n- markAbandoned finds runs that were cut off',
      },
      {
        heading: 'How it works',
        text: 'A record is written after every event, first to a temporary file and then renamed. A crash leaves the old version whole. Each record also keeps the number of the process that wrote it. If that process is gone and the run never ended, it was abandoned.',
      },
      {
        heading: 'Works with',
        text: 'codebroil.ts opens a new RecordFile for each run. page-server.ts uses the reading half for the history page.',
      },
    ],
    excerpt: whole('store.ts'),
    more: [whole('codebroil.ts')],
    keyTerms: [{ term: 'Remote', meaning: 'the online copy a repo is linked to' }],
  },
  {
    id: 's4',
    kind: 'file',
    title: 'excerpt.ts: what code may be shown',
    explanation:
      'The agent names a file and some lines. This file turns that into the code you see, and it is the gate that keeps secrets off the page. All code passes through here.',
    sections: [
      {
        heading: 'How it works',
        text: 'allowedFile checks the path in order: inside the project, no secret-looking name, really there, not ignored by git. Then readExcerpt cuts out the lines, with a few around them. A failed check throws an error the agent can read, so it picks something else.',
      },
      {
        heading: 'Works with',
        text: 'codebroil.ts calls it for every question and step. scope.ts uses the same check for the part you choose on the main page.',
      },
      {
        heading: 'Without it',
        text: 'A careless agent could put your .env on the screen and into a saved record. Only names are checked, though: a key pasted into normal code still gets through.',
      },
    ],
    excerpt: whole('excerpt.ts'),
    keyTerms: [],
  },
  {
    id: 's5',
    kind: 'detail',
    title: 'Waiting without a timeout',
    explanation:
      'The agent has to wait for you, but agents cut off calls that take too long. So each wait is short: when the time is up it returns, and the agent simply asks again.',
    sections: [
      {
        heading: 'How it works',
        text: 'If an event is ready, it is returned at once. Otherwise the call sleeps until something happens or the time is up. Only one call may wait: a new one wakes the older one first, so an event never goes to a call nobody listens to.',
      },
      {
        heading: 'Why this way',
        text: 'One long call would be simpler, but some agents stop it after a minute. Short calls work in all of them, with nothing to set up.',
      },
    ],
    excerpt: part('session.ts', '  async waitForEvent', '  }'),
    keyTerms: [{ term: 'Polling', meaning: 'asking again and again until there is news' }],
  },
]

/** The real screens on a small run about CodeBroil's own code, with no server and no agent. */
export function useDemo(mode: Mode, on: { next: (mode: Mode) => void; exit: () => void }): Source {
  const state = ref<PageState>(HOME)
  const record = (event: NewRecordEvent) => {
    state.value = applyEvent(state.value, { ...event, at: '' } as RecordEvent)
  }
  record({
    type: 'started',
    mode,
    audience: 'mid_level_dev',
    count: mode === 'learn' ? steps.length : questions.length,
    scope: { label: 'packages/cli', paths: ['packages/cli'] },
  })
  if (mode === 'learn') {
    record({ type: 'steps', steps })
    record({ type: 'ended', reason: 'completed' })
  } else record({ type: 'questions', questions })

  return {
    state,
    busy: ref(false),
    error: ref(''),
    file: async (path) => FILES[path],
    async answer({ questionId, choice }) {
      record({ type: 'answered', questionId, ...(choice !== undefined && { choice }) })
      if (state.value.questions.every((q) => q.answer))
        record({ type: 'ended', reason: 'completed' })
    },
    end: async () => record({ type: 'ended', reason: 'ended_early' }),
    exit: async () => on.exit(),
    next: async (to) => on.next(to),
  }
}
