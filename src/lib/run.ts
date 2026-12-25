/**
 * run.ts — A simulation prepared for display.
 *
 * The simulator reports configurations. The views also need to know which
 * transitions were taken between them, which symbols on the stack stayed where
 * they were, and where the tape sits when it grows to the left.
 */

import type { State, Transition } from './automaton'
import type { SimulationResult, SimulationStep } from './automatonSimulator'
import type { AutomatonType } from './automatonTypes'

export interface Move {
  transitionId: string
  from: string
  to: string
  /** What was read, shown on the token that travels along the transition. */
  symbol: string
}

export interface StackItem {
  /** Stays the same for as long as the symbol lies on the stack. */
  id: number
  symbol: string
}

export interface Frame extends SimulationStep {
  states: string[]
  /** The transitions that led here; several at once only in an NFA. */
  moves: Move[]
  stackItems: StackItem[]
  /** Position of the first tape cell; negative once the tape grew to the left. */
  tapeStart: number
}

export interface Run {
  type: AutomatonType
  input: string
  frames: Frame[]
  accepted: boolean
  /** The run ended early because no transition was possible. */
  blocked: boolean
  /** Other paths were possible, and none of them accepts. */
  isOneOfSeveralPaths: boolean
}

export function buildRun(
  automaton: { type: AutomatonType; states: State[]; transitions: Transition[] },
  result: SimulationResult,
): Run {
  const { type } = automaton
  const last = result.steps[result.steps.length - 1]
  // When no transition is possible, the simulator repeats the last configuration.
  const repeats = !!last?.isStuck && result.steps.length > 1
  const steps = repeats ? result.steps.slice(0, -1) : result.steps

  let nextItem = 0
  let previous: Frame | null = null
  const frames = steps.map((step) => {
    const before: Frame | null = previous
    const frame: Frame = {
      ...step,
      states: [step.currentState].flat(),
      moves: before ? movesBetween(before, step) : [],
      stackItems: [],
      tapeStart: before?.tapeStart ?? 0,
    }

    const stack = step.stack ?? []
    const kept = before?.stackItems ?? []
    let same = 0
    while (same < stack.length && kept[same]?.symbol === stack[same]) same++
    frame.stackItems = stack.map((symbol, i) => (i < same ? kept[i]! : { id: nextItem++, symbol }))

    if (before?.headPosition === 0 && step.transition?.tmMove === 'L') frame.tapeStart--

    previous = frame
    return frame
  })

  function movesBetween(before: Frame, step: SimulationStep): Move[] {
    if (type === 'NFA') {
      const symbol = before.remainingInput.charAt(0)
      return automaton.transitions
        .filter((t) => t.symbol === symbol && before.states.includes(t.from))
        .map((t) => ({ transitionId: t.id, from: t.from, to: t.to, symbol }))
    }
    const t = step.transition
    if (!t) return []
    const read = (type === 'PDA' ? t.pdaInput : t.symbol) || 'ε'
    return [{ transitionId: t.id, from: t.from, to: t.to, symbol: read === '□' ? '#' : read }]
  }

  const end = frames[frames.length - 1]
  const isFinal = (id: string) => !!automaton.states.find((s) => s.id === id)?.isFinal
  return {
    type,
    input: result.input,
    frames,
    accepted: result.accepted,
    isOneOfSeveralPaths: !!result.isOneOfSeveralPaths,
    // A Turing machine halts in a final state on purpose.
    blocked: !!last?.isStuck && !(type === 'TM' && !!end?.states.some(isFinal)),
  }
}

/** The states the verdict is based on. */
export function decidingStates(run: Run, states: State[]): string[] {
  const end = run.frames[run.frames.length - 1]
  if (!end) return []
  const finals = end.states.filter((id) => states.find((s) => s.id === id)?.isFinal)
  // A pushdown automaton may also accept in any state by emptying its stack.
  return run.accepted && finals.length ? finals : end.states
}

// ---------------------------------------------------------------------------
// All paths of an NFA
// ---------------------------------------------------------------------------

/**
 * accepting: leads to the final state that accepts the word.
 * ended: reads the whole word but ends elsewhere.
 * dead: gets stuck before the word is read.
 */
export type PathFate = 'accepting' | 'ended' | 'dead'

/**
 * What becomes of each state in each step. Paths that meet in the same state at
 * the same step continue identically, so they are treated as one; otherwise the
 * number of paths could double with every symbol.
 */
export function pathFates(run: Run, states: State[]): Map<string, PathFate>[] {
  const fates: Map<string, PathFate>[] = []
  const accepting = new Set(run.accepted ? decidingStates(run, states) : [])
  for (let i = run.frames.length - 1; i >= 0; i--) {
    const next = fates[0]
    const fate = (id: string): PathFate => {
      if (!next) return accepting.has(id) ? 'accepting' : run.blocked ? 'dead' : 'ended'
      const following = run.frames[i + 1]!.moves.filter((m) => m.from === id).map((m) => next.get(m.to))
      if (following.includes('accepting')) return 'accepting'
      return following.includes('ended') ? 'ended' : 'dead'
    }
    fates.unshift(new Map(run.frames[i]!.states.map((id) => [id, fate(id)])))
  }
  return fates
}
