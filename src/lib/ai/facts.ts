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
import { tr } from '../i18n'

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

export const word = (input: string) => (input === '' ? tr('ε (leeres Wort)', 'ε (empty word)') : tr(`„${input}“`, `“${input}”`))
const verdict = (accepted: boolean) => (accepted ? tr('akzeptiert', 'accepted') : tr('abgelehnt', 'rejected'))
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
  const finalsText = finals.length ? tr(`Endzustände: ${finals.join(', ')}.`, `Final states: ${finals.join(', ')}.`) : tr('Es gibt keinen Endzustand.', 'There is no final state.')
  if (!last || !end) return result.error ?? ''
  const endsInFinal = end.stateIds.some((id) => a.states.find((s) => s.id === id)?.isFinal)

  if (a.type === 'DFA' || a.type === 'NFA') {
    if (last.remainingInput !== '') {
      const symbol = last.remainingInput.charAt(0)
      const missing = tr(`In ${end.label} fehlt ein Übergang für „${symbol}“, deshalb bleibt der Automat dort stehen.`, `In ${end.label} there is no transition for “${symbol}”, so the automaton stops there.`)
      return test.expectedAccepted
        ? missing
        : tr(`${missing} Das Ablehnen ist richtig, aber der Automat muss jedes Wort vollständig lesen können. Dafür braucht ${end.label} einen Übergang für „${symbol}“.`, `${missing} Rejecting is right, but the automaton must be able to read every word completely. For that, ${end.label} needs a transition for “${symbol}”.`)
    }
    if (result.accepted) {
      return tr(`Das Wort ist vollständig gelesen und der Automat steht in ${end.label}. ${a.type === 'NFA' ? 'Darunter ist ein Endzustand.' : 'Das ist ein Endzustand.'}`, `The word has been read completely and the automaton is in ${end.label}. ${a.type === 'NFA' ? 'One of them is a final state.' : 'That is a final state.'}`)
    }
    return tr(`Das Wort ist vollständig gelesen, aber der Automat steht in ${end.label} und das ist kein Endzustand. ${finalsText}`, `The word has been read completely, but the automaton is in ${end.label}, which is not a final state. ${finalsText}`)
  }

  if (a.type === 'PDA') {
    const stack = [...(last.stack ?? [])].reverse().join('') || tr('leer', 'empty')
    const rest = last.remainingInput || tr('nichts', 'nothing')
    const paths = result.isOneOfSeveralPaths ? tr('Alle möglichen Wege wurden geprüft, keiner akzeptiert. Einer davon: ', 'All possible paths were checked and none accepts. One of them: ') : ''
    return tr(`${paths}Der Automat endet in ${end.label} (${endsInFinal ? 'Endzustand' : 'kein Endzustand'}). Noch nicht gelesen: ${rest}. Keller von oben nach unten: ${stack}. ${finalsText}`, `${paths}The automaton ends in ${end.label} (${endsInFinal ? 'a final state' : 'not a final state'}). Not read yet: ${rest}. Stack from top to bottom: ${stack}. ${finalsText}`)
  }

  const tape = showBlank((result.finalTape ?? last.tape ?? []).join('')).replace(/^#+|#+$/g, '')
  return [
    tr(`Die Maschine hält in ${end.label} (${endsInFinal ? 'Endzustand' : 'kein Endzustand'}).`, `The machine halts in ${end.label} (${endsInFinal ? 'a final state' : 'not a final state'}).`),
    tr(
      `Band am Ende: ${tape || 'leer'}, erwartet: ${test.expectedOutput || 'leer'}.`,
      `Tape at the end: ${tape || 'empty'}, expected: ${test.expectedOutput || 'empty'}.`,
    ),
    // The simulator's message about a wrong output would only repeat the line above.
    /^(Output passt nicht|Wrong output)/.test(result.error ?? '') ? '' : showBlank(result.error ?? ''),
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

const typeName = (type: AutomatonType) =>
  ({
    DFA: tr('deterministischer endlicher Automat (DEA)', 'deterministic finite automaton (DFA)'),
    NFA: tr('nichtdeterministischer endlicher Automat (NEA)', 'nondeterministic finite automaton (NFA)'),
    PDA: tr('Kellerautomat, Übergänge als (Eingabe,Kellerspitze)/Push', 'pushdown automaton, transitions as (input,stack top)/push'),
    TM: tr(
      'Turingmaschine, Übergänge als Lesen/Schreiben oder Lesen/Kopfbewegung, # ist leer',
      'Turing machine, transitions as read/write or read/head movement, # is blank',
    ),
  })[type]

/** The automaton as text for the model. */
export function describeAutomaton(a: Automaton): string {
  const names = (list: State[]) => list.map((s) => s.label).join(', ') || tr('keine', 'none')
  return [
    tr(`Typ: ${typeName(a.type)}`, `Type: ${typeName(a.type)}`),
    tr(`Zustände: ${names(a.states)}`, `States: ${names(a.states)}`),
    tr(`Startzustand: ${names(a.states.filter((s) => s.isStart))}`, `Start state: ${names(a.states.filter((s) => s.isStart))}`),
    tr(`Endzustände: ${names(a.states.filter((s) => s.isFinal))}`, `Final states: ${names(a.states.filter((s) => s.isFinal))}`),
    tr('Übergänge:', 'Transitions:'),
    ...a.transitions.map(
      (t) =>
        `${labelOf(a.states, t.from)} --${showBlank(getTransitionLabel(t, a.type)) || '?'}--> ${labelOf(a.states, t.to)}`,
    ),
  ].join('\n')
}

export const describeTrace = (facts: Facts) =>
  (facts.shortened ? '… ' : '') +
  facts.trace.map((s, i) => (s.via && (i || facts.shortened) ? `--${s.via}--> ${s.label}` : s.label)).join(' ') +
  (facts.missing ? tr(` --${facts.missing}--> kein Übergang`, ` --${facts.missing}--> no transition`) : '')

export const describeFacts = (facts: Facts) =>
  [
    tr(`Wort: ${word(facts.test.input)}`, `Word: ${word(facts.test.input)}`),
    facts.accepted === facts.test.expectedAccepted
      ? tr(`Ergebnis: ${verdict(facts.accepted)}, das ist richtig.${facts.passed ? '' : ' Der Test schlägt trotzdem fehl, siehe Grund.'}`, `Result: ${verdict(facts.accepted)}, which is right.${facts.passed ? '' : ' The test still fails, see the reason.'}`)
      : tr(`Ergebnis: ${verdict(facts.accepted)}, es müsste aber ${verdict(facts.test.expectedAccepted)} werden.`, `Result: ${verdict(facts.accepted)}, but it should be ${verdict(facts.test.expectedAccepted)}.`),
    tr(`Ablauf: ${describeTrace(facts)}`, `Run: ${describeTrace(facts)}`),
    tr(`Grund: ${facts.reason}`, `Reason: ${facts.reason}`),
  ].join('\n')

/** Transitions a DFA lacks to be complete, as "q2 mit b". */
export function missingMoves(a: Automaton): string[] {
  const alphabet = [...new Set(a.transitions.map((t) => t.symbol))].filter(Boolean).sort()
  return a.states.flatMap((s) =>
    alphabet
      .filter((c) => !a.transitions.some((t) => t.from === s.id && t.symbol === c))
      .map((c) => tr(`${s.label} mit ${c}`, `${s.label} with ${c}`)),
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

export const listWords = (words: string[]) => words.map((w) => w || 'ε').join(', ') || tr('keine gefunden', 'none found')

/** Questions about the whole language rather than one word. */
export const asksForLanguage = (question: string) =>
  /was (macht|tut|akzeptiert|erkennt)|sprache|welche w(ö|oe)rter|beispiel|what does (it|the|this|my) .*(do|accept|recogni[sz]e)|language|which words|example/i.test(question)
