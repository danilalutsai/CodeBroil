<script setup lang="ts">
import { onMounted, ref } from 'vue';
import AppName from './AppName.vue';
import { heroIn } from './motion';

const root = ref<HTMLElement>();
onMounted(() => root.value && heroIn(root.value));
/** Already the main screen: the name takes you back to its top. */
const top = () => window.scrollTo({ top: 0, behavior: 'smooth' });
</script>

<template>
  <header ref="root" class="intro">
    <p class="intro-brand">
      <a href="./" class="home-link" @click.prevent="top"><AppName big /></a>
    </p>
    <h1 aria-label="Know your own code.">
      <span class="word" aria-hidden="true">Know</span>
      <span class="word" aria-hidden="true">your</span>
      <span class="word brand" aria-hidden="true">own<span class="swoosh" /></span>
      <span class="word" aria-hidden="true">code.</span>
    </h1>
    <p class="tagline intro-text">AI writes your code fast. Can you still explain it?</p>
    <p class="muted intro-text">
      CodeBroil checks how well you know the app you built with AI. Your coding agent reads your
      code, then quizzes you on it or explains it to you. Use it before an interview, a code review
      or the next bug.
    </p>
  </header>
</template>
