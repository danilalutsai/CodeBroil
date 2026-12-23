<script setup lang="ts">
import { onMounted, ref } from 'vue';
import App from './App.vue';
import { fetchAppMode } from './api';
import HistoryApp from './HistoryApp.vue';

const mode = ref<'live' | 'history'>();
onMounted(async () => {
  try {
    mode.value = (await fetchAppMode()).mode;
  } catch {
    mode.value = 'live'; // App shows its own connection error
  }
});
</script>

<template>
  <HistoryApp v-if="mode === 'history'" />
  <App v-else-if="mode === 'live'" />
</template>
