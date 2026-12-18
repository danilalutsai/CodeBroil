<script setup lang="ts">
import { buildReport, type PageState } from '@codebroil/shared'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { fetchState, requestEnd, requestHint, requestSkip, submitAnswer } from './api'
import CodeView from './CodeView.vue'
import FeedbackPanel from './FeedbackPanel.vue'
import ReportView from './ReportView.vue'
import StartScreen from './StartScreen.vue'
import ThemeSwitcher from './ThemeSwitcher.vue'

const state = ref<PageState>({ status: 'idle' })
const draft = ref('')
const sending = ref(false)
const error = ref('')

async function refresh() {
  try {
    state.value = await fetchState()
    error.value = ''
  } catch {
    error.value = 'Lost connection to CodeBroil. Is your agent still running?'
  }
}

// A new Question clears the previous draft.
watch(
  () => state.value.question?.id,
  () => {
    draft.value = ''
  },
)

/** Run a page action on the open Question, then refresh. */
async function act(action: (questionId: string) => Promise<void>) {
  const q = state.value.question
  if (!q) return
  sending.value = true
  try {
    await action(q.id)
    await refresh()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    sending.value = false
  }
}

const report = computed(() => buildReport(state.value))
// After the last Feedback, the user reads it first and opens the Report when ready.
const showReport = ref(false)
const reportVisible = computed(
  () =>
    state.value.status === 'ended' &&
    (showReport.value || state.value.ended === 'ended_early' || !state.value.feedback),
)

async function endEarly() {
  sending.value = true
  try {
    await requestEnd()
    await refresh()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    sending.value = false
  }
}

function submit() {
  if (draft.value.trim()) return act((id) => submitAnswer(id, draft.value))
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  refresh()
  timer = setInterval(refresh, 1000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <main>
    <ThemeSwitcher />
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <StartScreen v-if="state.status === 'setup'" :state="state" @started="refresh" />

    <section v-else-if="state.status === 'idle'" class="empty">
      <h1>CodeBroil</h1>
      <p>Waiting for your agent to start…</p>
    </section>

    <template v-else-if="reportVisible">
      <ReportView v-if="report" :report="report" :audience="state.interview?.audience" />
      <section v-else class="empty">
        <h1>No Report</h1>
        <p>No Question got an Answer or a Skip, so there is nothing to report.</p>
      </section>
    </template>

    <section v-else-if="!state.question" class="empty">
      <h1>CodeBroil</h1>
      <p>Your agent is writing the first Question…</p>
    </section>

    <div v-else class="split">
      <div class="left">
        <CodeView v-for="(e, i) in state.question.excerpts" :key="i" :excerpt="e" />
      </div>

      <div class="right">
        <p class="progress">
          Question {{ state.question.number }}
          <template v-if="state.interview"> / {{ state.interview.count }}</template>
          <span class="topic">{{ state.question.topic }}</span>
        </p>
        <h2>Question</h2>
        <p class="question">{{ state.question.text }}</p>

        <p v-if="state.question.hint" class="hint"><strong>Hint:</strong> {{ state.question.hint }}</p>
        <p v-else-if="state.question.hintRequested" class="muted">Your agent is writing a Hint…</p>

        <form v-if="state.status === 'waiting_for_answer'" @submit.prevent="submit">
          <label for="answer">Your Answer</label>
          <textarea id="answer" v-model="draft" rows="10" placeholder="Explain it in your own words" />
          <div class="actions">
            <button type="submit" :disabled="sending || !draft.trim()">Submit</button>
            <button
              type="button"
              class="secondary"
              :disabled="sending || state.question.hintRequested"
              @click="act(requestHint)"
            >
              Hint
            </button>
            <button type="button" class="secondary" :disabled="sending" @click="act(requestSkip)">
              Skip
            </button>
          </div>
        </form>

        <template v-else>
          <template v-if="!state.skipped">
            <h3>Your Answer</h3>
            <p class="answer">{{ state.answer }}</p>
          </template>
          <p v-if="state.status === 'waiting_for_feedback'" class="muted">
            {{ state.skipped ? 'Skipped. Your agent is writing a strong answer…' : 'Your agent is grading…' }}
          </p>
          <FeedbackPanel v-if="state.feedback" :feedback="state.feedback" />
        </template>

        <p v-if="state.status === 'ended'" class="next">
          <button type="button" @click="showReport = true">See your Report</button>
        </p>
        <p v-else class="next">
          <button type="button" class="secondary small" :disabled="sending" @click="endEarly">
            End early
          </button>
        </p>
      </div>
    </div>
  </main>
</template>
