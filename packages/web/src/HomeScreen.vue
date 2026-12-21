<script setup lang="ts">
import {
  AUDIENCES,
  Audience,
  COUNTS,
  DEFAULT_COUNT,
  MAX_COUNT,
  type Mode,
  type PageState,
  type ScopeOptions,
  type StartChoice,
} from '@codebroil/shared'
import { computed, onMounted, ref, watch } from 'vue'
import { fetchScopes } from './api'
import HomeInfo from './HomeInfo.vue'
import HomeIntro from './HomeIntro.vue'
import ModeButtons from './ModeButtons.vue'
import { vRise } from './motion'

const props = defineProps<{ preselect?: PageState['preselect']; busy: boolean }>()
const emit = defineEmits<{ start: [choice: StartChoice] }>()

const mode = ref<Mode>()
const audience = ref<Audience>()
const scope = ref('')
const count = ref<number | 'all'>(DEFAULT_COUNT)
const options = ref<ScopeOptions>()

// The agent may preselect after the page has loaded; never override the user's own pick.
watch(
  () => props.preselect,
  (pre) => {
    mode.value ??= pre?.mode
    audience.value ??= pre?.audience
    scope.value ||= pre?.scope ?? ''
  },
  { immediate: true },
)
onMounted(async () => {
  options.value = await fetchScopes().catch(() => undefined)
})

const chips = computed(() => options.value?.suggestions.slice(0, 6) ?? [])
const ready = computed(
  () => mode.value && audience.value && (scope.value.trim() || options.value?.wholeAllowed),
)

function start() {
  if (!mode.value || !audience.value || !ready.value) return
  emit('start', {
    mode: mode.value,
    audience: audience.value,
    count: count.value,
    scope: scope.value.trim(),
  })
}
</script>

<template>
  <section class="home">
    <HomeIntro />
    <ModeButtons v-model="mode" />

    <form v-if="mode" v-rise.children class="setup" @submit.prevent="start">
      <div class="field">
        <label for="scope">Which part?</label>
        <input
          id="scope"
          v-model="scope"
          list="scopes"
          autocomplete="off"
          :placeholder="
            options && !options.wholeAllowed
              ? 'A folder, file or package'
              : 'A folder, file or package. Empty = everything'
          "
        />
        <datalist id="scopes">
          <option v-for="s in options?.suggestions" :key="s" :value="s" />
        </datalist>
        <div class="chips">
          <button
            v-for="c in chips"
            :key="c"
            type="button"
            class="chip"
            :class="{ on: scope === c }"
            @click="scope = scope === c ? '' : c"
          >
            {{ c }}
          </button>
        </div>
      </div>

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
          <label class="pill" :class="{ on: count === 'all' }">
            <input v-model="count" type="radio" name="count" value="all" />
            Every file
          </label>
        </div>
        <p class="muted small">
          {{
            count === 'all'
              ? `The big picture, then every file of this part. Up to ${MAX_COUNT}, so it takes the longest to write.`
              : 'The big picture first, then the most important files, then details.'
          }}
        </p>
      </fieldset>

      <button type="submit" class="primary big" :disabled="!ready || busy">Start</button>
    </form>

    <HomeInfo installed />
  </section>
</template>
