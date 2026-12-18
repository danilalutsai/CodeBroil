<script setup lang="ts">
import {
  AUDIENCES,
  type Audience,
  DEFAULT_QUESTION_COUNT,
  type PageState,
  QUESTION_COUNTS,
  type QuestionCount,
} from '@codebroil/shared'
import { ref, watch } from 'vue'
import { submitStart } from './api'

const props = defineProps<{ state: PageState }>()
const emit = defineEmits<{ started: [] }>()

// Rising technical depth first; Recruiter is a different style, shown apart.
const DEPTH: Audience[] = ['non_developer', 'junior_dev', 'mid_level_dev', 'senior_dev']

const audience = ref<Audience | undefined>(props.state.preselectedAudience)
const count = ref<QuestionCount>(DEFAULT_QUESTION_COUNT)
const sending = ref(false)
const error = ref('')

// The agent may preselect after the page has loaded; never override the user's own pick.
watch(
  () => props.state.preselectedAudience,
  (pre) => {
    if (pre && !audience.value) audience.value = pre
  },
)

async function start() {
  if (!audience.value || !props.state.topics) return
  sending.value = true
  error.value = ''
  try {
    await submitStart({ audience: audience.value, count: count.value })
    emit('started')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <section class="start">
    <h1>Interview</h1>

    <div class="start-grid">
      <fieldset>
        <legend>Who's asking?</legend>
        <label v-for="a in DEPTH" :key="a" class="choice" :class="{ picked: audience === a }">
          <input v-model="audience" type="radio" name="audience" :value="a" />
          <strong>{{ AUDIENCES[a].label }}</strong>
          <span class="example">“{{ AUDIENCES[a].example }}”</span>
        </label>
        <p class="divider">A different style</p>
        <label class="choice" :class="{ picked: audience === 'recruiter' }">
          <input v-model="audience" type="radio" name="audience" value="recruiter" />
          <strong>{{ AUDIENCES.recruiter.label }}</strong>
          <span class="example">“{{ AUDIENCES.recruiter.example }}”</span>
        </label>
      </fieldset>

      <div>
        <fieldset>
          <legend>How many Questions?</legend>
          <div class="counts">
            <label v-for="n in QUESTION_COUNTS" :key="n" class="count" :class="{ picked: count === n }">
              <input v-model="count" type="radio" name="count" :value="n" />
              {{ n }}
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend>Topics</legend>
          <p v-if="!state.topics" class="muted" aria-live="polite">Preparing Topics…</p>
          <template v-else>
            <p v-if="state.focus" class="muted">Focus: {{ state.focus }}</p>
            <ul class="topics">
              <li v-for="t in state.topics" :key="t.name">
                <strong>{{ t.name }}</strong>
                <span class="files">{{ t.files.join(', ') }}</span>
              </li>
            </ul>
            <p class="muted small">Wrong topics? Tell your agent.</p>
          </template>
        </fieldset>

        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button type="button" :disabled="!audience || !state.topics || sending" @click="start">
          Start
        </button>
        <p v-if="!audience" class="muted small">Pick who's asking to start.</p>
      </div>
    </div>
  </section>
</template>
