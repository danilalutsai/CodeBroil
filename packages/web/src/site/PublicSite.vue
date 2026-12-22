<script setup lang="ts">
import { choicesOf, FOCUSES, type Focus, MODES, type Mode } from '@codebroil/shared'
import { nextTick, ref, watch } from 'vue'
import ChoiceButtons from '../ChoiceButtons.vue'
import HomeInfo from '../HomeInfo.vue'
import HomeIntro from '../HomeIntro.vue'
import ThemeSwitcher from '../ThemeSwitcher.vue'
import DemoPlayer from './DemoPlayer.vue'

const focus = ref<Focus>()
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
      <p class="choose">What do you want to know?</p>
      <ChoiceButtons v-model="focus" :choices="choicesOf(FOCUSES)" name="Focus" />
      <template v-if="focus">
        <p class="choose">How?</p>
        <ChoiceButtons v-model="mode" :choices="choicesOf(MODES)" name="Mode" />
      </template>
      <p class="center muted small">Pick both to try the demo.</p>
    </div>

    <section v-if="focus && mode" ref="demo" class="demo" aria-label="Demo">
      <DemoPlayer
        :key="focus + mode"
        :focus="focus"
        :mode="mode"
        @next="mode = $event"
        @exit="mode = undefined"
      />
    </section>

    <HomeInfo />
  </main>
</template>
