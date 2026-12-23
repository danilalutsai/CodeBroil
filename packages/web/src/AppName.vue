<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { wordmarkIn, wordmarkWave } from './motion';

/** The app's name, in its own type. Big on the main screen, small at the top of the others. */
const props = defineProps<{ big?: boolean }>();

const root = ref<HTMLElement>();
let made: { kill(): void }[] = [];
/** Each letter of "Broil" gets its place, in em, so the heat runs on from letter to letter. */
function place() {
  const word = root.value?.querySelector<HTMLElement>('.wm-broil');
  if (!word) return;
  const size = Number.parseFloat(getComputedStyle(word).fontSize) || 16;
  // Layout positions: offsetLeft ignores the letters' drop-in animation.
  const letters = Array.from(word.querySelectorAll<HTMLElement>('.wm-letter'));
  const start = letters[0]?.offsetLeft ?? 0;
  for (const letter of letters) {
    letter.style.setProperty('--x', `${(letter.offsetLeft - start) / size}em`);
  }
}
onMounted(() => {
  place();
  document.fonts?.ready.then(place);
  if (root.value) made = wordmarkIn(root.value, props.big);
});
onUnmounted(() => {
  for (const t of made) t.kill();
});
</script>

<template>
  <span
    ref="root"
    class="wordmark"
    :class="{ big }"
    role="img"
    aria-label="CodeBroil"
    @pointerenter="root && wordmarkWave(root)"
  >
    <span class="wm-code" aria-hidden="true">
      <span v-for="(c, i) in 'Code'" :key="i" class="wm-letter">{{ c }}</span>
    </span>
    <span class="wm-broil" aria-hidden="true">
      <span v-for="(c, i) in 'Broil'" :key="i" class="wm-letter" >{{
        c
      }}</span>
    </span>
  </span>
</template>
