<script setup lang="ts">
import { AUDIENCES, type Report, type SessionLink, type TopicColor } from '@codebroil/shared'

const props = defineProps<{
  report: Report
  audience?: keyof typeof AUDIENCES
  from?: SessionLink
  note?: string
  /** Offer "Study this Topic" on each Study next Topic. */
  study?: boolean
}>()
defineEmits<{ study: [topic: string] }>()

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })

const COLOR_LABEL: Record<TopicColor, string> = {
  green: 'Good',
  yellow: 'Partly right',
  red: 'Weak',
  skipped: 'Skipped',
  grey: 'Not asked',
}
const VERDICT_LABEL = { good: 'Good', partly_right: 'Partly right', weak: 'Weak' } as const

function endedLabel() {
  const { ended, reached, planned } = props.report
  if (ended === 'completed') return `Completed · ${reached} / ${planned} Questions`
  if (ended === 'abandoned') return `Abandoned (${reached}/${planned})`
  return `Ended early (${reached}/${planned})`
}
</script>

<template>
  <section class="report">
    <h1>Report</h1>
    <p class="muted">
      {{ endedLabel() }}
      <template v-if="audience"> · {{ AUDIENCES[audience].label }}</template>
      <template v-if="from?.kind === 'recap'"> · after studying (Recap on {{ day(from.createdAt) }})</template>
    </p>
    <p v-if="note" class="muted small">{{ note }}</p>

    <h2>Confidence map</h2>
    <ul class="map">
      <li v-for="t in report.topics" :key="t.name" class="map-card" :data-color="t.color">
        <strong>{{ t.name }}</strong>
        <span class="map-status">{{ COLOR_LABEL[t.color] }}</span>
        <span class="files">{{ t.files.join(', ') }}</span>
      </li>
    </ul>
    <p class="legend">
      <span v-for="(label, c) in COLOR_LABEL" :key="c" class="legend-item" :data-color="c">
        {{ label }}
      </span>
    </p>

    <h2>Study next</h2>
    <p v-if="!report.studyNext.length" class="muted">Nothing to study: every Topic you were asked about went well.</p>
    <ol v-else class="study">
      <li v-for="s in report.studyNext" :key="s.topic" :data-color="s.color">
        <strong>{{ s.topic }}</strong>
        <span class="map-status">{{ COLOR_LABEL[s.color] }}</span>
        <p v-if="s.advice">{{ s.advice.text }}</p>
        <span v-if="s.advice?.files" class="files">{{ s.advice.files.join(', ') }}</span>
        <button v-if="study" type="button" class="secondary small" @click="$emit('study', s.topic)">
          Study this Topic
        </button>
      </li>
    </ol>

    <h2>Questions</h2>
    <ol class="outcomes">
      <li v-for="o in report.outcomes" :key="o.questionId">
        <span class="topic">{{ o.topic }}</span>
        {{ o.question }}
        <span class="outcome" :data-color="o.skipped ? 'skipped' : o.verdict">
          {{ o.skipped ? 'Skipped' : o.verdict ? VERDICT_LABEL[o.verdict] : '' }}
        </span>
        <span v-if="o.hintUsed" class="muted small"> · Hint used</span>
      </li>
    </ol>
  </section>
</template>
