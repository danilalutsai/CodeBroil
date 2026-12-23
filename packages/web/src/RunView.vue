<script setup lang="ts">
import { computed, provide, ref } from 'vue';
import CopyButton from './CopyButton.vue';
import ExitButton from './ExitButton.vue';
import HomeScreen from './HomeScreen.vue';
import LearnView from './LearnView.vue';
import QuizView from './QuizView.vue';
import ResultView from './ResultView.vue';
import { READ_FILE, type Source, WAKE_PROMPT } from './source';

const props = defineProps<{ source: Source }>();
const { state, busy } = props.source;

// Several Questions or Steps show the same file: read it once per run.
const files = new Map<string, ReturnType<Source['file']>>();
provide(READ_FILE, (path) => {
  const known = files.get(path) ?? props.source.file(path);
  files.set(path, known);
  return known;
});

// After the last answer the user reads its explanation first. A reload goes straight to the result.
const showResult = ref(state.value.status === 'ended');
const over = computed(
  () => state.value.status === 'ended' && (showResult.value || state.value.ended === 'ended_early'),
);
</script>

<template>
  <ExitButton :source="source" />
  <div v-if="state.unheard" class="prompt" role="status">
    <p>Nothing happening? Your agent may have stopped waiting. Paste this to it:</p>
    <div class="prompt-row">
      <pre>{{ WAKE_PROMPT }}</pre>
      <CopyButton :text="WAKE_PROMPT" />
    </div>
  </div>
  <LearnView v-if="state.run?.mode === 'learn'" :source="source" />
  <ResultView v-else-if="over" :state="state" :source="source">
    <HomeScreen
      v-if="source.start"
      again
      :preselect="
        state.run && { audience: state.run.audience, scope: state.run.scope.paths.join(', ') }
      "
      :busy="busy"
      @start="source.start"
    />
  </ResultView>
  <QuizView v-else :source="source" @result="showResult = true" />
  <p v-if="state.run?.mode === 'learn' ? state.status === 'ended' : over && !source.start" class="center">
    <button type="button" class="secondary" :disabled="busy" @click="source.exit">
      Back to main page
    </button>
  </p>
</template>
