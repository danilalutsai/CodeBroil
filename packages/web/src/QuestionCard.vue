<script setup lang="ts">
import { formatPoints, outcomeOf, pointsOf, type QuizQuestion } from '@codebroil/shared';
import { computed, nextTick, ref, watch } from 'vue';
import { open, react, vRise } from './motion';

/** One Question: pick an option while it is open, see what was right once answered. */
const props = defineProps<{ question: QuizQuestion }>();
const choice = defineModel<number>();

const LETTERS = ['A', 'B', 'C', 'D'];
const LABEL = { right: 'Right', wrong: 'Wrong', skipped: 'Skipped' } as const;
const outcome = computed(() => outcomeOf(props.question));

// Only for an answer given now, not when an old one is shown again.
const options = ref<HTMLElement>();
const panel = ref<HTMLElement>();
watch(outcome, async (o) => {
  const picked = props.question.answer?.choice;
  if (!o || picked === undefined) return;
  await nextTick();
  const all = options.value?.children;
  const el = all?.[picked];
  if (el) react(el, o === 'right', all?.[props.question.correct ?? -1]);
  if (panel.value) open(panel.value);
});

function mark(i: number) {
  const q = props.question;
  if (!q.answer) return choice.value === i ? 'picked' : undefined;
  if (i === q.correct) return 'right';
  return i === q.answer.choice ? 'wrong' : 'other';
}
</script>

<template>
  <div>
    <h2 class="question">{{ question.text }}</h2>
    <div ref="options" v-rise:right.children class="options" role="radiogroup" aria-label="Answers">
      <button
        v-for="(o, i) in question.options"
        :key="i"
        type="button"
        role="radio"
        class="option"
        :aria-checked="(question.answer ? question.answer.choice : choice) === i"
        :disabled="Boolean(question.answer)"
        :data-mark="mark(i)"
        @click="choice = i"
      >
        <span class="letter">{{ mark(i) === 'right' ? '✓' : mark(i) === 'wrong' ? '✕' : LETTERS[i] }}</span>
        <span>{{ o }}</span>
      </button>
    </div>

    <p v-if="question.hinted && question.hint" v-rise class="hint-box" role="note">
      <strong>Hint</strong> {{ question.hint }}
    </p>

    <div v-if="outcome" ref="panel" class="outcome" :data-outcome="outcome" role="status">
      <p class="outcome-head">
        <strong>{{ LABEL[outcome] }}</strong>
        <span class="points-chip">{{ formatPoints(pointsOf(question)) }}</span>
      </p>
      <p>{{ question.explanation }}</p>
    </div>
  </div>
</template>
