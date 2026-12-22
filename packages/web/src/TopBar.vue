<script setup lang="ts">
import AppName from './AppName.vue'
import ThemeSwitcher from './ThemeSwitcher.vue'

/** Across the top of every screen: the name (unless the screen shows it big), links, the theme. */
defineProps<{ brand?: boolean }>()
</script>

<template>
  <header class="topbar">
    <span v-if="brand" class="topbar-brand"><AppName /></span>
    <div class="topbar-end">
      <slot />
      <ThemeSwitcher />
    </div>
  </header>
</template>
