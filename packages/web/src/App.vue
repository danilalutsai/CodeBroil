<script setup lang="ts">
import { ref } from 'vue'
import HistoryView from './HistoryView.vue'
import HomeScreen from './HomeScreen.vue'
import RunView from './RunView.vue'
import { useLiveSource } from './source'
import TopBar from './TopBar.vue'

const source = useLiveSource()
const { state, error, busy } = source
const history = ref(false)
function openHistory() {
  history.value = true
  window.scrollTo(0, 0)
}
</script>

<template>
  <main>
    <TopBar :brand="history || state.status !== 'home'">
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
