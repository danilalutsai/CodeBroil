<script setup lang="ts">
import { NOTE_MAX_CHARS } from '@codebroil/shared'
import { computed, ref, watch } from 'vue'
import CodeView from './CodeView.vue'
import QuestionCard from './QuestionCard.vue'
import ScoreScale from './ScoreScale.vue'
import type { Source } from './source'

const props = defineProps<{ source: Source }>()
const emit = defineEmits<{ result: [] }>()
const { state, busy } = props.source

const choice = ref<number>()
const note = ref('')
const noting = ref(false)
/** The Question just answered stays on screen until the user moves on. */
const reviewing = ref<string>()

const question = computed(() =>
  state.value.questions.find((q) => (reviewing.value ? q.id === reviewing.value : !q.answer)),
)
const number = computed(() =>
  question.value ? state.value.questions.indexOf(question.value) + 1 : 0,
)
const last = computed(() => state.value.status === 'ended')

watch(
  () => question.value?.id,
  () => {
    choice.value = undefined
    note.value = ''
    noting.value = false
  },
)

async function answer(picked?: number) {
  const q = question.value
  if (!q) return
  const text = note.value.trim()
  reviewing.value = q.id
  await props.source.answer({
    questionId: q.id,
    ...(picked !== undefined && { choice: picked }),
    ...(picked !== undefined && text && { note: text }),
  })
}

function forward() {
  reviewing.value = undefined
  if (last.value) emit('result')
  else window.scrollTo({ top: 0 })
}
</script>

<template>
  <section class="quiz">
    <ScoreScale :state="state" />

    <div v-if="!question" class="empty">
      <span class="pulse" aria-hidden="true" />
      <p>{{ state.questions.length ? 'Writing the next question…' : 'Reading your code…' }}</p>
      <p class="muted small">{{ state.run?.scope.label }}</p>
    </div>

    <div v-else class="split">
      <CodeView :key="question.id" :excerpt="question.excerpt" />
      <div>
        <p class="crumb">
          {{ number }} / {{ state.run?.count }} <span class="tag">{{ question.topic }}</span>
        </p>
        <QuestionCard v-model="choice" :question="question" />

        <div v-if="question.answer" class="actions">
          <button type="button" class="primary" @click="forward">
            {{ last ? 'See result' : 'Next' }}
          </button>
        </div>
        <template v-else>
          <div v-if="source.notes">
            <button v-if="!noting" type="button" class="quiet" @click="noting = true">
              + Note (+0.25)
            </button>
            <template v-else>
              <label for="note" class="small muted">Add what your answer leaves out</label>
              <textarea id="note" v-model="note" rows="2" :maxlength="NOTE_MAX_CHARS" />
            </template>
          </div>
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
            <button type="button" class="quiet end" :disabled="busy" @click="source.end">End quiz</button>
          </div>
        </template>
        <p class="legend">Right +1 · Wrong −0.5 · Skip 0<template v-if="source.notes"> · Note +0.25</template></p>
      </div>
    </div>
  </section>
</template>
