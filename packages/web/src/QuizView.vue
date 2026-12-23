<script setup lang="ts">
import { formatPoints, HINT_COST, KINDS } from '@codebroil/shared';
import { computed, nextTick, ref, watch } from 'vue';
import CodeView from './CodeView.vue';
import { vRise } from './motion';
import QuestionCard from './QuestionCard.vue';
import ScoreScale from './ScoreScale.vue';
import type { Source } from './source';
import WaitingNote from './WaitingNote.vue';

const props = defineProps<{ source: Source }>();
const emit = defineEmits<{ result: [] }>();
const { state, busy } = props.source;

const choice = ref<number>();
/** The Question just answered stays on screen until the user moves on. */
const reviewing = ref<string>();

const question = computed(() =>
  state.value.questions.find((q) => (reviewing.value ? q.id === reviewing.value : !q.answer)),
);
const number = computed(() =>
  question.value ? state.value.questions.indexOf(question.value) + 1 : 0,
);
const last = computed(() => state.value.status === 'ended');

watch(
  () => question.value?.id,
  () => {
    choice.value = undefined;
  },
);

async function answer(picked?: number) {
  const q = question.value;
  if (!q) return;
  reviewing.value = q.id;
  await props.source.answer({
    questionId: q.id,
    ...(picked !== undefined && { choice: picked }),
  });
}

const root = ref<HTMLElement>();

/**
 * The next screen takes this one's place. The view stays where it is, unless the top of the
 * run (Exit and the scales) is scrolled out above: then it goes back there, and no further,
 * since on the website the run sits below the intro.
 */
async function forward() {
  const run = root.value?.parentElement;
  reviewing.value = undefined;
  if (last.value) emit('result');
  if (!run || (root.value?.getBoundingClientRect().top ?? 0) >= 0) return;
  const top = run.getBoundingClientRect().top + window.scrollY;
  await nextTick();
  window.scrollTo({ top, behavior: 'smooth' });
}
</script>

<template>
  <section ref="root" class="quiz">
    <ScoreScale :state="state" />

    <div v-if="!question" class="empty">
      <span class="pulse" aria-hidden="true" />
      <p>{{ state.questions.length ? 'Writing the next question…' : 'Reading your code…' }}</p>
      <p class="muted small">{{ state.run?.scope.label }}</p>
      <WaitingNote v-if="!state.questions.length" :waiting="state.waiting" />
    </div>

    <div v-else class="split">
      <CodeView :key="question.id" v-rise:left :excerpt="question.excerpt" :more="question.more" />
      <div>
        <p class="crumb">
          {{ number }} / {{ state.run?.count }} <span v-if="question.kind" class="tag">{{ KINDS[question.kind] }}</span>
          <span class="tag plain">{{ question.topic }}</span>
        </p>
        <QuestionCard :key="question.id" v-model="choice" :question="question" />

        <div v-if="question.answer" class="actions">
          <button type="button" class="primary" @click="forward">
            {{ last ? 'See result' : 'Next' }}
          </button>
        </div>
        <template v-else>
          <div class="actions">
            <button
              type="button"
              class="primary"
              :disabled="busy || choice === undefined"
              @click="answer(choice)"
            >
              Answer
            </button>
            <button type="button" class="secondary" :disabled="busy" @click="answer()">Skip</button>
            <button
              v-if="!question.hinted"
              type="button"
              class="secondary"
              :disabled="busy"
              @click="source.hint(question.id)"
            >
              Hint {{ formatPoints(-HINT_COST) }}
            </button>
            <button type="button" class="quiet end" :disabled="busy" @click="source.end">End quiz</button>
          </div>
        </template>
        <p class="legend">Right +1 · Wrong −0.5 · Skip 0 · Hint {{ formatPoints(-HINT_COST) }}</p>
      </div>
    </div>
  </section>
</template>
