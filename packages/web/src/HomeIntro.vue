<script setup lang="ts">
import { vRise } from './motion'
</script>

<template>
  <header v-rise.children class="intro">
    <h1>Know your <em>own</em> code.</h1>
    <p class="tagline">AI writes your code fast. Can you still explain it?</p>
    <p class="muted">
      CodeBroil checks how well you know the app you built with AI. Your coding agent reads your
      code, then quizzes you on it or explains it to you. Use it before an interview, a code review
      or the next bug.
    </p>
  </header>
</template>
