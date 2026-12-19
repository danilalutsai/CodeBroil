<script setup lang="ts">
import type { Mode } from '@codebroil/shared'
import RunView from '../RunView.vue'
import { useDemo } from './demo'

const props = defineProps<{ mode: Mode }>()
const emit = defineEmits<{ next: [mode: Mode]; exit: [] }>()
const source = useDemo(props.mode, {
  next: (mode) => emit('next', mode),
  exit: () => emit('exit'),
})
</script>

<template>
  <RunView :source="source" />
</template>
