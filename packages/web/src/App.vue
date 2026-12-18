<script setup lang="ts">
import type { PageState } from '@codebroil/shared'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { fetchState, submitAnswer } from './api'
import CodeView from './CodeView.vue'
import StartScreen from './StartScreen.vue'

const VERDICT_LABEL = { good: 'Good', partly_right: 'Partly right', weak: 'Weak' } as const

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

async function submit() {
  const q = state.value.question
  if (!q || !draft.value.trim()) return
  sending.value = true
  try {
    await submitAnswer(q.id, draft.value)
    await refresh()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    sending.value = false
  }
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
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <StartScreen v-if="state.status === 'setup'" :state="state" @started="refresh" />

    <section v-else-if="state.status === 'idle'" class="empty">
      <h1>CodeBroil</h1>
      <p>Waiting for your agent to start…</p>
    </section>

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

        <form v-if="state.status === 'waiting_for_answer'" @submit.prevent="submit">
          <label for="answer">Your Answer</label>
          <textarea id="answer" v-model="draft" rows="10" placeholder="Explain it in your own words" />
          <button type="submit" :disabled="sending || !draft.trim()">Submit</button>
        </form>

        <template v-else>
          <h3>Your Answer</h3>
          <p class="answer">{{ state.answer }}</p>
          <p v-if="state.status === 'waiting_for_feedback'" class="muted">Your agent is grading…</p>
          <section v-if="state.feedback" class="feedback" :data-verdict="state.feedback.verdict">
            <h3>Verdict: {{ VERDICT_LABEL[state.feedback.verdict] }}</h3>
            <p>{{ state.feedback.text }}</p>
          </section>
        </template>
      </div>
    </div>
  </main>
</template>
