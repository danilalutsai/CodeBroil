<script setup lang="ts">
import type { Mode } from '@codebroil/shared'
import { nextTick, ref, watch } from 'vue'
import HomeInfo from '../HomeInfo.vue'
import HomeIntro from '../HomeIntro.vue'
import ModeButtons from '../ModeButtons.vue'
import ThemeSwitcher from '../ThemeSwitcher.vue'
import DemoPlayer from './DemoPlayer.vue'

const mode = ref<Mode>()
const demo = ref<HTMLElement>()
watch(mode, async () => {
  await nextTick()
  if (demo.value) demo.value.scrollIntoView({ behavior: 'smooth' })
  else window.scrollTo({ top: 0, behavior: 'smooth' })
})
</script>

<template>
  <main class="site">
    <ThemeSwitcher />
    <div class="home">
      <HomeIntro />
      <ModeButtons v-model="mode" />
      <p class="center muted small">Pick one to try the demo.</p>
    </div>

    <section v-if="mode" ref="demo" class="demo" aria-label="Demo">
      <DemoPlayer :key="mode" :mode="mode" @next="mode = $event" @exit="mode = undefined" />
    </section>

    <HomeInfo />
  </main>
</template>
