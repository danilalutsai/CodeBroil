<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue';

const props = defineProps<{ text: string }>();
const status = ref<'copied' | 'failed'>();
let timer: ReturnType<typeof setTimeout> | undefined;

async function copy() {
  clearTimeout(timer);
  try {
    await navigator.clipboard.writeText(props.text);
    status.value = 'copied';
  } catch {
    status.value = 'failed'; // no clipboard access: the text can still be selected
  }
  timer = setTimeout(() => {
    status.value = undefined;
  }, 2000);
}

watch(
  () => props.text,
  () => {
    status.value = undefined;
  },
);
onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <button type="button" class="copy" aria-label="Copy" title="Copy" @click="copy">
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path v-if="status === 'copied'" d="M5 13l4 4L19 7" />
      <template v-else>
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
      </template>
    </svg>
    <span role="status">{{
      status === 'copied' ? 'Copied' : status === 'failed' ? 'Select it and copy by hand' : ''
    }}</span>
  </button>
</template>
