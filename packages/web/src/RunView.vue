<script setup lang="ts">
import { computed, ref } from 'vue'
import LearnView from './LearnView.vue'
import QuizView from './QuizView.vue'
import ResultView from './ResultView.vue'
import type { Source } from './source'

const props = defineProps<{ source: Source }>()
const { state } = props.source

// After the last answer the user reads its explanation first. A reload goes straight to the result.
const showResult = ref(state.value.status === 'ended')
const over = computed(
  () => state.value.status === 'ended' && (showResult.value || state.value.ended === 'ended_early'),
)
</script>

<template>
  <LearnView v-if="state.run?.mode === 'learn'" :source="source" />
  <ResultView v-else-if="over" :state="state" :source="source" />
  <QuizView v-else :source="source" @result="showResult = true" />
</template>
