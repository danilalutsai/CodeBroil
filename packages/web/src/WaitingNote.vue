<script setup lang="ts">
import type { PageState } from '@codebroil/shared';
import { computed, onMounted, onUnmounted, ref } from 'vue';

/** About how long until the first Question or Step, counting down. */
const props = defineProps<{ waiting?: PageState['waiting'] }>();

const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now();
  }, 1000);
});
onUnmounted(() => clearInterval(timer));

const left = computed(() =>
  props.waiting ? Date.parse(props.waiting.since) + props.waiting.expectMs - now.value : 0,
);
/** Never quite full: it is an estimate. */
const ratio = computed(() =>
  props.waiting ? Math.min(0.97, 1 - left.value / props.waiting.expectMs) : 0,
);

function aboutLeft(ms: number): string {
  if (ms <= 5_000) return 'Almost there… taking a bit longer than usual';
  if (ms < 90_000) return `About ${Math.ceil(ms / 5_000) * 5} s left`;
  return `About ${Math.ceil(ms / 60_000)} min left`;
}
</script>

<template>
  <div v-if="waiting" class="waiting">
    <p class="muted small">{{ aboutLeft(left) }}</p>
    <span class="waiting-track" aria-hidden="true">
      <span class="waiting-fill" :style="{ '--ratio': Math.max(0, ratio) }" />
    </span>
  </div>
</template>
