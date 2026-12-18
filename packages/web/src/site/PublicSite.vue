<script setup lang="ts">
import { AUDIENCES, type Audience, type InterviewRecord } from '@codebroil/shared'
import ThemeSwitcher from '../ThemeSwitcher.vue'
import ReplayPlayer from './ReplayPlayer.vue'
import sample from './sample-record.json'

const record = sample as InterviewRecord
const ORDER: Audience[] = [
  'non_developer',
  'junior_dev',
  'mid_level_dev',
  'senior_dev',
  'recruiter',
]

const INSTALL = [
  { agent: 'Claude Code', code: 'claude mcp add codebroil -- npx -y codebroil' },
  {
    agent: 'Codex',
    file: '~/.codex/config.toml',
    code: '[mcp_servers.codebroil]\ncommand = "npx"\nargs = ["-y", "codebroil"]',
  },
  {
    agent: 'Cursor',
    file: '.cursor/mcp.json',
    code: '{\n  "mcpServers": {\n    "codebroil": { "command": "npx", "args": ["-y", "codebroil"] }\n  }\n}',
  },
  {
    agent: 'VS Code (Copilot)',
    file: '.vscode/mcp.json',
    code: '{\n  "servers": {\n    "codebroil": { "command": "npx", "args": ["-y", "codebroil"] }\n  }\n}',
  },
]

const STEPS = [
  [
    'Ask your agent',
    '“Use CodeBroil to interview me on this code, senior dev.” Your agent reads your code; CodeBroil gives it the rules.',
  ],
  [
    'Pick who’s asking',
    'A page opens on your machine. Choose the Audience and 3, 5, 10 or 25 Questions while your agent prepares the Topics.',
  ],
  [
    'Answer beside the code',
    'Each Question shows the exact lines it is about. Take as long as you need. Ask for one Hint, or Skip when you honestly don’t know.',
  ],
  [
    'Get Feedback',
    'A Verdict (good, partly right or weak), what was good, what was missing, and a strong answer you reveal when you’re ready. Short and precise beats long.',
  ],
  [
    'Read your Report',
    'A Confidence map of every Topic and a Study next list with concrete advice. Every Interview is saved on your machine: run codebroil open to see them all.',
  ],
]
</script>

<template>
  <main class="site">
    <ThemeSwitcher />

    <header class="hero">
      <h1>CodeBroil</h1>
      <p class="tagline">Practise explaining your own code before someone asks you to.</p>
      <p>
        You built it, maybe with AI help. Can you explain it to a recruiter, a senior engineer, or a friend
        who doesn’t code? CodeBroil turns your own coding agent into an interviewer for
        <strong>your</strong> repo, and a tutor when you’re not ready yet.
      </p>
      <ul class="facts">
        <li><strong>Runs locally.</strong> Your code never leaves your machine.</li>
        <li><strong>Your agent, your AI.</strong> Works with Claude Code, Codex, Cursor and Copilot.</li>
        <li><strong>Any size.</strong> Big and private repos work; pick a folder or a feature to focus on.</li>
      </ul>
      <p><a href="#demo">Watch a demo Interview ↓</a></p>
    </header>

    <section>
      <h2>Install</h2>
      <p class="muted">Pick your agent. Needs Node 22 or newer.</p>
      <div class="install">
        <div v-for="i in INSTALL" :key="i.agent" class="install-item">
          <h3>{{ i.agent }}</h3>
          <p v-if="i.file" class="files">{{ i.file }}</p>
          <pre class="snippet"><code>{{ i.code }}</code></pre>
        </div>
      </div>
    </section>

    <section>
      <h2>How an Interview works</h2>
      <ol class="steps">
        <li v-for="[title, text] in STEPS" :key="title">
          <strong>{{ title }}</strong>
          <p>{{ text }}</p>
        </li>
      </ol>
    </section>

    <section>
      <h2>Five Audiences</h2>
      <p class="muted">The same code, explained to different people. Each one asks and grades differently.</p>
      <ul class="audiences">
        <li v-for="a in ORDER" :key="a" :class="{ apart: a === 'recruiter' }">
          <strong>{{ AUDIENCES[a].label }}</strong>
          <span class="example">“{{ AUDIENCES[a].example }}”</span>
        </li>
      </ul>
    </section>

    <section>
      <h2>Not ready yet? Study first</h2>
      <p>
        Ask for a <strong>Recap</strong> instead: your agent explains the whole project, or one part of
        it, Topic by Topic, at the depth of the Audience you choose, with the code beside it and the key
        terms in plain words. When you’re done, one click starts an Interview on the same Topics.
      </p>
    </section>

    <section id="demo">
      <h2>Demo</h2>
      <ReplayPlayer :record="record" sample />
    </section>

    <footer class="muted small">
      <a href="https://github.com/danilalutsai/CodeBroil">Source on GitHub</a>
    </footer>
  </main>
</template>
