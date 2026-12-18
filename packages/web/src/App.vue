<script setup lang="ts">
import InterviewView from './InterviewView.vue'
import { useLiveSource } from './source'
import ThemeSwitcher from './ThemeSwitcher.vue'

const source = useLiveSource()
const { error } = source
</script>

<template>
  <main>
    <ThemeSwitcher />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <InterviewView :source="source" />
  </main>
</template>
