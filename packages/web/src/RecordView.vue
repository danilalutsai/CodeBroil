<script setup lang="ts">
import { type RunRecord, stateFromEvents } from '@codebroil/shared';
import { computed } from 'vue';
import LearnView from './LearnView.vue';
import ResultView from './ResultView.vue';

/** `sample`: made up for the website, so no next run can be built on it. */
const props = defineProps<{ record: RunRecord; sample?: boolean }>();
// An abandoned run stays as far as it got.
const state = computed(() => {
  const s = stateFromEvents(props.record.events);
  return s.ended ? s : { ...s, status: 'ended' as const, ended: 'ended_early' as const };
});
</script>

<template>
  <LearnView v-if="state.run?.mode === 'learn'" :record="state" :record-id="sample ? undefined : record.id" />
  <ResultView v-else :state="state" :record-id="sample ? undefined : record.id" />
</template>
