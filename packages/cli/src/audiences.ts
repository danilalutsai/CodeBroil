import { AUDIENCES, type Audience, type Focus, type Run } from '@codebroil/shared';

/** Upper limits, the same for every Audience: the level changes the words and the depth. */
export const LIMITS = {
  question: 40,
  option: 20,
  quizExplanation: 60,
  hint: 30,
  /** The main point of a Step, before its sections. */
  stepExplanation: 110,
  stepSection: 90,
  keyTermMeaning: 20,
} as const;

/** Lines one citation may mark: a whole function for Architecture, a few lines for Syntax. */
export const citedLinesMax = (focus: Focus | undefined) => (focus === 'syntax' ? 40 : 120);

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
};

const LISTED_FILES = 300;

/** What the agent must follow, sent once with the started event. */
export function rulesFor(run: Run, files: { file: string; lines: number }[]): string {
  const { audience, mode, count, basedOn } = run;
  const focus = run.focus ?? 'architecture';
  const { words, about, depth } = VOICE[audience];
  const several = files.length > 1;
  const architecture = focus === 'architecture';
  const shared = [
    architecture
      ? 'Focus: Architecture. Afterwards the user can say what this part of their app is for, what each file is responsible for, what it is built on, and how the files work together. Not single lines: whole files and the links between them.'
      : 'Focus: Syntax. Afterwards the user can read the important lines of this part and say exactly what they do and why they are written that way: language features, library calls, data shapes, control flow.',
    `Audience: ${AUDIENCES[audience].label}. Ask about or explain ${about}.`,
    `Words: ${words}`,
    architecture ? `Depth: ${depth}` : '',
    basedOn
      ? 'Read the files basedOn names completely, and others in scope when you need them. Claim only what you saw in the code.'
      : 'Read every file in scope completely before writing about it, and only those. Claim only what you saw in the code.',
    architecture
      ? `Citing: the page shows each cited file whole and marks the cited lines, so the user reads what matters and scrolls for the rest. Always give startLine and endLine: the part your question or explanation is about (exports, the main function, the wiring), up to ${citedLinesMax(focus)} lines. Use alsoSee for the other files involved, also with the lines that matter. Only when the part cannot be understood without it, alsoSee may show a related file from outside the part, such as the one that calls it.`
      : `Citing: always give startLine and endLine around the few lines you ask about or explain, up to ${citedLinesMax(focus)}. The page marks them inside the whole file. Use alsoSee only when another file is needed to understand them.`,
    'English. Straight to the point: no intro, no filler.',
  ];
  const mix = basedOn
    ? []
    : [
        architecture
          ? several
            ? 'Every one is kind overview or file. Start with overview (what the part is for, what it is built on, which file does what, what happens from a user action to the result), then go file by file, with overview again where files work together.'
            : 'Every one is kind file: what it is responsible for, who uses it, what it relies on, and its main parts.'
          : 'Every one is kind detail. Pick the lines that matter most and are easy to misread. Go through the files in a sensible order, not always the first lines of a file.',
        several && architecture
          ? 'Most important first: the files the part could not work without (entry points, core logic, the wiring between files, where data lives) and how the project is constructed (what it is built on, how files depend on each other). Less important files (small helpers, config, tests, types) only when places are left, grouped. Never spend one on a minor file while an important one is missing. The user can pick minor files on their own if they want them.'
          : '',
        `Files in scope (lines): ${files
          .slice(0, LISTED_FILES)
          .map((f) => `${f.file} (${f.lines})`)
          .join(
            ', ',
          )}${files.length > LISTED_FILES ? `, and ${files.length - LISTED_FILES} more` : ''}`,
      ];
  const own =
    mode === 'interview'
      ? [
          `Write ${count} quiz questions with add_questions. Send the first 3 to 5 as soon as you can so the user can begin, then batches of up to 10.`,
          architecture
            ? 'overview asks about the whole: which file has which job, what happens across files, what the part is built on, where a new feature would go. file asks about one file: its responsibility, what it leaves to others, who depends on it, what stops working without it.'
            : 'Ask what the marked lines do or return, what a value is at some point, why this syntax or call is used, or what changes if a line changes.',
          `Limits: question ${LIMITS.question} words, each option ${LIMITS.option} words, explanation 25 to ${LIMITS.quizExplanation} words, hint up to ${LIMITS.hint} words.`,
          'Make them hard and tricky. Wrong options must be things a person who only skimmed the code would believe: the job of a neighbouring file, true of similar code but not of this one, right effect with the wrong cause, or off by one detail.',
          'Exactly one option is correct, and the cited code must prove it. Never ask for an opinion.',
          'All four options have the same length, tone and precision. No jokes, no "all of the above", no "always"/"never" giveaways. The question must not give the answer away.',
          'Each question has a hint the user can buy for 0.25 points: where to look or what to think about, enough to work it out. Never the answer, and never by ruling options out.',
          'Never repeat a question.',
        ]
      : [
          `Write ${count} steps with add_steps, in the order that is easiest to learn. Send the first 2 or 3 as soon as you can, then batches of up to 10.`,
          'Each step has an explanation (the main point) and sections with a short heading each:',
          ...(architecture
            ? [
                '- overview: explanation says what the part is for. Sections such as "The files", "Built on", "How they work together", "Follow one action".',
                '- file: explanation says what the file is responsible for and why it exists. Sections such as "What is inside", "How it works", "Works with", "Without it".',
                `Length: 150 to 280 words in total with 3 or 4 sections.`,
              ]
            : [
                '- detail: explanation says what the marked lines do for the file. Sections such as "Line by line", "The syntax", "Why this way".',
                'Length: 90 to 170 words in total with 1 or 2 sections.',
              ]),
          `Never over ${LIMITS.stepExplanation} words in an explanation or ${LIMITS.stepSection} in a section. Short sentences. In sections, a line starting with "- " is a list item.`,
          `At most 2 key terms per step, each meaning ${LIMITS.keyTermMeaning} words. Skip key terms this Audience knows.`,
        ];
  return [...shared, ...mix, ...own].filter(Boolean).join('\n');
}
