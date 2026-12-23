<script setup lang="ts">
import { ref } from 'vue';
import HistoryView from './HistoryView.vue';
import HomeScreen from './HomeScreen.vue';
import { leaveAsked } from './leave';
import RunView from './RunView.vue';
import { useLiveSource } from './source';
import TopBar from './TopBar.vue';

const source = useLiveSource();
const { state, error, busy } = source;
const history = ref(false);
/** The name at the top: the main screen, from anywhere. A half-done quiz asks first. */
function home() {
  history.value = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  const s = state.value;
  if (s.status === 'home') return;
  if (s.status === 'active' && s.questions.some((q) => q.answer)) {
    leaveAsked.value = true;
    return;
  }
  source.exit();
}
function openHistory() {
  history.value = true;
  window.scrollTo(0, 0);
}
</script>

<template>
  <main>
    <TopBar :brand="history || state.status !== 'home'" @home="home">
      <button
        v-if="!history && state.status !== 'active'"
        type="button"
        class="quiet"
        @click="openHistory"
      >
        History
      </button>
    </TopBar>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <HistoryView v-if="history" closable @close="history = false" />
    <HomeScreen
      v-else-if="state.status === 'home'"
      :preselect="state.preselect"
      :busy="busy"
      @start="source.start"
    />
    <RunView v-else :key="state.recordId" :source="source" />
  </main>
</template>
