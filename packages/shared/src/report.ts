import type { Outcome, PageState, StudyAdvice, Topic, Verdict } from './index.js'

/** A Topic's colour on the Confidence map. */
export type TopicColor = 'green' | 'yellow' | 'red' | 'skipped' | 'grey'

export interface TopicResult extends Topic {
  color: TopicColor
  outcomes: Outcome[]
}

export interface StudyItem {
  topic: string
  color: TopicColor
  advice?: StudyAdvice
}

export interface Report {
  ended: 'completed' | 'ended_early' | 'abandoned'
  /** Questions that got an Outcome, and how many were planned. */
  reached: number
  planned: number
  topics: TopicResult[]
  studyNext: StudyItem[]
  outcomes: Outcome[]
}

const RANK: Record<Verdict, number> = { weak: 0, partly_right: 1, good: 2 }
const COLOR: Record<Verdict, TopicColor> = { weak: 'red', partly_right: 'yellow', good: 'green' }

/** Several Verdicts on one Topic: the worst one decides the colour. */
export function topicColor(outcomes: Outcome[]): TopicColor {
  const verdicts = outcomes.flatMap((o) => (o.verdict ? [o.verdict] : []))
  if (verdicts.length) {
    const worst = verdicts.reduce((a, b) => (RANK[b] < RANK[a] ? b : a))
    return COLOR[worst]
  }
  return outcomes.length ? 'skipped' : 'grey'
}

/**
 * The Report of an Interview, or undefined when it has no Outcome.
 * Study next: red Topics, then skipped (including any Topic with a Skipped Outcome), then yellow.
 */
export function buildReport(state: PageState, abandoned = false): Report | undefined {
  const outcomes = state.outcomes ?? []
  if (!outcomes.length || !state.topics || !state.interview) return undefined

  const topics: TopicResult[] = state.topics.map((t) => {
    const mine = outcomes.filter((o) => o.topic === t.name)
    return { ...t, color: topicColor(mine), outcomes: mine }
  })

  const group = (t: TopicResult): number | undefined => {
    if (t.color === 'red') return 0
    if (t.color === 'skipped' || t.outcomes.some((o) => o.skipped)) return 1
    if (t.color === 'yellow') return 2
    return undefined
  }
  const studyNext = topics
    .flatMap((t) => {
      const g = group(t)
      return g === undefined ? [] : [{ t, g }]
    })
    .sort((a, b) => a.g - b.g)
    .map(({ t }) => {
      const advice = abandoned ? undefined : state.advice?.find((a) => a.topic === t.name)
      return { topic: t.name, color: t.color, ...(advice && { advice }) }
    })

  return {
    ended: abandoned ? 'abandoned' : (state.ended ?? 'ended_early'),
    reached: outcomes.length,
    planned: state.interview.count ?? outcomes.length,
    topics,
    studyNext,
    outcomes,
  }
}
