import {
  type InterviewRecord,
  type PageState,
  type RecordEvent,
  stateFromEvents,
} from '@codebroil/shared'
import { computed, onUnmounted, ref } from 'vue'
import type { InterviewSource } from '../source'

/** How long each event stays on screen before the next one, in ms (before speed-up). */
const PAUSE: Record<RecordEvent['type'], number> = {
  setup: 1800,
  started: 900,
  question: 3200,
  hint_requested: 700,
  hint: 2200,
  answered: 1200,
  skipped: 900,
  feedback: 5000,
  ended: 600,
  advice: 600,
  recap: 6000,
}
/** Typing speed for recorded Answers: sped up, but still readable. */
const MS_PER_CHAR = 18
const MAX_TYPING_MS = 3500

/**
 * Plays an Interview record through the same screens as the live tool.
 * Autoplays; pause, step and restart are exposed for the controls. Call inside setup.
 */
export function useReplay(record: InterviewRecord) {
  const events = record.events
  // Show the Audience the user picked already selected on the start screen.
  const picked = events.find((e) => e.type === 'started')
  const step = ref(0) // events[0..step) are applied
  const draft = ref('')
  const playing = ref(true)
  let timer: ReturnType<typeof setTimeout> | undefined

  const state = computed<PageState>(() => {
    const s = stateFromEvents(events.slice(0, step.value))
    if (s.status === 'setup' && picked?.type === 'started') {
      return { ...s, preselectedAudience: picked.audience }
    }
    return s
  })

  const done = computed(() => step.value >= events.length)

  function clear() {
    if (timer) clearTimeout(timer)
    timer = undefined
  }

  /** Apply the next event; an Answer is typed out first. */
  function advance(onDone?: () => void) {
    const next = events[step.value]
    if (!next) return
    if (next.type === 'answered' && draft.value !== next.answer) {
      const text = next.answer
      const perChar = Math.min(MS_PER_CHAR, MAX_TYPING_MS / text.length)
      let i = draft.value.length
      const type = () => {
        i += 1
        draft.value = text.slice(0, i)
        if (i < text.length) timer = setTimeout(type, perChar)
        else timer = setTimeout(() => finish(next, onDone), 300)
      }
      type()
      return
    }
    finish(next, onDone)
  }

  function finish(event: RecordEvent, onDone?: () => void) {
    step.value += 1
    if (event.type !== 'answered') draft.value = ''
    onDone?.()
  }

  function schedule() {
    clear()
    if (!playing.value || done.value) {
      playing.value = playing.value && !done.value
      return
    }
    const current = events[step.value - 1]
    const wait = current ? PAUSE[current.type] : 400
    timer = setTimeout(() => advance(schedule), wait)
  }

  function play() {
    if (done.value) restart()
    playing.value = true
    schedule()
  }
  function pause() {
    playing.value = false
    clear()
  }
  function stepOnce() {
    pause()
    const next = events[step.value]
    if (next?.type === 'answered') draft.value = next.answer // no typing animation when stepping
    advance()
  }
  function restart() {
    clear()
    step.value = 0
    draft.value = ''
  }

  schedule()
  onUnmounted(clear)

  const noop = async () => {}
  const source: InterviewSource = {
    state,
    draft,
    busy: ref(false),
    error: ref(''),
    readonly: true,
    start: noop,
    answer: noop,
    hint: noop,
    skip: noop,
    end: noop,
  }
  return { source, playing, done, step, total: events.length, play, pause, stepOnce, restart }
}
