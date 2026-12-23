<script setup lang="ts">
import {
  AUDIENCES,
  FOCUSES,
  formatPoints,
  type RecordSummary,
  type RunRecord,
  scoreOf,
  stateFromEvents,
} from '@codebroil/shared';
import { computed, onMounted, provide, ref, shallowRef } from 'vue';
import { type HistoryStore, LIVE_HISTORY } from './api';
import ExitButton from './ExitButton.vue';
import { vRise } from './motion';
import QuizView from './QuizView.vue';
import RecordView from './RecordView.vue';
import ResultView from './ResultView.vue';
import { canRetake, useRetake } from './retake';
import { READ_FILE, type Source } from './source';

/**
 * Past runs: read a lesson again, or retake a quiz. `closable`: inside the main page.
 * `store`: where the runs come from; the local server unless given (the website gives samples).
 */
const props = withDefaults(defineProps<{ closable?: boolean; store?: HistoryStore }>(), {
  store: () => LIVE_HISTORY,
});
defineEmits<{ close: [] }>();

const records = ref<RecordSummary[]>();
const selected = shallowRef<RunRecord>();
const selectedRef = ref('');

// Whole files, read now, for runs of the Project the agent works in; the excerpt for the rest.
const files = new Map<string, Promise<string[] | undefined>>();
provide(READ_FILE, (path) => {
  const key = `${selectedRef.value}\n${path}`;
  const known = files.get(key) ?? props.store.file(path, selectedRef.value).catch(() => undefined);
  files.set(key, known);
  return known;
});
const error = ref('');

const STATUS = {
  completed: 'Completed',
  ended_early: 'Ended early',
  abandoned: 'Abandoned',
  in_progress: 'In progress',
} as const;

/** Newest Project first, newest record first inside it. */
const byProject = computed(() => {
  const groups = new Map<string, RecordSummary[]>();
  for (const r of records.value ?? []) groups.set(r.project, [...(groups.get(r.project) ?? []), r]);
  return [...groups.entries()];
});

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

async function open(ref: string) {
  try {
    selected.value = await props.store.record(ref);
    selectedRef.value = ref;
    window.scrollTo(0, 0);
  } catch (e) {
    error.value = (e as Error).message;
  }
}

// A retake runs in the page alone; its result shows after the last explanation, as in a quiz.
const retake = shallowRef<Source>();
const showResult = ref(false);
const before = computed(() => selected.value && scoreOf(stateFromEvents(selected.value.events)));
function startRetake() {
  if (!selected.value) return;
  showResult.value = false;
  retake.value = useRetake(selected.value, () => {
    retake.value = undefined;
  });
  window.scrollTo(0, 0);
}
const over = computed(() => {
  const s = retake.value?.state.value;
  return s?.status === 'ended' && (showResult.value || s.ended === 'ended_early');
});

onMounted(async () => {
  try {
    records.value = await props.store.list();
  } catch (e) {
    error.value = (e as Error).message;
  }
});
</script>

<template>
  <p v-if="error" class="error" role="alert">{{ error }}</p>

  <template v-if="retake">
    <ExitButton :source="retake" />
    <ResultView v-if="over" :state="retake.state.value" :before="before?.points">
      <p class="center actions">
        <button type="button" class="primary" @click="startRetake">Retake again</button>
        <button type="button" class="secondary" @click="retake = undefined">Back to History</button>
      </p>
    </ResultView>
    <QuizView v-else :source="retake" @result="showResult = true" />
  </template>

  <template v-else-if="selected">
    <p class="actions record-actions">
      <button type="button" class="secondary small" @click="selected = undefined">← All</button>
      <button v-if="canRetake(selected)" type="button" class="primary" @click="startRetake">
        Retake this quiz
      </button>
    </p>
    <RecordView :record="selected" :sample="store.sample" />
  </template>

  <section v-else v-rise class="history">
    <button v-if="closable" type="button" class="secondary small back" @click="$emit('close')">
      ← Back
    </button>
    <h1>History</h1>
    <slot />
    <p class="muted">Read a lesson again, or retake a quiz to check you still know it.</p>
    <p v-if="records && !records.length" class="muted">
      Nothing yet. Every quiz and lesson shows up here, finished or not.
    </p>
    <section v-for="[project, list] in byProject" :key="project" class="history-project">
      <h2>{{ project }}</h2>
      <ul>
        <li v-for="r in list" :key="r.ref">
          <button type="button" class="history-row" @click="open(r.ref)">
            <span class="history-when">{{ when(r.createdAt) }}</span>
            <span class="history-what">
              <strong>{{ r.run.mode === 'learn' ? 'Learn' : 'Interview' }}</strong>
              <span class="muted"
                >{{ FOCUSES[r.run.focus ?? 'architecture'].label }} ·
                {{ AUDIENCES[r.run.audience].label }} · {{ r.run.scope.label }}</span
              >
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
</template>
