<script setup lang="ts">
import type { Excerpt } from '@codebroil/shared'
import { onMounted, onUnmounted, ref, watchEffect } from 'vue'
import { highlightLines, type Token } from './highlight'
import { sweep } from './motion'

const props = defineProps<{ excerpt: Excerpt }>()

// Plain text first, colours as soon as the highlighter is ready.
const tokens = ref<Token[][]>()
watchEffect(async () => {
  const { file, lines, lead } = props.excerpt
  tokens.value = undefined
  try {
    tokens.value = await highlightLines(file, lines, lead)
  } catch {
    tokens.value = undefined // unknown grammar or load error: stay plain
  }
})

const root = ref<HTMLElement>()
let trigger: { kill(): void } | undefined
onMounted(() => {
  trigger = sweep(Array.from(root.value?.querySelectorAll('.line.hl') ?? []))
})
onUnmounted(() => trigger?.kill())

const isCited = (i: number) => {
  const n = props.excerpt.firstLine + i
  return n >= props.excerpt.highlight.startLine && n <= props.excerpt.highlight.endLine
}
</script>

<template>
  <figure ref="root" class="code">
    <figcaption>{{ excerpt.file }}</figcaption>
    <pre><code><span
      v-for="(line, i) in excerpt.lines"
      :key="i"
      class="line"
      :class="{ hl: isCited(i) }"
    ><span class="num">{{ excerpt.firstLine + i }}</span><template v-if="tokens?.[i]"><span
      v-for="(t, j) in tokens[i]"
      :key="j"
      class="tok"
      :style="{ '--tl': t.light, '--td': t.dark }"
    >{{ t.content }}</span></template><template v-else>{{ line }}</template>
</span></code></pre>
  </figure>
</template>
