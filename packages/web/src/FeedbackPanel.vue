<script setup lang="ts">
import type { FeedbackView } from '@codebroil/shared'
import { ref, watch } from 'vue'
import CodeView from './CodeView.vue'

const props = defineProps<{ feedback: FeedbackView; reveal?: boolean }>()

const VERDICT_LABEL = { good: 'Good', partly_right: 'Partly right', weak: 'Weak' } as const

// The Strong answer stays hidden until the user asks, so they think first.
const shown = ref(props.reveal === true)
watch(
  () => props.feedback,
  () => {
    shown.value = props.reveal === true
  },
)
</script>

<template>
  <section class="feedback" :data-verdict="feedback.verdict ?? 'skipped'">
    <h3 v-if="feedback.verdict">Verdict: {{ VERDICT_LABEL[feedback.verdict] }}</h3>
    <h3 v-else>Skipped</h3>

    <template v-if="feedback.good.length">
      <h4>What was good</h4>
      <ul>
        <li v-for="(g, i) in feedback.good" :key="i">{{ g }}</li>
      </ul>
    </template>

    <template v-if="feedback.missing.length">
      <h4>What was missing</h4>
      <ul>
        <li v-for="(m, i) in feedback.missing" :key="i">{{ m }}</li>
      </ul>
    </template>

    <CodeView v-for="(e, i) in feedback.excerpts" :key="i" :excerpt="e" />

    <button v-if="!shown" type="button" class="secondary" @click="shown = true">
      Show strong answer
    </button>
    <template v-else>
      <h4>Strong answer</h4>
      <p class="strong">{{ feedback.strongAnswer }}</p>
    </template>
  </section>
</template>
