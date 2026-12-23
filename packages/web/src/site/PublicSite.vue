<script setup lang="ts">
import { choicesOf, FOCUSES, type Focus, MODES, type Mode } from '@codebroil/shared';
import { nextTick, ref, watch } from 'vue';
import ChoiceButtons from '../ChoiceButtons.vue';
import HistoryView from '../HistoryView.vue';
import HomeInfo from '../HomeInfo.vue';
import HomeIntro from '../HomeIntro.vue';
import TopBar from '../TopBar.vue';
import DemoPlayer from './DemoPlayer.vue';
import { demoHistory } from './demo';

const focus = ref<Focus>();
const mode = ref<Mode>();
const demo = ref<HTMLElement>();
const history = ref(false);
const samples = demoHistory();
/** The name at the top: the website's main page, from the History or a demo. */
function home() {
  history.value = false;
  focus.value = undefined;
  mode.value = undefined;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function openHistory() {
  history.value = true;
  window.scrollTo(0, 0);
}
watch(mode, async () => {
  await nextTick();
  if (demo.value) demo.value.scrollIntoView({ behavior: 'smooth' });
  else window.scrollTo({ top: 0, behavior: 'smooth' });
});
</script>

<template>
  <main class="site">
    <TopBar :brand="history" @home="home">
      <button v-if="!history" type="button" class="quiet" @click="openHistory">History</button>
    </TopBar>
    <HistoryView v-if="history" closable :store="samples" @close="history = false">
      <p class="sample-note">
        A sample. On your computer, this lists your own quizzes and lessons.
      </p>
    </HistoryView>
    <template v-else>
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
    </template>
  </main>
</template>
