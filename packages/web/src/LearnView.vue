<script setup lang="ts">
import { AUDIENCES, FOCUSES, KINDS, type PageState } from '@codebroil/shared';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import CodeView from './CodeView.vue';
import { vRise } from './motion';
import NextRun from './NextRun.vue';
import type { Source } from './source';
import WaitingNote from './WaitingNote.vue';

const props = defineProps<{ source?: Source; record?: PageState; recordId?: string }>();
const state = computed(() => props.source?.state.value ?? props.record);
const steps = computed(() => state.value?.steps ?? []);
const total = computed(() => state.value?.run?.count ?? 0);
const writing = computed(() => state.value?.status === 'active');
const declined = ref(false);

/** Lines starting with "- " are a list, the rest is text. */
function blocks(text: string) {
  const out: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split('\n')) {
    const item = /^\s*[-•]\s+(.*)/.exec(line)?.[1];
    const last = out.at(-1);
    const list = item !== undefined;
    if (last?.list === list) last.lines.push(item ?? line);
    else if (line.trim()) out.push({ list, lines: [item ?? line] });
  }
  return out;
}

// The scroll scale: which Step is at reading height, and how far through all of them.
const list = ref<HTMLElement>();
const current = ref(0);
const ratio = ref(0);
function onScroll() {
  const items = Array.from(list.value?.children ?? []);
  if (!items.length || !total.value) return;
  const line = window.innerHeight * 0.4;
  const passed = items.filter((el) => el.getBoundingClientRect().top <= line).length;
  const i = Math.max(0, passed - 1);
  const box = items[i]?.getBoundingClientRect();
  const within = box ? Math.min(1, Math.max(0, (line - box.top) / box.height)) : 0;
  const atEnd =
    !writing.value &&
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  current.value = atEnd ? items.length - 1 : i;
  ratio.value = atEnd ? 1 : (i + within) / total.value;
}
const go = (i: number) =>
  list.value?.children[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' });

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();
});
onUnmounted(() => {
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('resize', onScroll);
});
watch([() => steps.value.length, writing], () => nextTick(onScroll));
</script>

<template>
  <section class="learn">
    <header>
      <h1>Learn</h1>
      <p v-if="state?.run" class="muted">
        {{ FOCUSES[state.run.focus ?? 'architecture'].label }} ·
        {{ AUDIENCES[state.run.audience].label }} · {{ state.run.scope.label }}
      </p>
    </header>

    <div v-if="!steps.length" class="empty">
      <span class="pulse" aria-hidden="true" />
      <p>{{ writing ? 'Reading your code…' : 'Nothing was written.' }}</p>
      <WaitingNote v-if="writing" :waiting="state?.waiting" />
    </div>

    <div v-else class="learn-grid">
      <nav class="rail" aria-label="Reading progress">
        <span class="rail-count">{{ current + 1 }}<small>/{{ total }}</small></span>
        <div class="rail-track">
          <span class="rail-fill" :style="{ '--ratio': ratio }" />
          <button
            v-for="n in total"
            :key="n"
            type="button"
            class="rail-dot"
            :class="{ done: n - 1 < current, on: n - 1 === current }"
            :disabled="n > steps.length"
            :aria-label="`Step ${n}${steps[n - 1] ? `: ${steps[n - 1]?.title}` : ''}`"
            :aria-current="n - 1 === current ? 'step' : undefined"
            :title="steps[n - 1]?.title"
            @click="go(n - 1)"
          />
        </div>
      </nav>

      <div>
        <div ref="list">
          <article v-for="(s, i) in steps" :key="s.id" v-rise.scroll class="step">
            <h2><span class="step-n">{{ i + 1 }}</span> {{ s.title }}
              <span v-if="s.kind" class="tag">{{ KINDS[s.kind] }}</span>
            </h2>
            <div class="split">
              <CodeView :excerpt="s.excerpt" :more="s.more" />
              <div>
                <p class="explanation">{{ s.explanation }}</p>
                <section v-for="x in s.sections" :key="x.heading" class="section">
                  <h3>{{ x.heading }}</h3>
                  <template v-for="(b, k) in blocks(x.text)" :key="k">
                    <ul v-if="b.list">
                      <li v-for="(l, m) in b.lines" :key="m">{{ l }}</li>
                    </ul>
                    <p v-else>{{ b.lines.join('\n') }}</p>
                  </template>
                </section>
                <dl v-if="s.keyTerms.length" class="terms">
                  <div v-for="k in s.keyTerms" :key="k.term">
                    <dt>{{ k.term }}</dt>
                    <dd>{{ k.meaning }}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </article>
        </div>

        <p v-if="writing" class="empty-inline muted"><span class="pulse" /> Writing more…</p>
        <div v-else-if="source || recordId || state?.recordId" v-rise.scroll class="cta finish">
          <h2>{{ declined ? 'Done.' : 'Quiz yourself on this?' }}</h2>
          <div v-if="!declined" class="actions">
            <NextRun
              mode="interview"
              label="Yes, quiz me"
              :record-id="recordId ?? state?.recordId"
              :source="source"
            />
            <button type="button" class="secondary" @click="declined = true">No, thanks</button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
