import {
  applyEvent,
  HOME,
  type Mode,
  type NewRecordEvent,
  type PageState,
  type RecordEvent,
} from '@codebroil/shared'
import { ref } from 'vue'
import type { Source } from '../source'
import data from './demo.json'

const { questions, steps } = data as unknown as {
  questions: PageState['questions']
  steps: PageState['steps']
}

/** The real screens on a small quiz about CodeBroil's own code, with no server and no agent. */
export function useDemo(mode: Mode, on: { next: (mode: Mode) => void; exit: () => void }): Source {
  const state = ref<PageState>(HOME)
  const record = (event: NewRecordEvent) => {
    state.value = applyEvent(state.value, { ...event, at: '' } as RecordEvent)
  }
  record({
    type: 'started',
    mode,
    audience: 'mid_level_dev',
    count: mode === 'learn' ? steps.length : questions.length,
    scope: { label: 'packages/cli', paths: ['packages/cli'] },
  })
  if (mode === 'learn') {
    record({ type: 'steps', steps })
    record({ type: 'ended', reason: 'completed' })
  } else record({ type: 'questions', questions })

  return {
    state,
    busy: ref(false),
    error: ref(''),
    notes: false,
    async answer({ questionId, choice }) {
      record({ type: 'answered', questionId, ...(choice !== undefined && { choice }) })
      if (state.value.questions.every((q) => q.answer))
        record({ type: 'ended', reason: 'completed' })
    },
    end: async () => record({ type: 'ended', reason: 'ended_early' }),
    exit: async () => on.exit(),
    next: async (to) => on.next(to),
  }
}
