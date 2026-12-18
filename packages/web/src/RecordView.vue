<script setup lang="ts">
import {
  AUDIENCES,
  buildReport,
  type InterviewRecord,
  questionsFromEvents,
  stateFromEvents,
} from '@codebroil/shared'
import { computed } from 'vue'
import CodeView from './CodeView.vue'
import CopiedPrompt from './CopiedPrompt.vue'
import FeedbackPanel from './FeedbackPanel.vue'
import { useNextStep } from './next-step'
import RecapView from './RecapView.vue'
import ReportView from './ReportView.vue'

const props = defineProps<{ record: InterviewRecord }>()

const state = computed(() => stateFromEvents(props.record.events))
const report = computed(() => buildReport(state.value, props.record.status === 'abandoned'))
const questions = computed(() => questionsFromEvents(props.record.events))
// In the history the agent is not waiting: the next step is always a prompt to copy.
const { prompt, copied, go } = useNextStep()
</script>

<template>
  <div class="record">
    <RecapView
      v-if="state.recap"
      :parts="state.recap"
      :audience="state.interview && AUDIENCES[state.interview.audience].label"
      :from="state.from"
      :note="state.note"
    >
      <p class="next-step">
        <button type="button" @click="go(state, { action: 'interview' }, record.id)">
          Interview me on this
        </button>
      </p>
      <CopiedPrompt :prompt="prompt" :copied="copied" />
    </RecapView>
    <section v-else-if="record.kind === 'recap'">
      <h1>Recap</h1>
      <p class="muted">The agent never sent this Recap.</p>
    </section>
    <template v-else-if="report">
      <ReportView
        :report="report"
        :audience="state.interview?.audience"
        :from="state.from"
        :note="state.note"
        :study="record.status !== 'abandoned'"
        @study="(topic) => go(state, { action: 'study', topic }, record.id)"
      />
      <CopiedPrompt :prompt="prompt" :copied="copied" />
    </template>
    <section v-else>
      <h1>No Report</h1>
      <p class="muted">No Question got an Answer or a Skip in this Interview.</p>
    </section>

    <h2 v-if="questions.length">Answers and Feedback</h2>
    <article v-for="q in questions" :key="q.id" class="past-question">
      <p class="progress">
        Question {{ q.number }} <span class="topic">{{ q.topic }}</span>
      </p>
      <h3>{{ q.text }}</h3>
      <div class="split">
        <div class="left">
          <CodeView v-for="(e, i) in q.excerpts" :key="i" :excerpt="e" />
        </div>
        <div class="right">
          <p v-if="q.hint" class="hint"><strong>Hint:</strong> {{ q.hint }}</p>
          <template v-if="q.answer">
            <h4>Your Answer</h4>
            <p class="answer">{{ q.answer }}</p>
          </template>
          <p v-else-if="!q.skipped" class="muted">Not answered.</p>
          <FeedbackPanel v-if="q.feedback" :feedback="q.feedback" />
        </div>
      </div>
    </article>
  </div>
</template>
