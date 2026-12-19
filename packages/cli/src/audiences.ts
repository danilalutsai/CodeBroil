import { AUDIENCES, type Audience, type Mode } from '@codebroil/shared'

/** People skim. These hold for every Audience: the level changes the words, not how many. */
export const LIMITS = {
  question: 30,
  option: 18,
  quizExplanation: 35,
  /** Lines of code shown beside one Question or Step. */
  citedLines: 20,
  keyTermMeaning: 15,
  noteComment: 20,
} as const

/** Most words in one Learn explanation. */
export const STEP_WORDS: Record<Audience, number> = {
  non_developer: 40,
  junior_dev: 50,
  mid_level_dev: 55,
  senior_dev: 60,
  recruiter: 40,
}

const VOICE: Record<Audience, { words: string; about: string }> = {
  non_developer: {
    words:
      'Everyday words only. No programming terms, function names or syntax, in questions, options or explanations.',
    about:
      'what this part does for the people who use the app, and what they would notice if it broke',
  },
  junior_dev: {
    words: 'Simple programming words (function, array, request). Explain anything rarer.',
    about: 'what the code does step by step, what calls what, and what a value is at some point',
  },
  mid_level_dev: {
    words: 'Normal developer vocabulary: patterns, APIs, async, state, testing.',
    about: 'why it is built this way, what breaks if a line changes, and how to test it',
  },
  senior_dev: {
    words: 'Precise technical vocabulary: concurrency, invariants, failure modes, complexity.',
    about: 'trade-offs, race conditions, edge cases, failure handling and behaviour at scale',
  },
  recruiter: {
    words: 'Plain business words. Name a technology only when it matters to the story.',
    about: 'the problem solved, the key choices, the hard part and the result',
  },
}

/** What the agent must follow, sent once with the started event. */
export function rulesFor(audience: Audience, mode: Mode, count: number): string {
  const { words, about } = VOICE[audience]
  const shared = [
    `Audience: ${AUDIENCES[audience].label}. Ask about or explain ${about}.`,
    `Words: ${words}`,
    `Read only the code in scope. Cite at most ${LIMITS.citedLines} lines each: the few that matter.`,
    'English. Straight to the point: no intro, no filler, one idea at a time.',
  ]
  const own =
    mode === 'interview'
      ? [
          `Write ${count} quiz questions with add_questions. Send the first 3 to 5 quickly so the user can begin, then batches of up to 10.`,
          `Limits: question ${LIMITS.question} words, each option ${LIMITS.option} words, explanation ${LIMITS.quizExplanation} words.`,
          'Make them hard and tricky. Wrong options must be things a person who only skimmed the code would believe: true of similar code but not of this one, right effect with the wrong cause, or off by one detail.',
          'Exactly one option is correct, and the cited code must prove it. Never ask for an opinion.',
          'All four options have the same length, tone and precision. No jokes, no "all of the above", no "always"/"never" giveaways. The question must not give the answer away.',
          'Spread the questions over different parts of the scope. Never repeat one.',
          `Notes: the user may add a Note to an answer. On note_added call grade_note. Accept only if the Note is correct and adds something the chosen option does not say. Length does not matter. Comment in at most ${LIMITS.noteComment} words.`,
        ]
      : [
          `Write ${count} steps with add_steps, in the order that is easiest to learn. Send the first 3 to 5 quickly, then batches of up to 10.`,
          `Limits: explanation ${STEP_WORDS[audience]} words (2-3 short sentences), at most 2 key terms per step, each meaning ${LIMITS.keyTermMeaning} words. Skip key terms this Audience knows.`,
          'Each step teaches one thing about the cited lines. Say the most important thing first.',
        ]
  return [...shared, ...own].join('\n')
}
