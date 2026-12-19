<script setup lang="ts">
import type { Mode } from '@codebroil/shared'
import RunView from '../RunView.vue'
import { useDemo } from './demo'

const props = defineProps<{ mode: Mode }>()
const emit = defineEmits<{ next: [mode: Mode] }>()
const source = useDemo(props.mode, (mode) => emit('next', mode))
</script>

<template>
  <RunView :source="source" />
</template>
