import {
  applyEvent,
  HOME,
  type NewRecordEvent,
  type PageState,
  type QuizQuestion,
  type RecordEvent,
  type RunRecord,
  stateFromEvents,
} from '@codebroil/shared';
import { ref } from 'vue';
import type { Source } from './source';

/** The same Question, unanswered, with its options in a new order. */
function fresh(q: QuizQuestion): QuizQuestion[] {
  if (q.correct === undefined) return [];
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  const { answer: _a, hinted: _h, ...open } = q;
  return [
    {
      ...open,
      options: order.map((i) => q.options[i] as string),
      correct: order.indexOf(q.correct),
    },
  ];
}

/**
 * A past Interview again, in the page alone: no agent, nothing saved.
 * Graded at once, like the website's demo.
 */
export function useRetake(record: RunRecord, onExit: () => void): Source {
  const before = stateFromEvents(record.events);
  const questions = before.questions.flatMap(fresh);
  const state = ref<PageState>(HOME);
  const apply = (event: NewRecordEvent) => {
    state.value = applyEvent(state.value, { ...event, at: '' } as RecordEvent);
  };
  if (before.run) apply({ type: 'started', ...before.run, count: questions.length });
  apply({ type: 'questions', questions });

  return {
    state,
    busy: ref(false),
    error: ref(''),
    file: async () => undefined,
    async answer({ questionId, choice }) {
      apply({ type: 'answered', questionId, ...(choice !== undefined && { choice }) });
      if (state.value.questions.every((q) => q.answer))
        apply({ type: 'ended', reason: 'completed' });
    },
    hint: async (questionId) => apply({ type: 'hinted', questionId }),
    end: async () => apply({ type: 'ended', reason: 'ended_early' }),
    exit: async () => onExit(),
    next: async () => {},
  };
}

/** Whether a record can be retaken: an Interview with at least one Question. */
export const canRetake = (record: RunRecord) => {
  const s = stateFromEvents(record.events);
  return s.run?.mode === 'interview' && s.questions.some((q) => q.correct !== undefined);
};
