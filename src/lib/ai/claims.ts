/**
 * claims.ts — Compares single statements with the automaton and the simulator.
 * How they are found in a German or English answer is up to the readers.
 */

import { tr } from '../i18n'
import { collectFacts, missingMoves, shortWords } from './facts'
import type { Automaton, Facts } from './facts'

export interface Check {
  /** Number of statements that could be compared. */
  checked: number
  /** What is actually true, for every wrong statement. */
  corrections: string[]
}

export interface Context {
  automaton: Automaton
  question: string
  /** Runs the conversation is about. */
  runs: Facts[]
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function makeClaims({ automaton, runs }: Context) {
  const { states, transitions, type } = automaton
  const truths = new Map<string, boolean>()
  /** Records a statement; `truth` is only shown if the statement is wrong. */
  const claim = (isRight: boolean, truth: string) => truths.set(truth, (truths.get(truth) ?? true) && isRight)

  // Labels of one character cannot be told apart from input symbols.
  const byLabel = new Map(states.filter((s) => s.label.length > 1).map((s) => [s.label, s]))
  const labels = [...byLabel.keys()].sort((a, b) => b.length - a.length).map(escape)
  const S = labels.length ? `(?<![\\p{L}\\p{N}_])(${labels.join('|')})(?![\\p{L}\\p{N}_])` : '((?!))'
  const each = (pattern: string, text: string, visit: (m: RegExpMatchArray) => void) => {
    for (const m of text.matchAll(new RegExp(pattern, 'giu'))) visit(m)
  }

  const claimRole = (label: string, role: string, positive: boolean) => {
    const state = byLabel.get(label)
    if (!state) return
    const isStart = /^start|^anfang|^initial/i.test(role)
    const actual = isStart ? state.isStart : state.isFinal
    claim(actual === positive, tr(
        `${label} ist ${actual ? 'ein' : 'kein'} ${isStart ? 'Startzustand' : 'Endzustand'}.`,
        `${label} is ${actual ? '' : 'not '}a ${isStart ? 'start' : 'final'} state.`,
      ))
  }

  const claimMove = (from: string, symbol: string, to: string) => {
    const [a, b] = [byLabel.get(from), byLabel.get(to)]
    if (!a || !b || (type !== 'DFA' && type !== 'NFA')) return
    const targets = transitions.filter((t) => t.from === a.id && t.symbol === symbol).map((t) => t.to)
    const names = targets.map((id) => states.find((s) => s.id === id)?.label ?? id).join(tr(' und ', ' and '))
    claim(
      targets.includes(b.id),
      targets.length
        ? tr(`Von ${from} führt „${symbol}“ nach ${names}.`, `From ${from}, “${symbol}” leads to ${names}.`)
        : tr(`Von ${from} gibt es keinen Übergang mit „${symbol}“.`, `From ${from} there is no transition with “${symbol}”.`),
    )
  }

  const known = new Map(runs.map((r) => [r.test.input, r]))
  const runOf = (input: string): Facts | null =>
    // Whether a Turing machine accepts depends on the output expected in a test.
    known.get(input) ?? (type === 'TM' ? null : collectFacts(automaton, { input, expectedAccepted: true }))
  const claimVerdict = (run: Facts, accepted: boolean) =>
    claim(
      run.accepted === accepted,
      tr(
        `${run.test.input ? `„${run.test.input}“` : 'Das leere Wort'} wird ${run.accepted ? 'akzeptiert' : 'abgelehnt'}.`,
        `${run.test.input ? `“${run.test.input}”` : 'The empty word'} is ${run.accepted ? 'accepted' : 'rejected'}.`,
      ),
    )

  const claimComplete = (positive: boolean) => {
    if (type !== 'DFA') return
    const missing = missingMoves(automaton)
    claim(
      positive === !missing.length,
      missing.length
        ? tr(`Der Automat ist nicht vollständig, es fehlt ${missing.join(', ')}.`, `The automaton is not complete, ${missing.join(', ')} is missing.`)
        : tr('Der Automat ist vollständig.', 'The automaton is complete.'),
    )
  }

  const claimNoMove = (from: string, to: string, symbol?: string) => {
    if (type !== 'DFA' && type !== 'NFA') return
    const [a, b] = [byLabel.get(from)!, byLabel.get(to)!]
    const move = transitions.find((t) => t.from === a.id && t.to === b.id && (!symbol || t.symbol === symbol))
    claim(
      !move,
      move
        ? tr(`Von ${from} führt „${move.symbol}“ nach ${to}.`, `From ${from}, “${move.symbol}” leads to ${to}.`)
        : tr(`Von ${from} führt kein solcher Übergang nach ${to}.`, `There is no such transition from ${from} to ${to}.`),
    )
  }

  const claimNoSymbol = (from: string, symbol: string) => {
    if (type !== 'DFA' && type !== 'NFA') return
    const exists = transitions.find((t) => t.from === byLabel.get(from)!.id && t.symbol === symbol)
    const target = exists && states.find((s) => s.id === exists.to)?.label
    claim(
      !exists,
      exists
        ? tr(`Von ${from} führt „${symbol}“ nach ${target}.`, `From ${from}, “${symbol}” leads to ${target}.`)
        : tr(`Von ${from} gibt es keinen Übergang mit „${symbol}“.`, `From ${from} there is no transition with “${symbol}”.`),
    )
  }

  /** "The automaton accepts (only) words that ...": a counterexample settles it. */
  const claimLanguage = (kind: 'starts' | 'ends' | 'contains', part: string, isOnly: boolean) => {
    const words = shortWords(automaton)
    if (!words.length) return
    const fits = (w: string) => (kind === 'ends' ? w.endsWith(part) : kind === 'contains' ? w.includes(part) : w.startsWith(part))
    const counter = words.find(({ word, accepted }) => fits(word) !== accepted && (accepted || !isOnly))
    const property = {
      starts: tr(`beginnt mit „${part}“`, `starts with “${part}”`),
      ends: tr(`endet auf „${part}“`, `ends in “${part}”`),
      contains: tr(`enthält „${part}“`, `contains “${part}”`),
    }[kind]
    if (!counter) return claim(true, property)
    const name = counter.word ? tr(`„${counter.word}“`, `“${counter.word}”`) : tr('Das leere Wort', 'The empty word')
    claim(
      false,
      counter.accepted
        ? tr(`${name} wird akzeptiert, obwohl nicht gilt: ${property}.`, `${name} is accepted, although this is not true: ${property}.`)
        : tr(`${name} ${property}, wird aber abgelehnt.`, `${name} ${property} but is rejected.`),
    )
  }

  const claimExists = (label: string) => {
    if (byLabel.has(label)) return
    const names = [...byLabel.keys()].join(', ')
    claim(false, tr(`Es gibt nur die Zustände ${names}.`, `The only states are ${names}.`))
  }

  const claimSamePower = () =>
    claim(
      false,
      tr(
        'DEA und NEA erkennen genau dieselben Sprachen, nämlich die regulären.',
        'DFAs and NFAs recognize exactly the same languages, namely the regular ones.',
      ),
    )

  /** `role` is empty if all states are counted. */
  const claimCount = (count: number, role: string) => {
    const isStart = /^start|^initial/i.test(role)
    const actual = states.filter((s) => !role || (isStart ? s.isStart : s.isFinal)).length
    const [german, english] = !role ? ['Zustände', 'states'] : isStart ? ['Startzustände', 'start states'] : ['Endzustände', 'final states']
    claim(actual === count, tr(`Anzahl der ${german}: ${actual}.`, `Number of ${english}: ${actual}.`))
  }

  const nameOf = (run: Facts) => tr(`„${run.test.input || 'ε'}“`, `“${run.test.input || 'ε'}”`)
  const claimNotVisited = (run: Facts, label: string) => {
    const visited = run.trace.some((step) => step.stateIds.includes(byLabel.get(label)!.id))
    claim(
      !visited,
      tr(
        `Bei ${nameOf(run)} wird ${label} ${visited ? 'unterwegs erreicht' : 'nicht erreicht'}.`,
        `With ${nameOf(run)}, ${label} is ${visited ? 'reached on the way' : 'not reached'}.`,
      ),
    )
  }

  const claimEnd = (run: Facts, label: string) => {
    const end = run.trace[run.trace.length - 1]
    if (!end) return
    claim(
      end.stateIds.includes(byLabel.get(label)!.id),
      tr(`Der Automat endet bei ${nameOf(run)} in ${end.label}.`, `With ${nameOf(run)}, the automaton ends in ${end.label}.`),
    )
  }

  return {
    S, byLabel, each, known, runOf, claimRole, claimMove, claimNoMove, claimNoSymbol, claimVerdict, claimComplete,
    claimLanguage, claimExists, claimSamePower, claimCount, claimNotVisited, claimEnd,
    result: (): Check => ({
      checked: truths.size,
      corrections: [...truths].filter(([, isRight]) => !isRight).map(([truth]) => truth),
    }),
  }
}

export type Claims = ReturnType<typeof makeClaims>
