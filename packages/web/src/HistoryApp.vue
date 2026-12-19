<script setup lang="ts">
import { AUDIENCES, formatPoints, type RecordSummary, type RunRecord } from '@codebroil/shared'
import { computed, onMounted, ref } from 'vue'
import { fetchHistory, fetchRecord } from './api'
import { vRise } from './motion'
import RecordView from './RecordView.vue'
import ThemeSwitcher from './ThemeSwitcher.vue'

const records = ref<RecordSummary[]>()
const selected = ref<RunRecord>()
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
        ← All
      </button>
      <RecordView :record="selected" />
    </template>

    <section v-else v-rise class="history">
      <h1>History</h1>
      <p v-if="records && !records.length" class="muted">
        Nothing yet. Tell your agent: “Use CodeBroil.”
      </p>
      <section v-for="[project, list] in byProject" :key="project" class="history-project">
        <h2>{{ project }}</h2>
        <ul>
          <li v-for="r in list" :key="r.ref">
            <button type="button" class="history-row" @click="open(r.ref)">
              <span class="history-when">{{ when(r.createdAt) }}</span>
              <span class="history-what">
                <strong>{{ r.run.mode === 'learn' ? 'Learn' : 'Interview' }}</strong>
                <span class="muted">{{ AUDIENCES[r.run.audience].label }} · {{ r.run.scope.label }}</span>
              </span>
              <span>{{
                r.run.mode === 'learn'
                  ? `${r.reached} steps`
                  : `${formatPoints(r.points, false)} / ${r.run.count} pts`
              }}</span>
              <span class="status" :data-status="r.status">{{ STATUS[r.status] }}</span>
            </button>
          </li>
        </ul>
      </section>
    </section>
  </main>
</template>
