import { AUDIENCES, type NextRequest, type PageState, type Topic } from '@codebroil/shared'
import { ref } from 'vue'
import { requestNext } from './api'

const list = (topics: Topic[]) => topics.map((t) => `${t.name} (${t.files.join(', ')})`).join('; ')

/** A prompt the user pastes to their agent when it is no longer waiting. */
export function nextPrompt(state: PageState, request: NextRequest, recordId: string): string {
  const audience = state.interview && AUDIENCES[state.interview.audience].label
  const who = audience ? `, for a ${audience}` : ''
  const focus = state.focus ? `, focus "${state.focus}"` : ''
  if (request.action === 'interview') {
    return `Use CodeBroil to interview me on what I just studied${who}. Call start_interview with from "${recordId}"${focus} and these Topics: ${list(state.topics ?? [])}.`
  }
  const topic = state.topics?.find((t) => t.name === request.topic)
  return `Use CodeBroil to give me a Recap of just the "${request.topic}" Topic${who}. Call start_recap with from "${recordId}"${focus} and this one Topic: ${list(topic ? [topic] : [])}.`
}

/**
 * "Interview me on this" / "Study this Topic". While the agent waits the click starts the
 * next session; otherwise it copies a ready-made prompt.
 */
export function useNextStep() {
  const prompt = ref('')
  const copied = ref(false)

  async function go(state: PageState, request: NextRequest, recordId: string | undefined) {
    // The polled state may be a second old: let the server decide whether the agent still waits.
    if (state.followUp) {
      try {
        await requestNext(request)
        prompt.value = ''
        return
      } catch {
        // the agent stopped waiting: fall back to a prompt
      }
    }
    if (!recordId) return
    prompt.value = nextPrompt(state, request, recordId)
    copied.value = await navigator.clipboard?.writeText(prompt.value).then(
      () => true,
      () => false,
    )
  }

  return { prompt, copied, go }
}
