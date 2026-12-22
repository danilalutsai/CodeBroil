<script setup lang="ts">
import {
  AUDIENCES,
  Audience,
  COUNTS,
  choicesOf,
  DEFAULT_COUNT,
  FOCUSES,
  type Focus,
  MAX_COUNT,
  MODES,
  type Mode,
  type PageState,
  type ScopeOptions,
  type StartChoice,
} from '@codebroil/shared'
import { computed, onMounted, ref, watch } from 'vue'
import { fetchScopes } from './api'
import ChoiceButtons from './ChoiceButtons.vue'
import FolderTree from './FolderTree.vue'
import HomeInfo from './HomeInfo.vue'
import HomeIntro from './HomeIntro.vue'
import { vRise } from './motion'

/** The choices before a run. `again`: below a result, without the introduction. */
const props = defineProps<{ preselect?: PageState['preselect']; busy: boolean; again?: boolean }>()
const emit = defineEmits<{ start: [choice: StartChoice] }>()

const focus = ref<Focus>()
const mode = ref<Mode>()
const audience = ref<Audience>()
/** Folders and files, as their paths. */
const picked = ref<string[]>([])
/** The user pressed OK under the tree. */
const placed = ref(false)
const count = ref<number | 'all'>(DEFAULT_COUNT)
const options = ref<ScopeOptions>()

// The agent may preselect after the page has loaded; never override the user's own pick.
watch(
  () => props.preselect,
  (pre) => {
    focus.value ??= pre?.focus
    mode.value ??= pre?.mode
    audience.value ??= pre?.audience
    if (!placed.value && pre?.scope) {
      picked.value = pre.scope
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
      placed.value = true
    }
  },
  { immediate: true },
)
onMounted(async () => {
  options.value = await fetchScopes().catch(() => undefined)
})

// "Every file" is about files, so it belongs to Architecture.
watch(focus, (f) => {
  if (f !== 'architecture' && count.value === 'all') count.value = DEFAULT_COUNT
})

const ready = computed(() => focus.value && mode.value && audience.value && placed.value)

function start() {
  if (!focus.value || !mode.value || !audience.value || !ready.value) return
  emit('start', {
    focus: focus.value,
    mode: mode.value,
    audience: audience.value,
    count: count.value,
    scope: picked.value.join(', '),
  })
}
</script>

<template>
  <section class="home">
    <HomeIntro v-if="!again" />
    <h2 v-else class="again">Go again</h2>
    <p class="choose">What do you want to know?</p>
    <ChoiceButtons v-model="focus" :choices="choicesOf(FOCUSES)" name="Focus" />
    <template v-if="focus">
      <p class="choose">How?</p>
      <ChoiceButtons v-model="mode" :choices="choicesOf(MODES)" name="Mode" />
    </template>

    <form v-if="focus && mode" v-rise.children class="setup" @submit.prevent="start">
      <div class="field">
        <span class="label" id="part">Which part?</span>
        <template v-if="!placed">
          <FolderTree
            v-if="options"
            v-model="picked"
            :files="options.files"
            :whole-allowed="options.wholeAllowed"
            aria-labelledby="part"
            @ok="placed = true"
          />
          <p v-else class="muted small">Reading the folders…</p>
        </template>
        <p v-else class="picked">
          <span>{{ picked.length ? picked.join(', ') : 'Whole project' }}</span>
          <button type="button" class="quiet" @click="placed = false">Change</button>
        </p>
      </div>

      <template v-if="placed">
      <fieldset class="field">
        <legend>Level</legend>
        <div class="pills">
          <label v-for="a in Audience.options" :key="a" class="pill" :class="{ on: audience === a }">
            <input v-model="audience" type="radio" name="audience" :value="a" />
            {{ AUDIENCES[a].label }}
          </label>
        </div>
        <p v-if="audience" class="muted small">{{ AUDIENCES[audience].hint }}</p>
      </fieldset>

      <fieldset class="field">
        <legend>{{ mode === 'learn' ? 'Steps' : 'Questions' }}</legend>
        <div class="pills">
          <label v-for="n in COUNTS" :key="n" class="pill" :class="{ on: count === n }">
            <input v-model="count" type="radio" name="count" :value="n" />
            {{ n }}
          </label>
          <label v-if="focus === 'architecture'" class="pill" :class="{ on: count === 'all' }">
            <input v-model="count" type="radio" name="count" value="all" />
            Every file
          </label>
        </div>
        <p class="muted small">
          {{
            focus === 'syntax'
              ? 'The lines that matter most, marked inside their files.'
              : count === 'all'
                ? `The big picture, then every file of this part. Up to ${MAX_COUNT}, so it takes the longest to write.`
                : 'The big picture first, then the most important files.'
          }}
        </p>
      </fieldset>

        <button type="submit" class="primary big" :disabled="!ready || busy">Start</button>
      </template>
    </form>

    <HomeInfo v-if="!again" installed />
  </section>
</template>
