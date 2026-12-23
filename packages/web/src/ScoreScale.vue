<script setup lang="ts">
import { formatPoints, GRADES, outcomeOf, type PageState, scoreOf } from '@codebroil/shared';
import { computed } from 'vue';
import { useCounter } from './motion';

const props = defineProps<{ state: PageState }>();

const score = computed(() => scoreOf(props.state));
const points = useCounter(() => score.value.points);
const bands = GRADES.map((g, i) => ({ ...g, width: (GRADES[i + 1]?.from ?? 1) - g.from }));
const total = computed(() => props.state.run?.count ?? 0);
const segments = computed(() =>
  Array.from({ length: total.value }, (_, i) => {
    const q = props.state.questions[i];
    return (q && outcomeOf(q)) ?? 'open';
  }),
);
</script>

<template>
  <div class="scales">
    <div
      class="scale"
      role="meter"
      aria-label="Grade"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round(score.ratio * 100)"
      :aria-valuetext="`${score.grade}, ${formatPoints(score.points, false)} of ${score.outOf} points`"
    >
      <p class="scale-head">
        <span>{{ score.grade }}</span>
        <strong class="points">{{ formatPoints(points, false) }}<small> / {{ score.outOf }} pts</small></strong>
      </p>
      <div class="track">
        <span v-for="b in bands" :key="b.label" class="band" :style="{ flexGrow: b.width }" />
        <span class="fill" :style="{ width: `${score.ratio * 100}%` }" />
        <span class="marker" :style="{ left: `${score.ratio * 100}%` }" />
      </div>
      <div class="band-labels" aria-hidden="true">
        <span
          v-for="b in bands"
          :key="b.label"
          :style="{ flexGrow: b.width }"
          :class="{ on: score.grade === b.label }"
          :title="b.label"
        >{{ Math.round(b.from * 100) }}%</span>
      </div>
    </div>

    <div
      class="scale"
      role="progressbar"
      aria-label="Progress"
      aria-valuemin="0"
      :aria-valuemax="total"
      :aria-valuenow="score.answered"
    >
      <p class="scale-head">
        <span>Progress</span>
        <strong>{{ score.answered }}<small> / {{ total }}</small></strong>
      </p>
      <div class="track segments">
        <span v-for="(s, i) in segments" :key="i" class="segment" :data-outcome="s" />
      </div>
      <p class="tally" aria-hidden="true">
        <span data-outcome="right">✓ {{ score.right }}</span>
        <span data-outcome="wrong">✕ {{ score.wrong }}</span>
        <span data-outcome="skipped">– {{ score.skipped }}</span>
      </p>
    </div>
  </div>
</template>
