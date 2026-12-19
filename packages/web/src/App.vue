<script setup lang="ts">
import HomeScreen from './HomeScreen.vue'
import RunView from './RunView.vue'
import { useLiveSource } from './source'
import ThemeSwitcher from './ThemeSwitcher.vue'

const source = useLiveSource()
const { state, error, busy } = source
</script>

<template>
  <main>
    <ThemeSwitcher />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <HomeScreen
      v-if="state.status === 'home'"
      :preselect="state.preselect"
      :busy="busy"
      @start="source.start"
    />
    <RunView v-else :key="state.recordId" :source="source" />
  </main>
</template>
