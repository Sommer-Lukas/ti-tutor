/**
 * repair.ts — Finds single changes that make the tests pass.
 *
 * Tries every one-step edit of a DFA or NFA (toggle a final state, add or
 * redirect a transition) and keeps those the simulator confirms. The result is
 * a fact, unlike a suggestion a language model would come up with.
 */

import type { State, Transition } from '../automaton'
import { run } from './facts'
import type { Automaton, TestInput } from './facts'
import { tr } from '../i18n'

export type Edit =
  | { kind: 'final'; stateId: string; isFinal: boolean }
  | { kind: 'add'; from: string; to: string; symbol: string }
  | { kind: 'redirect'; transitionId: string; to: string }

export interface Repair {
  edit: Edit
  /** State the change concerns, for hints that do not give it away. */
  stateId: string
  text: string
  passed: number
  total: number
}

/** Keeps the search short enough to run on a click. */
const MAX_RUNS = 20000

export function applyEdit(a: Automaton, edit: Edit, id = 'new'): Automaton {
  if (edit.kind === 'final') {
    const states = a.states.map((s) => (s.id === edit.stateId ? { ...s, isFinal: edit.isFinal } : s))
    return { ...a, states }
  }
  if (edit.kind === 'add') {
    const { from, to, symbol } = edit
    return { ...a, transitions: [...a.transitions, { id, from, to, symbol }] }
  }
  // The old shape belongs to the old target.
  const transitions = a.transitions.map((t) =>
    t.id === edit.transitionId ? { ...t, to: edit.to, curve: undefined, loop: undefined } : t,
  )
  return { ...a, transitions }
}

function editsFor(a: Automaton, alphabet: string[]): Edit[] {
  const has = (test: (t: Transition) => boolean) => a.transitions.some(test)
  const pairs = <T>(list: T[], make: (item: T, to: State) => Edit[]) =>
    list.flatMap((item) => a.states.flatMap((to) => make(item, to)))

  return [
    ...a.states.map<Edit>((s) => ({ kind: 'final', stateId: s.id, isFinal: !s.isFinal })),
    ...a.states.flatMap((from) =>
      pairs(alphabet, (symbol, to) => {
        const taken = has(
          (t) => t.from === from.id && t.symbol === symbol && (a.type === 'DFA' || t.to === to.id),
        )
        return taken ? [] : [{ kind: 'add', from: from.id, to: to.id, symbol }]
      }),
    ),
    ...pairs(a.transitions, (t, to) =>
      has((o) => o.from === t.from && o.symbol === t.symbol && o.to === to.id)
        ? []
        : [{ kind: 'redirect', transitionId: t.id, to: to.id }],
    ),
  ]
}

function describe(a: Automaton, edit: Edit): Pick<Repair, 'stateId' | 'text'> {
  const label = (id: string) => a.states.find((s) => s.id === id)?.label ?? id
  if (edit.kind === 'final') {
    return {
      stateId: edit.stateId,
      text: tr(`${label(edit.stateId)} ${edit.isFinal ? 'zum Endzustand machen' : 'nicht mehr als Endzustand markieren'}`, `${edit.isFinal ? 'Make' : 'Stop marking'} ${label(edit.stateId)} ${edit.isFinal ? 'a' : 'as a'} final state`),
    }
  }
  if (edit.kind === 'add') {
    return {
      stateId: edit.from,
      text: tr(`Übergang mit „${edit.symbol}“ von ${label(edit.from)} nach ${label(edit.to)} ergänzen`, `Add a transition with “${edit.symbol}” from ${label(edit.from)} to ${label(edit.to)}`),
    }
  }
  const t = a.transitions.find((o) => o.id === edit.transitionId)!
  return {
    stateId: t.from,
    text: tr(`Übergang mit „${t.symbol}“ von ${label(t.from)} nach ${label(edit.to)} führen statt nach ${label(t.to)}`, `Lead the transition with “${t.symbol}” from ${label(t.from)} to ${label(edit.to)} instead of ${label(t.to)}`),
  }
}

/**
 * Returns the best single changes: they pass the given test, break no test that
 * passed before and pass as many tests as possible. Several changes can be
 * equally good, and passing the tests does not prove any of them right, so all
 * of them are returned.
 */
export function findRepairs(a: Automaton, test: TestInput, tests: TestInput[]): Repair[] {
  if (a.type !== 'DFA' && a.type !== 'NFA') return []
  const alphabet = [
    ...new Set([...a.transitions.map((t) => t.symbol), ...tests.flatMap((t) => [...t.input])]),
  ].filter(Boolean)
  const passedBefore = tests.filter((t) => run(a, t).passed)
  const others = tests.filter((t) => !passedBefore.includes(t))

  let runs = 0
  let most = 0
  let best: Edit[] = []
  for (const edit of editsFor(a, alphabet)) {
    if (runs > MAX_RUNS) break
    const candidate = applyEdit(a, edit)
    const passes = (t: TestInput) => {
      runs++
      return run(candidate, t).passed
    }
    if (!passes(test) || !passedBefore.every(passes)) continue
    const passed = passedBefore.length + others.filter(passes).length
    if (passed > most) best = []
    if (passed >= most) best.push(edit)
    most = Math.max(most, passed)
  }
  return best.map((edit) => ({ edit, ...describe(a, edit), passed: most, total: tests.length }))
}

/** The state all candidates agree on, if there is one. */
export const commonState = (repairs: Repair[]): string | null =>
  repairs.length && repairs.every((r) => r.stateId === repairs[0]!.stateId) ? repairs[0]!.stateId : null
