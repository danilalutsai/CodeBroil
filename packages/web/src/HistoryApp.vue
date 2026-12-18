<script setup lang="ts">
import { AUDIENCES, type InterviewRecord, type RecordSummary } from '@codebroil/shared'
import { computed, onMounted, ref } from 'vue'
import { fetchHistory, fetchRecord } from './api'
import RecordView from './RecordView.vue'
import ThemeSwitcher from './ThemeSwitcher.vue'

const records = ref<RecordSummary[]>()
const selected = ref<InterviewRecord>()
const error = ref('')

const STATUS = {
  completed: 'Completed',
  ended_early: 'Ended early',
  abandoned: 'Abandoned',
  in_progress: 'In progress',
} as const

/** Newest Project first, newest record first inside it. */
const byProject = computed(() => {
  const groups = new Map<string, RecordSummary[]>()
  for (const r of records.value ?? []) groups.set(r.project, [...(groups.get(r.project) ?? []), r])
  return [...groups.entries()]
})

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

async function open(ref: string) {
  try {
    selected.value = await fetchRecord(ref)
    window.scrollTo(0, 0)
  } catch (e) {
    error.value = (e as Error).message
  }
}

onMounted(async () => {
  try {
    records.value = await fetchHistory()
  } catch (e) {
    error.value = (e as Error).message
  }
})
</script>

<template>
  <main>
    <ThemeSwitcher />
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <template v-if="selected">
      <button type="button" class="secondary small back" @click="selected = undefined">
        ← All Interviews
      </button>
      <RecordView :record="selected" />
    </template>

    <section v-else class="history">
      <h1>Your Interviews</h1>
      <p v-if="records && !records.length" class="muted">
        No Interviews yet. Ask your agent: “Use CodeBroil to interview me on this code.”
      </p>
      <section v-for="[project, list] in byProject" :key="project" class="history-project">
        <h2>{{ project }}</h2>
        <ul>
          <li v-for="r in list" :key="r.ref">
            <button type="button" class="history-row" @click="open(r.ref)">
              <span class="history-when">{{ when(r.createdAt) }}</span>
              <span>{{ r.audience ? AUDIENCES[r.audience].label : 'Not started' }}</span>
              <span v-if="r.kind === 'recap'" class="muted">Recap</span>
              <span v-else class="muted">{{ r.reached }}<template v-if="r.count"> / {{ r.count }}</template> Questions</span>
              <span class="status" :data-status="r.status">{{ STATUS[r.status] }}</span>
            </button>
          </li>
        </ul>
      </section>
    </section>
  </main>
</template>
