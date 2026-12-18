<script setup lang="ts">
import type { InterviewRecord } from '@codebroil/shared'
import InterviewView from '../InterviewView.vue'
import { useReplay } from './replay'

const props = defineProps<{ record: InterviewRecord; sample?: boolean }>()
const { source, playing, done, step, total, play, pause, stepOnce, restart } = useReplay(
  props.record,
)

const recordedOn = new Date(props.record.createdAt).toLocaleDateString(undefined, {
  dateStyle: 'long',
})
</script>

<template>
  <section class="replay" aria-label="Demo replay">
    <div class="replay-bar">
      <p class="replay-label">
        <template v-if="sample">Sample Interview, written by hand to show the flow</template>
        <template v-else>Recorded on {{ recordedOn }}, unedited</template>
      </p>
      <div class="replay-controls">
        <button v-if="playing" type="button" class="secondary small" @click="pause">Pause</button>
        <button v-else type="button" class="secondary small" @click="play">
          {{ done ? 'Play again' : 'Play' }}
        </button>
        <button type="button" class="secondary small" :disabled="done" @click="stepOnce">Step</button>
        <button type="button" class="secondary small" @click="restart">Restart</button>
        <span class="muted small">{{ step }} / {{ total }}</span>
      </div>
    </div>
    <div class="replay-screen">
      <InterviewView :source="source" />
    </div>
  </section>
</template>
