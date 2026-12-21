import { AUDIENCES, type Audience, type Run } from '@codebroil/shared'

/** Upper limits, the same for every Audience: the level changes the words and the depth. */
export const LIMITS = {
  question: 40,
  option: 20,
  quizExplanation: 60,
  /** The main point of a Step, before its sections. */
  stepExplanation: 110,
  stepSection: 90,
  /** Lines of code marked in one file. More than that means the whole file. */
  citedLines: 120,
  keyTermMeaning: 20,
} as const

const VOICE: Record<Audience, { words: string; about: string; depth: string }> = {
  non_developer: {
    words:
      'Everyday words only. No programming terms, function names or syntax, in questions, options or explanations.',
    about:
      'what this part does for the people who use the app, and what they would notice if it broke',
    depth: 'What each file is for and what it gives the user. Never how its lines work.',
  },
  junior_dev: {
    words: 'Simple programming words (function, array, request). Explain anything rarer.',
    about: 'what the code does step by step, what calls what, and what a value is at some point',
    depth:
      'Walk through the main functions of a file in the order they run, and name the files that call it.',
  },
  mid_level_dev: {
    words: 'Normal developer vocabulary: patterns, APIs, async, state, testing.',
    about: 'why it is built this way, what breaks if a line changes, and how to test it',
    depth: 'Responsibilities, boundaries between files, data flow, and the reasons for them.',
  },
  senior_dev: {
    words: 'Precise technical vocabulary: concurrency, invariants, failure modes, complexity.',
    about: 'trade-offs, race conditions, edge cases, failure handling and behaviour at scale',
    depth: 'Contracts between files, coupling, invariants, failure paths, and the weak spots.',
  },
  recruiter: {
    words: 'Plain business words. Name a technology only when it matters to the story.',
    about: 'the problem solved, the key choices, the hard part and the result',
    depth: 'The role of each file in the product and why it was worth building.',
  },
}

/** Most Questions or Steps that may be about some lines only: the user must know the whole. */
export function maxDetails(count: number, files: number): number {
  return Math.floor(count * (files > 1 ? 0.4 : 0.7))
}

const LISTED_FILES = 300

/** What the agent must follow, sent once with the started event. */
export function rulesFor(run: Run, files: { file: string; lines: number }[]): string {
  const { audience, mode, count, every, basedOn } = run
  const { words, about, depth } = VOICE[audience]
  const several = files.length > 1
  const shared = [
    'Goal: afterwards the user can say what this part of their app is for, what each file is responsible for, and how the files work together. Knowing single functions is not enough.',
    `Audience: ${AUDIENCES[audience].label}. Ask about or explain ${about}.`,
    `Words: ${words}`,
    `Depth: ${depth}`,
    basedOn
      ? 'Read the files basedOn names completely, and others in scope when you need them. Claim only what you saw in the code.'
      : 'Read every file in scope completely before writing about it, and only those. Claim only what you saw in the code.',
    `Citing: leave out the lines to show a whole file, which is right for overview and file. For detail cite the function or block, up to ${LIMITS.citedLines} lines. The user can always scroll through the whole file. Use alsoSee for the other files involved.`,
    'English. Straight to the point: no intro, no filler.',
  ]
  const mix = basedOn
    ? []
    : [
        several
          ? `Go from broad to narrow. Start with kind overview (what the part is for, which file does what, what happens from a user's action to the result), then kind file, then kind detail. At most ${maxDetails(count, files.length)} of ${count} may be detail.`
          : `Start with kind file: what the file is responsible for and who uses it. Then go through it from top to bottom with kind detail, at most ${maxDetails(count, 1)} of ${count}.`,
        every
          ? `The user asked for every file: each file below must be cited at least once, in citation or alsoSee. Give important files their own; group small, similar or test files.`
          : several
            ? 'There may be more files than places: choose the files the part could not work without.'
            : '',
        `Files in scope (lines): ${files
          .slice(0, LISTED_FILES)
          .map((f) => `${f.file} (${f.lines})`)
          .join(
            ', ',
          )}${files.length > LISTED_FILES ? `, and ${files.length - LISTED_FILES} more` : ''}`,
      ].filter(Boolean)
  const own =
    mode === 'interview'
      ? [
          `Write ${count} quiz questions with add_questions. Send the first 3 to 5 as soon as you can so the user can begin, then batches of up to 10.`,
          'overview asks about the whole: which file has which job, what happens across files, where a new feature would go. file asks about one whole file: its responsibility, what it leaves to others, who depends on it, what stops working without it. detail asks about a function that matters to the whole.',
          `Limits: question ${LIMITS.question} words, each option ${LIMITS.option} words, explanation 25 to ${LIMITS.quizExplanation} words.`,
          'Make them hard and tricky. Wrong options must be things a person who only skimmed the code would believe: the job of a neighbouring file, true of similar code but not of this one, right effect with the wrong cause, or off by one detail.',
          'Exactly one option is correct, and the cited code must prove it. Never ask for an opinion.',
          'All four options have the same length, tone and precision. No jokes, no "all of the above", no "always"/"never" giveaways. The question must not give the answer away.',
          'Never repeat a question.',
        ]
      : [
          `Write ${count} steps with add_steps, in the order that is easiest to learn. Send the first 2 or 3 as soon as you can, then batches of up to 10.`,
          'Each step has an explanation (the main point) and sections with a short heading each:',
          '- overview: explanation says what the part is for. Sections such as "The files", "How they work together", "Follow one action".',
          '- file: explanation says what the file is responsible for and why it exists. Sections such as "What is inside", "How it works", "Works with", "Without it".',
          '- detail: explanation says what the lines do for the file. Sections such as "How it works", "Why this way".',
          `Length: overview and file 150 to 280 words in total with 3 or 4 sections, detail 90 to 170 words with 1 or 2. Never over ${LIMITS.stepExplanation} words in an explanation or ${LIMITS.stepSection} in a section. Short sentences. In sections, a line starting with "- " is a list item.`,
          `At most 2 key terms per step, each meaning ${LIMITS.keyTermMeaning} words. Skip key terms this Audience knows.`,
        ]
  return [...shared, ...mix, ...own].join('\n')
}
