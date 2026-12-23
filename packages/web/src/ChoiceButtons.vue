<script setup lang="ts" generic="T extends string">
import { vLift, vRise, vTilt } from './motion';

/** Two big buttons, such as Architecture or Syntax, and Interview or Learn. */
defineProps<{ choices: { value: T; label: string; hint: string }[]; name: string }>();
const model = defineModel<T>();
</script>

<template>
  <div v-rise.children="0.35" class="modes" role="group" :aria-label="name">
    <button
      v-for="m in choices"
      :key="m.value"
      type="button"
      v-tilt
      v-lift
      class="mode"
      :class="{ on: model === m.value }"
      :aria-pressed="model === m.value"
      @click="model = m.value"
    >
      <strong>{{ m.label }}</strong>
      <span>{{ m.hint }}</span>
    </button>
  </div>
</template>
