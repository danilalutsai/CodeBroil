<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import InstallBox from './InstallBox.vue';
import { guideLine, vRise, vTilt } from './motion';

/** What CodeBroil is for and how to use it. Under the main screen of the app and the website. */
defineProps<{ installed?: boolean }>();

const guide = ref<HTMLElement>();
const line = ref<HTMLElement>();
let made: { kill(): void }[] = [];
onMounted(() => {
  if (guide.value && line.value) made = guideLine(guide.value, line.value);
});
onUnmounted(() => {
  for (const t of made) t.kill();
});
</script>

<template>
  <div class="info">
    <section>
      <h2>What it is for</h2>
      <ul v-rise.children.scroll class="cards">
        <li v-tilt>
          <h3>Find the gaps</h3>
          <p>See which parts of your app you understand, and which ones you only shipped.</p>
        </li>
        <li v-tilt>
          <h3>Fill them</h3>
          <p>Get each part explained beside the real code, in words that fit your level.</p>
        </li>
        <li v-tilt>
          <h3>Nothing to sign up for</h3>
          <p>It runs on your computer. Your own coding agent is the AI, so no API key.</p>
        </li>
        <li v-tilt>
          <h3>Come back to it</h3>
          <p>Every quiz and lesson is kept in your History. Retake a quiz or read a lesson again.</p>
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ installed ? 'How it works' : 'How to start' }}</h2>
      <!-- The steps to get going, joined by a line that fills as you scroll. -->
      <ol ref="guide" v-rise.children.scroll class="guide">
        <span ref="line" class="guide-line" aria-hidden="true" />
        <li v-if="!installed">
          <h3>Add it to your agent</h3>
          <p class="muted">You need Node 22 or newer. Copy this once:</p>
          <InstallBox />
        </li>
        <li v-if="!installed">
          <h3>Ask for it</h3>
          <p class="muted">
            Start your agent in your project's folder and say <strong>“Use CodeBroil.”</strong> A page
            opens in your browser.
          </p>
        </li>
        <li>
          <h3>Choose</h3>
          <p class="muted">
            Architecture or Syntax, Interview or Learn, which part of your code, your level, and how many.
          </p>
        </li>
        <li v-if="installed">
          <h3>Wait a moment</h3>
          <p class="muted">Your agent reads that part and writes the first questions or steps.</p>
        </li>
      </ol>
      <!-- Then what to expect: numbered on, without the line. -->
      <ol
        v-rise.children.scroll
        class="guide after"
        :style="{ counterReset: `step ${installed ? 2 : 3}` }"
        :start="installed ? 3 : 4"
      >
        <li>
          <h3>Answer or read</h3>
          <p class="muted">
            Every answer is explained at once. Right +1, wrong −0.5, skipped 0, a hint −0.25.
          </p>
        </li>
        <li>
          <h3>Go again</h3>
          <p class="muted">
            Learn what you missed, or take a quiz on what you just read. In
            <strong>History</strong> you retake an old quiz or read a lesson again.
          </p>
        </li>
      </ol>
      <div v-if="installed" class="more">
        <h3>Add it to another agent</h3>
        <InstallBox />
        <p class="muted">Then start that agent in your project's folder and say “Use CodeBroil.”</p>
      </div>
    </section>

    <footer class="muted small">
      <a
        v-if="installed"
        href="https://danilalutsai.github.io/CodeBroil/"
        target="_blank"
        rel="noopener"
      >Website</a>
      <a href="https://github.com/danilalutsai/CodeBroil" target="_blank" rel="noopener">GitHub</a>
    </footer>
  </div>
</template>
