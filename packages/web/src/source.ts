import type { PageState, StartChoice } from '@codebroil/shared'
import { onMounted, onUnmounted, type Ref, ref, watch } from 'vue'
import { fetchState, requestEnd, requestHint, requestSkip, submitAnswer, submitStart } from './api'

/**
 * Where the Interview screens get their state and send user actions.
 * The live server and a recorded Interview both implement it; screens don't know which.
 */
export interface InterviewSource {
  state: Ref<PageState>
  /** The Answer being typed. */
  draft: Ref<string>
  busy: Ref<boolean>
  error: Ref<string>
  /** A replay: controls are shown but do nothing, Strong answers and the Report open by themselves. */
  readonly: boolean
  start(choice: StartChoice): Promise<void>
  answer(): Promise<void>
  hint(): Promise<void>
  skip(): Promise<void>
  end(): Promise<void>
}

/** The local CodeBroil server, polled once a second. Call inside a component's setup. */
export function useLiveSource(): InterviewSource {
  const state = ref<PageState>({ status: 'idle' })
  const draft = ref('')
  const busy = ref(false)
  const error = ref('')

  async function refresh() {
    try {
      state.value = await fetchState()
      error.value = ''
    } catch {
      error.value = 'Lost connection to CodeBroil. Is your agent still running?'
    }
  }

  // A new Question clears the previous draft.
  watch(
    () => state.value.question?.id,
    () => {
      draft.value = ''
    },
  )

  async function run(action: () => Promise<void>) {
    busy.value = true
    try {
      await action()
      await refresh()
    } catch (e) {
      error.value = (e as Error).message
    } finally {
      busy.value = false
    }
  }

  const onQuestion = (action: (id: string) => Promise<void>) => () => {
    const id = state.value.question?.id
    return id ? run(() => action(id)) : Promise.resolve()
  }

  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    refresh()
    timer = setInterval(refresh, 1000)
  })
  onUnmounted(() => clearInterval(timer))

  return {
    state,
    draft,
    busy,
    error,
    readonly: false,
    start: (choice) => run(() => submitStart(choice)),
    answer: onQuestion((id) =>
      draft.value.trim() ? submitAnswer(id, draft.value) : Promise.resolve(),
    ),
    hint: onQuestion(requestHint),
    skip: onQuestion(requestSkip),
    end: () => run(requestEnd),
  }
}
