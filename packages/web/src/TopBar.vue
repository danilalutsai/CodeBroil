<script setup lang="ts">
import AppName from './AppName.vue';
import ThemeSwitcher from './ThemeSwitcher.vue';

/** Across the top of every screen: the name (unless the screen shows it big), links, the theme. */
defineProps<{ brand?: boolean }>();
/** The name was clicked: back to the main screen. */
defineEmits<{ home: [] }>();
</script>

<template>
  <header class="topbar">
    <a v-if="brand" href="./" class="topbar-brand home-link" @click.prevent="$emit('home')"><AppName /></a>
    <div class="topbar-end">
      <slot />
      <ThemeSwitcher />
    </div>
  </header>
</template>
