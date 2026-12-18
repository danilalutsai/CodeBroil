<script setup lang="ts">
import type { RecapPart, SessionLink } from '@codebroil/shared'
import CodeView from './CodeView.vue'

defineProps<{ parts: RecapPart[]; audience?: string; from?: SessionLink; note?: string }>()

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })
</script>

<template>
  <section class="recap">
    <h1>Recap</h1>
    <p v-if="audience" class="muted">
      Explained for: {{ audience }}
      <template v-if="from?.kind === 'interview'"> · after the Interview on {{ day(from.createdAt) }}</template>
    </p>
    <p v-if="note" class="muted small">{{ note }}</p>
    <slot />
    <nav class="recap-toc" aria-label="Topics">
      <a v-for="(p, i) in parts" :key="p.topic" :href="`#topic-${i}`">{{ p.topic }}</a>
    </nav>
    <article v-for="(p, i) in parts" :id="`topic-${i}`" :key="p.topic" class="recap-part">
      <h2>{{ p.topic }}</h2>
      <div class="split">
        <div class="left">
          <CodeView v-for="(e, j) in p.excerpts" :key="j" :excerpt="e" />
        </div>
        <div class="right">
          <p class="explanation">{{ p.explanation }}</p>
          <template v-if="p.keyTerms.length">
            <h3>Key terms</h3>
            <dl class="key-terms">
              <template v-for="k in p.keyTerms" :key="k.term">
                <dt>{{ k.term }}</dt>
                <dd>{{ k.meaning }}</dd>
              </template>
            </dl>
          </template>
        </div>
      </div>
    </article>
  </section>
</template>
