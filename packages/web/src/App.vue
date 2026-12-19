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
    <template v-else>
      <RunView :key="state.recordId" :source="source" />
      <p v-if="state.next === 'live'" class="center">
        <button type="button" class="quiet" :disabled="busy" @click="source.home">
          Start something else
        </button>
      </p>
    </template>
  </main>
</template>
