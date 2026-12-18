<script setup lang="ts">
import { onMounted, ref } from 'vue'
import App from './App.vue'
import { fetchMode, type Mode } from './api'
import HistoryApp from './HistoryApp.vue'

const mode = ref<Mode>()
onMounted(async () => {
  try {
    mode.value = await fetchMode()
  } catch {
    mode.value = 'interview' // App shows its own connection error
  }
})
</script>

<template>
  <HistoryApp v-if="mode === 'history'" />
  <App v-else-if="mode === 'interview'" />
</template>
