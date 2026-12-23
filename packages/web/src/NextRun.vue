<script setup lang="ts">
import type { Mode } from '@codebroil/shared';
import { ref } from 'vue';
import CopyButton from './CopyButton.vue';
import { nextPrompt, type Source } from './source';

/** Starts the run built on this one; when the agent no longer waits, gives a prompt to paste. */
const props = defineProps<{ mode: Mode; label: string; recordId?: string; source?: Source }>();
const prompt = ref('');
const copied = ref(false);

async function go() {
  if (props.source) {
    await props.source.next(props.mode);
    if (!props.source.error.value) return;
    props.source.error.value = '';
  }
  if (!props.recordId) return;
  prompt.value = nextPrompt(props.mode, props.recordId);
  copied.value = await (navigator.clipboard?.writeText(prompt.value) ?? Promise.reject()).then(
    () => true,
    () => false,
  );
}
</script>

<template>
  <button type="button" class="primary" :disabled="source?.busy.value" @click="go">{{ label }}</button>
  <div v-if="prompt" class="prompt" role="status">
    <p>{{ copied ? 'Copied. Paste it to your agent:' : 'Paste this to your agent:' }}</p>
    <div class="prompt-row">
      <pre>{{ prompt }}</pre>
      <CopyButton :text="prompt" />
    </div>
  </div>
</template>
