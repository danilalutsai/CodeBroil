<script setup lang="ts">
import InstallBox from './InstallBox.vue'
import { vRise } from './motion'

/** What CodeBroil is for and how to use it. Under the main screen of the app and the website. */
defineProps<{ installed?: boolean }>()
</script>

<template>
  <div class="info">
    <section>
      <h2>What it is for</h2>
      <ul v-rise.children.scroll class="cards">
        <li>
          <h3>Find the gaps</h3>
          <p>See which parts of your app you understand, and which ones you only shipped.</p>
        </li>
        <li>
          <h3>Fill them</h3>
          <p>Get each part explained beside the real code, in words that fit your level.</p>
        </li>
        <li>
          <h3>Nothing to sign up for</h3>
          <p>It runs on your computer. Your own coding agent is the AI, so no API key.</p>
        </li>
      </ul>
    </section>

    <section>
      <h2>{{ installed ? 'How it works' : 'How to start' }}</h2>
      <ol v-rise.children.scroll class="guide">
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
            Interview or Learn, which part of your code, your level, and how many questions or steps.
          </p>
        </li>
        <li v-if="installed">
          <h3>Wait a moment</h3>
          <p class="muted">Your agent reads that part and writes the first questions or steps.</p>
        </li>
        <li>
          <h3>Answer or read</h3>
          <p class="muted">
            Every answer is explained at once. Right +1, wrong −0.5, skipped 0.
          </p>
        </li>
        <li>
          <h3>Go again</h3>
          <p class="muted">
            Learn what you missed, or take a quiz on what you just read. See old results with
            <code>npx codebroil open</code>.
          </p>
        </li>
      </ol>
      <details v-if="installed" class="more">
        <summary>Add it to another agent</summary>
        <InstallBox />
        <p class="muted">Then start that agent in your project's folder and say “Use CodeBroil.”</p>
      </details>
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
