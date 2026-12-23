import {
  type AnswerInput,
  HOME,
  type Mode,
  type PageState,
  type StartChoice,
} from '@codebroil/shared';
import { type InjectionKey, onMounted, onUnmounted, type Ref, ref } from 'vue';
import {
  fetchFile,
  fetchState,
  postAnswer,
  postEnd,
  postExit,
  postHint,
  postNext,
  postStart,
} from './api';

/** Where the screens get their state and send user actions: the live server or the website's demo. */
export interface Source {
  state: Ref<PageState>;
  busy: Ref<boolean>;
  error: Ref<string>;
  answer(input: AnswerInput): Promise<void>;
  /** Show the open Question's hint, for HINT_COST points. */
  hint(questionId: string): Promise<void>;
  /** All lines of a cited file; undefined when only the excerpt can be shown. */
  file(path: string): Promise<string[] | undefined>;
  end(): Promise<void>;
  /** Back to the main page, at any time. */
  exit(): Promise<void>;
  /** Start the run built on this one. */
  next(mode: Mode): Promise<void>;
  /** Start any new run, from the result. Missing where only the run built on this one can follow. */
  start?(choice: StartChoice): Promise<void>;
}

/** Reads whole files for the code windows. Not provided in the history: the file may have changed. */
export const READ_FILE: InjectionKey<Source['file']> = Symbol('read file');

export interface LiveSource extends Source {
  start(choice: StartChoice): Promise<void>;
}

/** For an agent that stopped listening while the user was on the page. */
export const WAKE_PROMPT = 'Continue CodeBroil: call wait_for_user.';

export const nextPrompt = (mode: Mode, recordId: string) =>
  `Use CodeBroil: call start_session with mode "${mode}" and from "${recordId}".`;

/** The local CodeBroil server, polled once a second. Call inside a component's setup. */
export function useLiveSource(): LiveSource {
  const state = ref<PageState>(HOME);
  const busy = ref(false);
  const error = ref('');
  let actions = 0;

  async function refresh() {
    const before = actions;
    try {
      const fresh = await fetchState();
      // A poll sent before a click must not undo what the click showed.
      if (before === actions && !busy.value) state.value = fresh;
      if (error.value === LOST) error.value = '';
    } catch {
      error.value = LOST;
    }
  }

  async function run(action: () => Promise<PageState>) {
    if (busy.value) return;
    busy.value = true;
    actions++;
    try {
      state.value = await action();
      error.value = '';
    } catch (e) {
      error.value = (e as Error).message;
    } finally {
      busy.value = false;
    }
  }

  let timer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    refresh();
    timer = setInterval(refresh, 1000);
  });
  onUnmounted(() => clearInterval(timer));

  return {
    state,
    busy,
    error,
    start: (choice) => run(() => postStart(choice)),
    file: (path) => fetchFile(path).catch(() => undefined),
    answer: (input) => run(() => postAnswer(input)),
    hint: (questionId) => run(() => postHint(questionId)),
    end: () => run(postEnd),
    exit: () => run(postExit),
    next: (mode) => run(() => postNext(mode)),
  };
}

const LOST = 'Lost connection. Is your agent still running?';
