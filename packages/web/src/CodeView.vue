<script setup lang="ts">
import type { Excerpt } from '@codebroil/shared'

defineProps<{ excerpt: Excerpt }>()
</script>

<template>
  <figure class="code">
    <figcaption>{{ excerpt.file }}</figcaption>
    <pre><code><span
      v-for="(line, i) in excerpt.lines"
      :key="i"
      class="line"
      :class="{
        hl:
          excerpt.firstLine + i >= excerpt.highlight.startLine &&
          excerpt.firstLine + i <= excerpt.highlight.endLine,
      }"
    ><span class="num">{{ excerpt.firstLine + i }}</span>{{ line }}
</span></code></pre>
  </figure>
</template>
