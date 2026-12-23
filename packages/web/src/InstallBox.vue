<script setup lang="ts">
import { computed, ref } from 'vue';
import CopyButton from './CopyButton.vue';
import { vRise } from './motion';

const json = (key: string) =>
  `{\n  "${key}": {\n    "codebroil": {\n      "command": "npx",\n      "args": ["-y", "codebroil"]\n    }\n  }\n}`;
const INSTALL = [
  { agent: 'Claude Code', file: 'Terminal', code: 'claude mcp add codebroil -- npx -y codebroil' },
  {
    agent: 'Codex',
    file: '~/.codex/config.toml',
    code: '[mcp_servers.codebroil]\ncommand = "npx"\nargs = ["-y", "codebroil"]',
  },
  { agent: 'Cursor', file: '.cursor/mcp.json', code: json('mcpServers') },
  { agent: 'VS Code', file: '.vscode/mcp.json', code: json('servers') },
];
const agent = ref('Claude Code');
const install = computed(() => INSTALL.find((i) => i.agent === agent.value));
</script>

<template>
  <div>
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
    <figure v-if="install" :key="agent" v-rise class="snippet">
      <figcaption>
        {{ install.file }}
        <CopyButton :text="install.code" />
      </figcaption>
      <pre>{{ install.code }}</pre>
    </figure>
  </div>
</template>
