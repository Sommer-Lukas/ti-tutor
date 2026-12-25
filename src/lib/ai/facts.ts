/**
 * facts.ts — Everything the simulator can say for certain about a test case.
 *
 * Small language models are unreliable at running automata, so they never have
 * to: these facts are computed here, shown to the user as they are, and handed
 * to the model as the basis for its explanation.
 */

import { getTransitionLabel } from '../automaton'
import type { AutomatonProject, State } from '../automaton'
import { AutomatonSimulator } from '../automatonSimulator'
import type { SimulationResult } from '../automatonSimulator'
import type { AutomatonType, TMHeadEnd } from '../automatonTypes'

export type Automaton = Pick<AutomatonProject, 'type' | 'states' | 'transitions' | 'pdaConfig'>

export interface TestInput {
  input: string
  expectedAccepted: boolean
  expectedOutput?: string
  tmHeadEnd?: TMHeadEnd
}

/** One configuration on the way through the automaton. */
export interface TraceStep {
  /** What led here, e.g. "a"; empty for the start configuration. */
  via: string
  stateIds: string[]
  label: string
}

export interface Facts {
  test: TestInput
  accepted: boolean
  passed: boolean
  trace: TraceStep[]
  /** Set if the run stopped early: the symbol without a transition (DFA and NFA). */
  missing: string | null
  /** True if the trace was shortened to its last steps. */
  shortened: boolean
  /** Why the run ended the way it did, in one or two sentences. */
  reason: string
}

const TRACE_LIMIT = 14

export const word = (input: string) => (input === '' ? 'ε (leeres Wort)' : `„${input}“`)
const verdict = (accepted: boolean) => (accepted ? 'akzeptiert' : 'abgelehnt')
const showBlank = (text: string) => text.replace(/□/g, '#')

const simulatorFor = (a: Automaton) =>
  new AutomatonSimulator(a.states, a.transitions, a.type, a.type === 'PDA' ? a.pdaConfig : undefined)

export const run = (a: Automaton, test: TestInput) =>
  simulatorFor(a).runTests([{ ...test, expected: test.expectedAccepted }])[0]!

const labelOf = (states: State[], id: string) => states.find((s) => s.id === id)?.label ?? id
const labelsOf = (a: Automaton, ids: string[]) => {
  const labels = ids.map((id) => labelOf(a.states, id))
  return a.type === 'NFA' ? `{${labels.join(', ')}}` : labels.join(', ')
}

const idsOf = (state: string | string[] | null) => (state === null ? [] : [state].flat())

function viaOf(a: Automaton, result: SimulationResult, index: number): string {
  if (index === 0) return ''
  const step = result.steps[index]!
  if (a.type === 'DFA' || a.type === 'NFA') return result.steps[index - 1]!.remainingInput.charAt(0)
  // PDA and TM steps carry the transition that was taken.
  return step.transition ? showBlank(getTransitionLabel(step.transition, a.type)) : ''
}

function reasonOf(a: Automaton, result: SimulationResult, test: TestInput, trace: TraceStep[]): string {
  const last = result.steps[result.steps.length - 1]
  const end = trace[trace.length - 1]
  const finals = a.states.filter((s) => s.isFinal).map((s) => s.label)
  const finalsText = finals.length ? `Endzustände: ${finals.join(', ')}.` : 'Es gibt keinen Endzustand.'
  if (!last || !end) return result.error ?? ''
  const endsInFinal = end.stateIds.some((id) => a.states.find((s) => s.id === id)?.isFinal)

  if (a.type === 'DFA' || a.type === 'NFA') {
    if (last.remainingInput !== '') {
      const symbol = last.remainingInput.charAt(0)
      const missing = `In ${end.label} fehlt ein Übergang für „${symbol}“, deshalb bleibt der Automat dort stehen.`
      return test.expectedAccepted
        ? missing
        : `${missing} Das Ablehnen ist richtig, aber der Automat muss jedes Wort vollständig lesen können. Dafür braucht ${end.label} einen Übergang für „${symbol}“.`
    }
    if (result.accepted) {
      return `Das Wort ist vollständig gelesen und der Automat steht in ${end.label}. ${a.type === 'NFA' ? 'Darunter ist ein Endzustand.' : 'Das ist ein Endzustand.'}`
    }
    return `Das Wort ist vollständig gelesen, aber der Automat steht in ${end.label} und das ist kein Endzustand. ${finalsText}`
  }

  if (a.type === 'PDA') {
    const stack = [...(last.stack ?? [])].reverse().join('') || 'leer'
    const rest = last.remainingInput || 'nichts'
    return `Der Automat endet in ${end.label} (${endsInFinal ? 'Endzustand' : 'kein Endzustand'}). Noch nicht gelesen: ${rest}. Keller von oben nach unten: ${stack}. ${finalsText}`
  }

  const tape = showBlank((result.finalTape ?? last.tape ?? []).join('')).replace(/^#+|#+$/g, '')
  return [
    `Die Maschine hält in ${end.label} (${endsInFinal ? 'Endzustand' : 'kein Endzustand'}).`,
    `Band am Ende: ${tape || 'leer'}, erwartet: ${test.expectedOutput || 'leer'}.`,
    // The simulator's message about a wrong output would only repeat the line above.
    result.error?.startsWith('Output passt nicht') ? '' : showBlank(result.error ?? ''),
  ]
    .filter(Boolean)
    .join(' ')
}

/** Runs the test case and collects what happened. */
export function collectFacts(a: Automaton, test: TestInput): Facts {
  const result = run(a, test)
  // When it gets stuck, the simulator repeats the last configuration as an extra step.
  const last = result.steps[result.steps.length - 1]
  const repeated = last?.isStuck && result.steps.length > 1 ? 1 : 0
  const steps = result.steps.slice(0, result.steps.length - repeated)
  const full = steps.map<TraceStep>((step, i) => {
    const stateIds = idsOf(step.currentState)
    return { via: viaOf(a, result, i), stateIds, label: labelsOf(a, stateIds) }
  })
  return {
    test: { ...test },
    accepted: result.accepted,
    passed: result.passed,
    missing:
      (a.type === 'DFA' || a.type === 'NFA') && last?.remainingInput ? last.remainingInput.charAt(0) : null,
    trace: full.slice(-TRACE_LIMIT),
    shortened: full.length > TRACE_LIMIT,
    reason: reasonOf(a, result, test, full),
  }
}

const TYPE_NAMES: Record<AutomatonType, string> = {
  DFA: 'deterministischer endlicher Automat (DEA)',
  NFA: 'nichtdeterministischer endlicher Automat (NEA)',
  PDA: 'Kellerautomat, Übergänge als (Eingabe,Kellerspitze)/Push',
  TM: 'Turingmaschine, Übergänge als Lesen/Schreiben oder Lesen/Kopfbewegung, # ist leer',
}

/** The automaton as text for the model. */
export function describeAutomaton(a: Automaton): string {
  const names = (list: State[]) => list.map((s) => s.label).join(', ') || 'keine'
  return [
    `Typ: ${TYPE_NAMES[a.type]}`,
    `Zustände: ${names(a.states)}`,
    `Startzustand: ${names(a.states.filter((s) => s.isStart))}`,
    `Endzustände: ${names(a.states.filter((s) => s.isFinal))}`,
    'Übergänge:',
    ...a.transitions.map(
      (t) =>
        `${labelOf(a.states, t.from)} --${showBlank(getTransitionLabel(t, a.type)) || '?'}--> ${labelOf(a.states, t.to)}`,
    ),
  ].join('\n')
}

export const describeTrace = (facts: Facts) =>
  (facts.shortened ? '… ' : '') +
  facts.trace.map((s, i) => (s.via && (i || facts.shortened) ? `--${s.via}--> ${s.label}` : s.label)).join(' ') +
  (facts.missing ? ` --${facts.missing}--> kein Übergang` : '')

export const describeFacts = (facts: Facts) =>
  [
    `Wort: ${word(facts.test.input)}`,
    facts.accepted === facts.test.expectedAccepted
      ? `Ergebnis: ${verdict(facts.accepted)}, das ist richtig.${facts.passed ? '' : ' Der Test schlägt trotzdem fehl, siehe Grund.'}`
      : `Ergebnis: ${verdict(facts.accepted)}, es müsste aber ${verdict(facts.test.expectedAccepted)} werden.`,
    `Ablauf: ${describeTrace(facts)}`,
    `Grund: ${facts.reason}`,
  ].join('\n')

/** Transitions a DFA lacks to be complete, as "q2 mit b". */
export function missingMoves(a: Automaton): string[] {
  const alphabet = [...new Set(a.transitions.map((t) => t.symbol))].filter(Boolean).sort()
  return a.states.flatMap((s) =>
    alphabet
      .filter((c) => !a.transitions.some((t) => t.from === s.id && t.symbol === c))
      .map((c) => `${s.label} mit ${c}`),
  )
}

/**
 * Words the user mentions in a question ("was passiert bei abba?"), so they can
 * be simulated instead of leaving the answer to the model.
 */
export function wordsInQuestion(question: string, a: Automaton): string[] {
  const alphabet = new Set(
    a.type === 'PDA'
      ? a.transitions.map((t) => t.pdaInput ?? '').filter(Boolean)
      : a.transitions.map((t) => t.symbol).filter((s) => s && s !== '□'),
  )
  const isWord = (text: string) => text !== '' && [...text].every((c) => alphabet.has(c))
  const quoted = [...question.matchAll(/["„“”'‚‘’`]([^"„“”'‚‘’`\s]+)["„“”'‚‘’`]/g)].map((m) => m[1]!)
  const bare = question.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1)
  return [...new Set([...quoted, ...bare].filter(isWord))].slice(0, 3)
}

/** All short words with their result, or an empty list if this cannot be computed. */
export function shortWords(a: Automaton): { word: string; accepted: boolean }[] {
  if (a.type !== 'DFA' && a.type !== 'NFA') return []
  const alphabet = [...new Set(a.transitions.map((t) => t.symbol))].filter(Boolean).sort()
  if (!alphabet.length || !a.states.some((s) => s.isStart)) return []
  const words = ['']
  for (let i = 0; i < words.length && words.length < 300; i++) words.push(...alphabet.map((c) => words[i] + c))
  const simulator = simulatorFor(a)
  return words.map((word) => ({ word, accepted: simulator.accepts(word) }))
}

export interface Examples {
  accepted: string[]
  rejected: string[]
}

/** The shortest accepted and rejected words of a DFA or NFA, found by trying them all. */
export function exampleWords(a: Automaton, count = 6): Examples | null {
  if (a.type !== 'DFA' && a.type !== 'NFA') return null
  const alphabet = [...new Set(a.transitions.map((t) => t.symbol))].filter(Boolean).sort()
  if (!alphabet.length || !a.states.some((s) => s.isStart)) return null
  const simulator = simulatorFor(a)
  const result: Examples = { accepted: [], rejected: [] }
  let words = ['']
  for (let tried = 0; words.length && tried < 1500; ) {
    for (const w of words) {
      const list = simulator.accepts(w) ? result.accepted : result.rejected
      if (list.length < count) list.push(w)
      if (result.accepted.length === count && result.rejected.length === count) return result
      tried++
    }
    words = words.length * alphabet.length > 1500 ? [] : words.flatMap((w) => alphabet.map((c) => w + c))
  }
  return result
}

export const listWords = (words: string[]) => words.map((w) => w || 'ε').join(', ') || 'keine gefunden'

/** Questions about the whole language rather than one word. */
export const asksForLanguage = (question: string) =>
  /was (macht|tut|akzeptiert|erkennt)|sprache|welche w(ö|oe)rter|beispiel/i.test(question)
