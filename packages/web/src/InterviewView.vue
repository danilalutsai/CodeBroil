<script setup lang="ts">
import { AUDIENCES, buildReport } from '@codebroil/shared'
import { computed, ref } from 'vue'
import CodeView from './CodeView.vue'
import CopiedPrompt from './CopiedPrompt.vue'
import FeedbackPanel from './FeedbackPanel.vue'
import { useNextStep } from './next-step'
import RecapView from './RecapView.vue'
import ReportView from './ReportView.vue'
import StartScreen from './StartScreen.vue'
import type { InterviewSource } from './source'

const props = defineProps<{ source: InterviewSource }>()
const { state, draft, busy } = props.source

const report = computed(() => buildReport(state.value))
const { prompt, copied, go } = useNextStep()
/** After a Recap or a Report: offer the next session, live or as a prompt to copy. */
const offerNext = computed(() => !props.source.readonly && state.value.followUp !== undefined)
// After the last Feedback, the user reads it first and opens the Report when ready.
const showReport = ref(false)
const reportVisible = computed(
  () =>
    state.value.status === 'ended' &&
    (showReport.value ||
      props.source.readonly ||
      state.value.ended === 'ended_early' ||
      !state.value.feedback),
)
</script>

<template>
  <div class="interview">
    <StartScreen
      v-if="state.status === 'setup'"
      :state="state"
      :busy="busy || source.readonly"
      @start="source.start"
    />

    <section v-else-if="state.status === 'idle'" class="empty">
      <h1>CodeBroil</h1>
      <p>Waiting for your agent to start…</p>
    </section>

    <RecapView
      v-else-if="state.recap"
      :parts="state.recap"
      :audience="state.interview && AUDIENCES[state.interview.audience].label"
      :from="state.from"
      :note="state.note"
    >
      <p v-if="offerNext" class="next-step">
        <button type="button" @click="go(state, { action: 'interview' }, state.recordId)">
          Interview me on this
        </button>
      </p>
      <CopiedPrompt :prompt="prompt" :copied="copied" />
    </RecapView>

    <section v-else-if="state.status === 'waiting_for_recap'" class="empty">
      <h1>Recap</h1>
      <p>Your agent is writing the Recap…</p>
    </section>

    <template v-else-if="reportVisible">
      <template v-if="report">
        <ReportView
          :report="report"
          :audience="state.interview?.audience"
          :from="state.from"
          :note="state.note"
          :study="offerNext"
          @study="(topic) => go(state, { action: 'study', topic }, state.recordId)"
        />
        <CopiedPrompt :prompt="prompt" :copied="copied" />
      </template>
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

        <form v-if="state.status === 'waiting_for_answer'" @submit.prevent="source.answer">
          <label for="answer">Your Answer</label>
          <textarea id="answer" v-model="draft"
            :readonly="source.readonly" rows="10" placeholder="Explain it in your own words" />
          <div class="actions">
            <button type="submit" :disabled="busy || source.readonly || !draft.trim()">Submit</button>
            <button
              type="button"
              class="secondary"
              :disabled="busy || source.readonly || state.question.hintRequested"
              @click="source.hint"
            >
              Hint
            </button>
            <button type="button" class="secondary" :disabled="busy || source.readonly"
              @click="source.skip">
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
          <FeedbackPanel
            v-if="state.feedback"
            :feedback="state.feedback"
            :reveal="source.readonly"
          />
        </template>

        <p v-if="state.status === 'ended'" class="next">
          <button type="button" @click="showReport = true">See your Report</button>
        </p>
        <p v-else class="next">
          <button type="button" class="secondary small" :disabled="busy || source.readonly" @click="source.end">
            End early
          </button>
        </p>
      </div>
    </div>
  </div>
</template>
