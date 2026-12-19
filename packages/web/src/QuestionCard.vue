<script setup lang="ts">
import {
  formatPoints,
  notePending,
  outcomeOf,
  POINTS,
  pointsOf,
  type QuizQuestion,
} from '@codebroil/shared'
import { computed } from 'vue'

/** One Question: pick an option while it is open, see what was right once answered. */
const props = defineProps<{ question: QuizQuestion }>()
const choice = defineModel<number>()

const LETTERS = ['A', 'B', 'C', 'D']
const LABEL = { right: 'Right', wrong: 'Wrong', skipped: 'Skipped' } as const
const outcome = computed(() => outcomeOf(props.question))

function mark(i: number) {
  const q = props.question
  if (!q.answer) return choice.value === i ? 'picked' : undefined
  if (i === q.correct) return 'right'
  return i === q.answer.choice ? 'wrong' : 'other'
}
</script>

<template>
  <div>
    <h2 class="question">{{ question.text }}</h2>
    <div class="options" role="radiogroup" aria-label="Answers">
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

    <div v-if="outcome" class="outcome" :data-outcome="outcome" role="status">
      <p class="outcome-head">
        <strong>{{ LABEL[outcome] }}</strong>
        <span class="points-chip">{{ formatPoints(pointsOf(question)) }}</span>
      </p>
      <p>{{ question.explanation }}</p>
      <p v-if="question.answer?.note" class="note">
        <strong>Note</strong>
        <span v-if="question.noteGrade?.accepted && outcome === 'right'" class="points-chip" data-outcome="right">
          {{ formatPoints(POINTS.note) }}
        </span>
        <span v-else-if="!notePending(question)" class="points-chip">0</span>
        {{ question.answer.note }}
        <span class="muted">
          {{
            question.noteGrade?.comment ??
            (notePending(question) ? 'Your agent is checking it…' : 'Notes only count on right answers.')
          }}
        </span>
      </p>
    </div>
  </div>
</template>
