<script setup lang="ts">
import {
  AUDIENCES,
  FOCUSES,
  formatPoints,
  HINT_COST,
  missed,
  outcomeOf,
  type PageState,
  pointsOf,
  scoreOf,
} from '@codebroil/shared';
import { computed, onMounted, ref } from 'vue';
import CodeView from './CodeView.vue';
import { celebrate, useCounter } from './motion';
import NextRun from './NextRun.vue';
import QuestionCard from './QuestionCard.vue';
import ScoreScale from './ScoreScale.vue';
import type { Source } from './source';

/** `before`: a retake, with the points of the first time. */
const props = defineProps<{
  state: PageState;
  source?: Source;
  recordId?: string;
  before?: number;
}>();
const score = computed(() => scoreOf(props.state));
const points = useCounter(() => score.value.points, 0);
const head = ref<HTMLElement>();
onMounted(() => head.value && celebrate(head.value, score.value.ratio >= 0.7));
const answered = computed(() => props.state.questions.filter((q) => q.answer));
</script>

<template>
  <section class="result">
    <header ref="head" class="result-head">
      <h1>{{ score.grade }}</h1>
      <p class="big-points">{{ formatPoints(points, false) }}<small> / {{ score.outOf }}</small></p>
      <p v-if="state.run" class="muted">
        {{ FOCUSES[state.run.focus ?? 'architecture'].label }} ·
        {{ AUDIENCES[state.run.audience].label }} · {{ state.run.scope.label }}
        <template v-if="state.ended === 'ended_early'"> · Ended early</template>
      </p>
      <p v-if="before !== undefined" class="muted">
        Last time: {{ formatPoints(before, false) }} / {{ score.outOf }}
      </p>
      <p class="breakdown">
        <span data-outcome="right">✓ {{ score.right }} right ({{ formatPoints(score.right) }})</span>
        <span data-outcome="wrong">✕ {{ score.wrong }} wrong ({{ formatPoints(score.wrong * -0.5) }})</span>
        <span data-outcome="skipped">– {{ score.skipped }} skipped</span>
        <span v-if="score.hinted">{{ score.hinted }} {{ score.hinted === 1 ? 'hint' : 'hints' }} ({{ formatPoints(score.hinted * -HINT_COST) }})</span>
      </p>
    </header>
    <ScoreScale :state="state" />

    <div v-if="before === undefined && (source || recordId || state.recordId) && missed(state).length" class="cta">
      <NextRun
        mode="learn"
        label="Learn what I missed"
        :record-id="recordId ?? state.recordId"
        :source="source"
      />
    </div>

    <slot />

    <h2 v-if="answered.length">Answers</h2>
    <details v-for="(q, i) in answered" :key="q.id" class="past">
      <summary>
        <span class="dot" :data-outcome="outcomeOf(q)" />
        <span class="past-text">{{ i + 1 }}. {{ q.text }}</span>
        <span class="points-chip" :data-outcome="outcomeOf(q)">{{ formatPoints(pointsOf(q)) }}</span>
      </summary>
      <div class="split">
        <CodeView :excerpt="q.excerpt" :more="q.more" />
        <QuestionCard :question="q" />
      </div>
    </details>
  </section>
</template>
