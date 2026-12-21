<script setup lang="ts">
import type { Mode } from '@codebroil/shared'
import { vRise, vTilt } from './motion'

const model = defineModel<Mode>()
const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: 'interview', label: 'Interview', hint: 'A tricky quiz, with points' },
  { value: 'learn', label: 'Learn', hint: 'Your app explained, file by file' },
]
</script>

<template>
  <div v-rise.children="0.35" class="modes">
    <button
      v-for="m in MODES"
      :key="m.value"
      type="button"
      v-tilt
      class="mode"
      :class="{ on: model === m.value }"
      :aria-pressed="model === m.value"
      @click="model = m.value"
    >
      <strong>{{ m.label }}</strong>
      <span>{{ m.hint }}</span>
    </button>
  </div>
</template>
