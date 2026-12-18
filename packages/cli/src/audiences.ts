import { AUDIENCES, type Audience } from '@codebroil/shared'

/** Most words a Strong answer may have, per Audience (the same limits as a Recap Topic part). */
export const WORD_LIMIT: Record<Audience, number> = {
  non_developer: 120,
  junior_dev: 200,
  mid_level_dev: 300,
  senior_dev: 400,
  recruiter: 150,
}

export const HINT_WORD_LIMIT = 40

const STYLE: Record<Audience, { asks: string; good: string }> = {
  non_developer: {
    asks: 'You are someone who does not write code. Ask what this part does for the people who use the app and why it matters. Never ask about syntax or implementation details.',
    good: 'Plain everyday words, real-life examples, no unexplained jargon. Jargon the user does not explain counts against the Answer.',
  },
  junior_dev: {
    asks: 'You are a junior developer. Ask the user to walk you through what the code does, step by step: what happens first, what calls what, where the data goes.',
    good: 'A correct flow in basic terms, in the right order.',
  },
  mid_level_dev: {
    asks: 'You are a mid-level developer. Ask why this approach was chosen, what breaks if something changes, and how it is or would be tested.',
    good: 'Real reasons for the choice, concrete consequences of a change, and a sensible way to test it.',
  },
  senior_dev: {
    asks: 'You are a senior developer. Ask about scale, failure cases, edge cases and trade-offs: what happens under load, when a dependency fails, or with bad input.',
    good: 'Precise terms, named trade-offs, and failure cases that are actually possible in this code.',
  },
  recruiter: {
    asks: 'You are a recruiter. Ask for the story behind the work: the problem, the key choices, the hardest part, and what the user would change now.',
    good: 'A clear, honest story: problem, choice, result. Concrete details over buzzwords.',
  },
}

/** The rules the agent follows for the chosen Audience, sent once with the started event. */
export function rulesFor(audience: Audience): string {
  const { label } = AUDIENCES[audience]
  const { asks, good } = STYLE[audience]
  return [
    `Audience: ${label}.`,
    `How to ask: ${asks} Every Question is about specific lines of the user's code; cite them.`,
    `A good Answer for this Audience: ${good}`,
    'Verdicts: "good" = correct and on point for this Audience; "partly_right" = the right idea with a gap or a mistake; "weak" = wrong, off point, or does not answer the Question.',
    'Never grade on length: a short, precise Answer can be "good", and a long Answer that misses the point is not.',
    'If the user answers in another language, grade the content and write everything back in English.',
    `Hints: at most one per Question, at most ${HINT_WORD_LIMIT} words, pitched at this Audience. A Hint never changes the Verdict.`,
    `Strong answers: pitched at this Audience, at most ${WORD_LIMIT[audience]} words.`,
  ].join('\n')
}
