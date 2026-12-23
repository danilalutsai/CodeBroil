<script setup lang="ts">
import { type ThemePref, themePref } from './theme';

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];
</script>

<template>
  <div class="theme-switcher" role="radiogroup" aria-label="Color theme">
    <button
      v-for="o in OPTIONS"
      :key="o.value"
      type="button"
      role="radio"
      :aria-checked="themePref === o.value"
      :class="{ on: themePref === o.value }"
      @click="themePref = o.value"
    >
      {{ o.label }}
    </button>
  </div>
</template>
