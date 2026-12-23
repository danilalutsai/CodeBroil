import {
  type Audience,
  applyEvent,
  type Excerpt,
  type Focus,
  HOME,
  type Mode,
  type NewRecordEvent,
  type PageState,
  type RecordEvent,
  type RunRecord,
  SCHEMA_VERSION,
  summaryOf,
} from '@codebroil/shared';
import { ref } from 'vue';
import codebroil from '../../../cli/src/codebroil.ts?raw';
import excerpt from '../../../cli/src/excerpt.ts?raw';
import pageServer from '../../../cli/src/page-server.ts?raw';
import session from '../../../cli/src/session.ts?raw';
import store from '../../../cli/src/store.ts?raw';
import type { HistoryStore } from '../api';
import type { Source } from '../source';

// The demo is about CodeBroil's own server, from its real source, so it cannot go stale.
const DIR = 'packages/cli/src/';
const FILES: Record<string, string[]> = Object.fromEntries(
  Object.entries({
    'codebroil.ts': codebroil,
    'excerpt.ts': excerpt,
    'page-server.ts': pageServer,
    'session.ts': session,
    'store.ts': store,
  }).map(([name, text]) => [DIR + name, text.trimEnd().split('\n')]),
);

/** From the line that contains `from` to the next one that is `to`, with or without a semicolon. */
function part(name: string, from: string, to: string): Excerpt {
  const all = FILES[DIR + name] ?? [];
  const start = all.findIndex((l) => l.includes(from));
  const end = all.findIndex((l, i) => i >= start && l.replace(/;$/, '') === to);
  if (start < 0 || end < 0) throw new Error(`Demo: "${from}" is no longer in ${name}`);
  const first = Math.max(0, start - 3);
  return {
    file: DIR + name,
    firstLine: first + 1,
    lines: all.slice(first, end + 4),
    highlight: { startLine: start + 1, endLine: end + 1 },
    totalLines: all.length,
  };
}

/** The parts of the server the demo marks, found by their first and last line. */
const at = {
  sessionClass: () => part('session.ts', 'export class Session {', '  ) {}'),
  wiring: () => part('codebroil.ts', '  const session = new Session(', '  })'),
  routes: () =>
    part(
      'page-server.ts',
      "  action('/api/start'",
      "  action('/api/next', z.object({ mode: Mode }), ({ mode }) => host.next(mode))",
    ),
  recordFile: () => part('store.ts', 'export class RecordFile', '}'),
  findRecords: () => part('store.ts', 'export function findRecords', '}'),
  allowed: () => part('excerpt.ts', 'export async function allowedFile', '}'),
  readExcerpt: () => part('excerpt.ts', 'export async function readExcerpt', '}'),
  push: () => part('session.ts', '  private push', '  }'),
  waitTool: () => part('codebroil.ts', "    'wait_for_user',", '  )'),
  openPage: () => part('codebroil.ts', "    'open_page',", '  )'),
  getState: () => part('session.ts', '  getState(): PageState', '  }'),
  shuffle: () => part('codebroil.ts', 'function shuffle', '}'),
  guarded: () => part('codebroil.ts', 'function guarded', '}'),
  write: () => part('store.ts', '  write(record', '  }'),
  wait: () => part('session.ts', '  async waitForEvent', '  }'),
};

type Question = PageState['questions'][number];

const architectureQuestions = (): Question[] => [
  {
    id: 'a1',
    kind: 'overview',
    topic: 'Server',
    text: 'The agent and the page never talk to each other directly. Where do they meet?',
    excerpt: at.sessionClass(),
    more: [at.wiring(), at.routes(), at.recordFile()],
    options: [
      'In store.ts, through the record saved on disk',
      'In session.ts, the one run they both change',
      'In page-server.ts, which calls the agent back',
      'In codebroil.ts, which keeps polling the page',
    ],
    correct: 1,
    hint: 'Look at what codebroil.ts creates once and what page-server.ts calls on every click.',
    explanation:
      'codebroil.ts gives the agent its tools and page-server.ts serves the page, but both change the same Session object. The trap is the record: it is written after every event, yet nobody reads it to talk.',
  },
  {
    id: 'a2',
    kind: 'file',
    topic: 'Storage',
    text: 'What is store.ts responsible for?',
    excerpt: at.recordFile(),
    more: [at.findRecords()],
    options: [
      'Holding the current run while the user plays it',
      'Deciding which project files may be shown',
      'Grading answers and adding up the points',
      'Saving runs to disk and finding them again',
    ],
    correct: 3,
    hint: 'Read the names of its exports: a class that writes, and a function that reads back.',
    explanation:
      'It names the project, writes one record per run and reads old ones for the history. The current run lives in session.ts, which hands store.ts its events to save.',
  },
  {
    id: 'a3',
    kind: 'file',
    topic: 'Session',
    text: 'You delete the queue from session.ts. What stops working?',
    excerpt: at.push(),
    more: [at.waitTool()],
    options: [
      'The agent no longer hears what the user did',
      'The page no longer shows new questions',
      'Answers are no longer saved to disk',
      'The user can answer the same question twice',
    ],
    correct: 0,
    hint: 'Follow push: who takes events out of the queue again, in the other tab?',
    explanation:
      'The queue holds events for the agent, such as started and completed, until it asks. The page reads the state and the record gets every event, and neither uses the queue.',
  },
  {
    id: 'a4',
    kind: 'file',
    topic: 'Excerpts',
    text: 'What does excerpt.ts leave to the other files?',
    excerpt: at.readExcerpt(),
    more: [at.allowed()],
    options: [
      'Checking that a cited file is in the chosen part',
      'Refusing files that git ignores',
      'Cutting the cited lines out of a file',
      'Refusing files with secret-looking names',
    ],
    correct: 0,
    hint: 'It knows the project root and the file, but is it ever told which part the user chose?',
    explanation:
      'readExcerpt and allowedFile get the root and a path, never the scope. codebroil.ts checks the scope after reading. The other three all happen inside excerpt.ts.',
  },
  {
    id: 'a5',
    kind: 'overview',
    topic: 'Tools',
    text: 'You want a new tool the agent can call. Which file gets the new code?',
    excerpt: at.openPage(),
    more: [at.routes(), at.sessionClass()],
    options: [
      'page-server.ts, next to the routes the page calls',
      'codebroil.ts, with another server.registerTool',
      'session.ts, as a new method of the Session class',
      'store.ts, so the tool can be saved with the run',
    ],
    correct: 1,
    hint: 'Every tool the agent has today is registered in one place. Look for its name.',
    explanation:
      'Agent tools are registered on the McpServer in codebroil.ts. page-server.ts holds routes for the page, not for the agent. A tool may call a new Session method, but that alone gives the agent nothing.',
  },
];

const syntaxQuestions = (): Question[] => [
  {
    id: 'x1',
    kind: 'detail',
    topic: 'Spread',
    text: 'over is false. What does ...(over && { next: … }) add to the returned object?',
    excerpt: at.getState(),
    options: [
      'A next field set to false',
      'A next field set to undefined',
      'Nothing: spreading false adds no fields',
      'It throws, because false cannot be spread',
    ],
    correct: 2,
    hint: 'over && {…} is false here. What happens when you spread a value that is not an object?',
    explanation:
      'over && {…} gives false, and spreading false (or undefined) inside an object literal adds no properties. So next only exists when the run is over, without an if.',
  },
  {
    id: 'x2',
    kind: 'detail',
    topic: 'Swap',
    text: 'Why does the swap line in shuffle start with a semicolon?',
    excerpt: at.shuffle(),
    options: [
      'It ends the for statement early',
      'Without it, the line joins the line above',
      'TypeScript needs it before every array',
      'It marks the line as a destructuring assignment',
    ],
    correct: 1,
    hint: 'The code has no semicolons. How would JavaScript read a line that starts with [ right after another line?',
    explanation:
      'Without semicolons, a line starting with [ continues the one before: randomInt(i + 1)[out[i], …]. The leading ; ends the previous statement, so the destructuring swap stands alone.',
  },
  {
    id: 'x3',
    kind: 'detail',
    topic: 'Errors',
    text: 'A handler throws a TypeError. What does guarded do with it?',
    excerpt: at.guarded(),
    options: [
      'Returns it to the agent as an error message',
      'Throws it again, so the tool call fails',
      'Wraps it in a SessionError first',
      'Logs it and returns an empty result',
    ],
    correct: 1,
    hint: 'Only two kinds of error are turned into a message. What is the last line of the catch?',
    explanation:
      'Only CitationError and SessionError are expected: those become a message the agent can act on. Anything else, like a TypeError, is a bug and is thrown again.',
  },
  {
    id: 'x4',
    kind: 'detail',
    topic: 'Secrets',
    text: 'A tracked config.ts has an API key pasted inside. Will it be shown?',
    excerpt: at.allowed(),
    options: [
      'No, the secret check catches it',
      'No, git ignores files like that',
      'Yes, but only outside the project',
      'Yes, only the file name is checked',
    ],
    correct: 3,
    hint: 'Look at what looksSecret is given: the content, or something else?',
    explanation:
      'looksSecret sees the path, never the content. Tracked files also pass the git check. So keys belong in files like .env, which are always refused.',
  },
  {
    id: 'x5',
    kind: 'detail',
    topic: 'Saving',
    text: 'Why write to a .tmp file first, then rename it?',
    excerpt: at.write(),
    options: [
      'It makes the write faster on slow disks',
      'It stops two servers from sharing a file',
      'A crash mid-write leaves the old file intact',
      'It keeps a backup of the previous record',
    ],
    correct: 2,
    hint: 'Think about what is on disk if the process dies halfway through writeFileSync.',
    explanation:
      'Rename swaps the file in one move. The trap is the backup: the old version is gone once the rename succeeds.',
  },
];

type Step = PageState['steps'][number];

const allSteps = (): Step[] => [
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
    excerpt: at.wiring(),
    more: [at.routes(), at.sessionClass(), at.recordFile(), at.allowed()],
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
    excerpt: at.sessionClass(),
    more: [at.routes()],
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
    excerpt: at.recordFile(),
    more: [at.findRecords(), at.wiring()],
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
    excerpt: at.allowed(),
    more: [at.readExcerpt()],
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
    excerpt: at.wait(),
    keyTerms: [{ term: 'Polling', meaning: 'asking again and again until there is news' }],
  },
  {
    id: 's6',
    kind: 'detail',
    title: 'Fields that only exist sometimes',
    explanation:
      'getState returns the run as the page sees it. Two fields, next and unheard, are added only when they mean something. The page can then check for the field itself, with no true, false or undefined to tell apart.',
    sections: [
      {
        heading: 'Line by line',
        text: '- ...this.state copies every field of the current state.\n- over && { next: … } is either false or a small object.\n- Spreading false adds nothing; spreading the object adds next.\n- The same trick adds unheard only while a Start waits for the agent.',
      },
      {
        heading: 'Why this way',
        text: 'One object literal, no if and no mutation. The state saved in the session never changes; only the copy sent to the page gets the extra fields.',
      },
    ],
    excerpt: at.getState(),
    keyTerms: [{ term: 'Spread', meaning: '... copies the fields of one object into another' }],
  },
  {
    id: 's7',
    kind: 'detail',
    title: 'Shuffling the options fairly',
    explanation:
      'shuffle mixes the four options so the right one is not always first. It is the Fisher-Yates shuffle: every order is equally likely, which a sort with a random compare does not give.',
    sections: [
      {
        heading: 'Line by line',
        text: '- [...items] copies the array, so the caller keeps its own order.\n- The loop walks from the last place down to the second.\n- randomInt(i + 1) picks any place from 0 to i, with crypto randomness.\n- [a, b] = [b, a] swaps the two in one line.',
      },
      {
        heading: 'The semicolon',
        text: 'The project leaves semicolons out. A line starting with [ would be read as part of the line above, so it starts with ; instead.',
      },
    ],
    excerpt: at.shuffle(),
    keyTerms: [
      { term: 'Destructuring', meaning: 'taking values out of an array or object into names' },
    ],
  },
];

/** The real screens on a small run about CodeBroil's own code, with no server and no agent. */
export function useDemo(
  focus: Focus,
  mode: Mode,
  on: { next: (mode: Mode) => void; exit: () => void },
): Source {
  const state = ref<PageState>(HOME);
  const record = (event: NewRecordEvent) => {
    state.value = applyEvent(state.value, { ...event, at: '' } as RecordEvent);
  };
  const questions = focus === 'architecture' ? architectureQuestions() : syntaxQuestions();
  const steps = allSteps().filter((s) => (s.kind === 'detail') === (focus === 'syntax'));
  record({
    type: 'started',
    focus,
    mode,
    audience: 'mid_level_dev',
    count: mode === 'learn' ? steps.length : questions.length,
    scope: { label: 'packages/cli', paths: ['packages/cli'] },
  });
  if (mode === 'learn') {
    record({ type: 'steps', steps });
    record({ type: 'ended', reason: 'completed' });
  } else record({ type: 'questions', questions });

  return {
    state,
    busy: ref(false),
    error: ref(''),
    file: async (path) => FILES[path],
    async answer({ questionId, choice }) {
      record({ type: 'answered', questionId, ...(choice !== undefined && { choice }) });
      if (state.value.questions.every((q) => q.answer))
        record({ type: 'ended', reason: 'completed' });
    },
    hint: async (questionId) => record({ type: 'hinted', questionId }),
    end: async () => record({ type: 'ended', reason: 'ended_early' }),
    exit: async () => on.exit(),
    next: async (to) => on.next(to),
  };
}

/** Samples for the website's History: what a few runs look like, made from the demo's own content. */
export function demoHistory(): HistoryStore {
  const project = 'github.com/you/your-app';
  const scope = { label: 'packages/cli', paths: ['packages/cli'] };
  const hoursAgo = (h: number, plusSeconds = 0) =>
    new Date(Date.now() - h * 3_600_000 + plusSeconds * 1000).toISOString();
  type Answer = 'right' | 'wrong' | 'skip' | 'hint-right' | 'hint-wrong';

  function interview(
    id: string,
    h: number,
    focus: Focus,
    audience: Audience,
    answers: Answer[],
  ): RunRecord {
    const questions = focus === 'architecture' ? architectureQuestions() : syntaxQuestions();
    const events: RecordEvent[] = [
      {
        at: hoursAgo(h),
        type: 'started',
        focus,
        mode: 'interview',
        audience,
        count: questions.length,
        scope,
      },
      { at: hoursAgo(h, 40), type: 'questions', questions },
    ];
    answers.forEach((a, i) => {
      const q = questions[i];
      if (!q || q.correct === undefined) return;
      if (a.startsWith('hint'))
        events.push({ at: hoursAgo(h, 60 + i * 30), type: 'hinted', questionId: q.id });
      const choice =
        a === 'skip'
          ? undefined
          : a.endsWith('right')
            ? q.correct
            : (q.correct + 1) % q.options.length;
      events.push({
        at: hoursAgo(h, 70 + i * 30),
        type: 'answered',
        questionId: q.id,
        ...(choice !== undefined && { choice }),
      });
    });
    const done = answers.length === questions.length;
    events.push({
      at: hoursAgo(h, 300),
      type: 'ended',
      reason: done ? 'completed' : 'ended_early',
    });
    return record(id, h, events, done ? 'completed' : 'ended_early');
  }

  function learn(id: string, h: number, focus: Focus, audience: Audience): RunRecord {
    const steps = allSteps().filter((s) => (s.kind === 'detail') === (focus === 'syntax'));
    return record(
      id,
      h,
      [
        {
          at: hoursAgo(h),
          type: 'started',
          focus,
          mode: 'learn',
          audience,
          count: steps.length,
          scope,
        },
        { at: hoursAgo(h, 50), type: 'steps', steps },
        { at: hoursAgo(h, 600), type: 'ended', reason: 'completed' },
      ],
      'completed',
    );
  }

  function record(
    id: string,
    h: number,
    events: RecordEvent[],
    status: RunRecord['status'],
  ): RunRecord {
    return {
      schemaVersion: SCHEMA_VERSION,
      id,
      status,
      project,
      commit: null,
      dirty: false,
      createdAt: hoursAgo(h),
      events,
    };
  }

  const records: Record<string, RunRecord> = Object.fromEntries(
    [
      interview('sample-1', 2, 'architecture', 'mid_level_dev', [
        'right',
        'right',
        'hint-wrong',
        'right',
        'skip',
      ]),
      learn('sample-2', 26, 'architecture', 'junior_dev'),
      interview('sample-3', 50, 'syntax', 'senior_dev', ['right', 'wrong', 'hint-right']),
      learn('sample-4', 120, 'syntax', 'mid_level_dev'),
    ].map((r) => [`samples/${r.id}.json`, r]),
  );

  return {
    list: async () => Object.entries(records).flatMap(([ref, r]) => summaryOf(ref, r) ?? []),
    record: async (ref) => {
      const found = records[ref];
      if (!found) throw new Error('No such record');
      return found;
    },
    file: async (path) => FILES[path],
    sample: true,
  };
}
