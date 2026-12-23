<script setup lang="ts">
import { computed, onUnmounted } from 'vue';
import { leaveAsked } from './leave';
import type { Source } from './source';

const props = defineProps<{ source: Source }>();
const { state, busy } = props.source;

// Leaving a half-done quiz cannot be undone, so it asks once. Anything else just leaves.
const asking = leaveAsked;
const halfDone = computed(
  () => state.value.status === 'active' && state.value.questions.some((q) => q.answer),
);
function exit() {
  if (halfDone.value && !asking.value) asking.value = true;
  else {
    asking.value = false;
    props.source.exit();
  }
}
// Asked about this run only.
onUnmounted(() => {
  asking.value = false;
});
</script>

<template>
  <div class="exit">
    <template v-if="asking && halfDone">
      <span>Leave this quiz?</span>
      <button type="button" class="secondary small" :disabled="busy" @click="exit">Leave</button>
      <button type="button" class="quiet small" @click="asking = false">Stay</button>
    </template>
    <button v-else type="button" class="secondary small" :disabled="busy" @click="exit">
      ← Exit
    </button>
  </div>
</template>
