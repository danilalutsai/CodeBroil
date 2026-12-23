<script setup lang="ts">
import type { Excerpt } from '@codebroil/shared';
import {
  computed,
  inject,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  watch,
  watchEffect,
} from 'vue';
import { highlightLines, type Token } from './highlight';
import { sweep } from './motion';
import { READ_FILE } from './source';

/** A window on the cited code: the whole file when it can be read, scrolled to the cited lines. */
const props = defineProps<{ excerpt: Excerpt; more?: Excerpt[] }>();
const readFile = inject(READ_FILE, undefined);

const all = computed(() => [props.excerpt, ...(props.more ?? [])]);
const tab = ref(0);
const picked = () => all.value[tab.value] ?? props.excerpt;
// The page polls, so the same excerpt keeps arriving as a new object. Only a different one
// may reload the window: it would throw away how far the user has scrolled.
const shown = shallowRef(picked());
watch(
  () => {
    const { file, firstLine, highlight, lines } = picked();
    return [file, firstLine, highlight?.startLine, highlight?.endLine, lines.length].join('|');
  },
  () => {
    shown.value = picked();
  },
);
/** File names are enough, unless two share one; the same file twice also says which lines. */
const label = ({ file, highlight }: Excerpt) => {
  const name = file.split('/').pop() ?? file;
  const short =
    all.value.filter((e) => e.file.split('/').pop() === name).length > 1
      ? file.split('/').slice(-2).join('/')
      : name;
  const twice = all.value.filter((e) => e.file === file).length > 1;
  if (!twice || !highlight) return short;
  const { startLine: a, endLine: b } = highlight;
  return `${short} · ${a === b ? a : `${a}–${b}`}`;
};

// A long Learn page has many windows: each reads its file only when it comes near.
const root = ref<HTMLElement>();
const near = ref(false);
let observer: IntersectionObserver | undefined;
let trigger: { kill(): void } | undefined;
onMounted(() => {
  if (!root.value) return;
  trigger = sweep(root.value);
  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.value = true;
      observer?.disconnect();
    },
    { rootMargin: '800px' },
  );
  observer.observe(root.value);
});
onUnmounted(() => {
  observer?.disconnect();
  trigger?.kill();
});

const whole = shallowRef<string[]>();
watchEffect(async (onCleanup) => {
  let stale = false;
  onCleanup(() => {
    stale = true;
  });
  const { file, firstLine, lines } = shown.value;
  whole.value = undefined;
  if (!near.value || !readFile) return;
  const read = await readFile(file);
  // Edited since it was cited: the line numbers no longer fit, so keep the excerpt.
  const same = read && lines.every((l, i) => read[firstLine - 1 + i] === l);
  if (!stale && same) whole.value = read;
});

const lines = computed(() => whole.value ?? shown.value.lines);
const firstLine = computed(() => (whole.value ? 1 : shown.value.firstLine));

// Plain text first, colours as soon as the highlighter is ready.
const tokens = shallowRef<Token[][]>();
watchEffect(async (onCleanup) => {
  let stale = false;
  onCleanup(() => {
    stale = true;
  });
  const lead = whole.value ? [] : shown.value.lead;
  tokens.value = undefined;
  try {
    const read = await highlightLines(shown.value.file, lines.value, lead);
    if (!stale) tokens.value = read;
  } catch {
    // unknown grammar or load error: stay plain
  }
});

const isCited = (i: number) => {
  const { highlight } = shown.value;
  const n = firstLine.value + i;
  return Boolean(highlight && n >= highlight.startLine && n <= highlight.endLine);
};

const scroller = ref<HTMLElement>();
function toCited() {
  const box = scroller.value;
  const line = box?.querySelector<HTMLElement>('.line.hl');
  if (box) box.scrollTop = line ? Math.max(0, line.offsetTop - 48) : 0;
}
watch([shown, whole], () => nextTick(toCited));

const range = computed(() => {
  const { highlight, totalLines } = shown.value;
  const total = whole.value?.length ?? totalLines;
  if (highlight) {
    const { startLine: a, endLine: b } = highlight;
    return `${a === b ? `Line ${a}` : `Lines ${a}–${b}`}${total ? ` of ${total}` : ''}`;
  }
  if (whole.value || !total || total <= lines.value.length) return total ? `${total} lines` : '';
  return `First ${lines.value.length} of ${total} lines`;
});
</script>

<template>
  <figure ref="root" class="code">
    <div v-if="all.length > 1" class="code-tabs" role="tablist" aria-label="Files">
      <button
        v-for="(e, i) in all"
        :key="i"
        type="button"
        role="tab"
        :aria-selected="tab === i"
        :class="{ on: tab === i }"
        :title="e.file"
        @click="tab = i"
      >
        {{ label(e) }}
      </button>
    </div>
    <figcaption>
      <span class="code-file">{{ shown.file }}</span>
      <button
        v-if="shown.highlight"
        type="button"
        class="code-range"
        title="Back to these lines"
        @click="toCited"
      >
        {{ range }}
      </button>
      <span v-else>{{ range }}</span>
    </figcaption>
    <!-- Focusable, so the keyboard can scroll it -->
    <div ref="scroller" class="code-scroll" tabindex="0" role="region" :aria-label="`Code of ${shown.file}`">
      <pre><code><span
        v-for="(line, i) in lines"
        :key="i"
        class="line"
        :class="{ hl: isCited(i) }"
      ><span class="num">{{ firstLine + i }}</span><template v-if="tokens?.[i]"><span
        v-for="(t, j) in tokens[i]"
        :key="j"
        class="tok"
        :style="{ '--tl': t.light, '--td': t.dark }"
      >{{ t.content }}</span></template><template v-else>{{ line }}</template>
</span></code></pre>
    </div>
  </figure>
</template>
