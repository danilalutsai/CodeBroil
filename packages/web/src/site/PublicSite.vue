<script setup lang="ts">
import type { Mode } from '@codebroil/shared'
import { computed, nextTick, ref, watch } from 'vue'
import CopyButton from '../CopyButton.vue'
import ModeButtons from '../ModeButtons.vue'
import ThemeSwitcher from '../ThemeSwitcher.vue'
import DemoPlayer from './DemoPlayer.vue'

const mode = ref<Mode>()
const demo = ref<HTMLElement>()
watch(mode, async () => {
  await nextTick()
  if (demo.value) demo.value.scrollIntoView({ behavior: 'smooth' })
  else window.scrollTo({ top: 0, behavior: 'smooth' })
})

const json = (key: string) =>
  `{\n  "${key}": {\n    "codebroil": {\n      "command": "npx",\n      "args": ["-y", "codebroil"]\n    }\n  }\n}`
const INSTALL = [
  { agent: 'Claude Code', file: 'Terminal', code: 'claude mcp add codebroil -- npx -y codebroil' },
  {
    agent: 'Codex',
    file: '~/.codex/config.toml',
    code: '[mcp_servers.codebroil]\ncommand = "npx"\nargs = ["-y", "codebroil"]',
  },
  { agent: 'Cursor', file: '.cursor/mcp.json', code: json('mcpServers') },
  { agent: 'VS Code', file: '.vscode/mcp.json', code: json('servers') },
]
const agent = ref('Claude Code')
const install = computed(() => INSTALL.find((i) => i.agent === agent.value))
</script>

<template>
  <main class="site">
    <ThemeSwitcher />
    <header class="home">
      <h1>Know your <em>own</em> code.</h1>
      <p class="tagline">Your coding agent quizzes you on your repo. Runs on your machine.</p>
      <ModeButtons v-model="mode" />
      <p class="muted small">Pick one to try the demo.</p>
    </header>

    <section v-if="mode" ref="demo" class="demo" aria-label="Demo">
      <DemoPlayer :key="mode" :mode="mode" @next="mode = $event" @exit="mode = undefined" />
    </section>

    <section class="install">
      <h2>Install</h2>
      <div class="pills">
        <button
          v-for="i in INSTALL"
          :key="i.agent"
          type="button"
          class="pill"
          :class="{ on: agent === i.agent }"
          :aria-pressed="agent === i.agent"
          @click="agent = i.agent"
        >
          {{ i.agent }}
        </button>
      </div>
      <figure v-if="install" class="snippet">
        <figcaption>
          {{ install.file }}
          <CopyButton :text="install.code" />
        </figcaption>
        <pre>{{ install.code }}</pre>
      </figure>
      <p>Then say: <strong>“Use CodeBroil.”</strong></p>
    </section>

    <footer class="muted small">
      <a href="https://github.com/danilalutsai/CodeBroil">GitHub</a>
    </footer>
  </main>
</template>
