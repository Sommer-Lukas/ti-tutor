import { describe, expect, it } from 'vitest'
import { collectFacts, run } from '../lib/ai/facts'
import type { Automaton } from '../lib/ai/facts'
import { checkExercise, guidingQuestion, locate } from '../lib/ai/tutor'
import type { State, Transition } from '../lib/automaton'
import { EXERCISES } from '../lib/exercises'
import { drawTable, machineFor, smallestTable } from '../lib/language'
import { SOLUTIONS } from '../lib/solutions'

/** Builds states and transitions from "q0 a q1"; the first state is the start. */
function build(type: Automaton['type'], finals: string[], moves: string[]): Automaton {
  const parts = moves.map((m) => m.split(' ') as [string, string, string])
  const ids = [...new Set([...parts.flatMap(([from, , to]) => [from, to]), ...finals])].sort()
  const states = ids.map<State>((id, i) => ({ id, label: id, isStart: i === 0, isFinal: finals.includes(id), position: { x: 0, y: 0 } }))
  const transitions = parts.map<Transition>(([from, label, to], i) => {
    const base = { id: String(i), from, to, symbol: label }
    if (type === 'PDA') {
      const [pdaInput, pdaStackTop, pdaStackPush] = label.split(',').map((s) => (s === 'ε' ? '' : s))
      return { ...base, symbol: '', pdaInput, pdaStackTop, pdaStackPush }
    }
    if (type === 'TM') {
      const [symbol, action] = label.split('/') as [string, string]
      return { ...base, symbol, ...(/^[LR]$/.test(action) ? { tmMove: action as 'L' | 'R' } : { tmWrite: action }) }
    }
    return base
  })
  return { type, states, transitions, ...(type === 'PDA' ? { pdaConfig: { startStackSymbol: '$' } } : {}) }
}

const RIGHT: Record<string, Automaton> = {
  'pda-01': build('PDA', ['q2'], ['q0 a,$,$A q0', 'q0 a,A,AA q0', 'q0 b,A,ε q1', 'q1 b,A,ε q1', 'q1 ε,$,$ q2']),
  'tm-01': build('TM', ['q2'], ['q0 I/R q0', 'q0 □/I q2']),
  'tm-06': build('TM', ['q3'], ['q0 0/R q0', 'q0 1/R q0', 'q0 □/L q1', 'q1 1/0 q2', 'q2 0/L q1', 'q1 0/1 q3', 'q1 □/1 q3']),
  'tm-08': build('TM', ['q3'], ['q0 I/R q0', 'q0 □/L q1', 'q1 I/□ q3']),
}

describe('checking exercises', () => {
  const finite = EXERCISES.filter((e) => e.type === 'DFA' || e.type === 'NFA')

  it.each(finite.map((e) => [e.id, e] as const))('accepts a right automaton for %s and finds a mistake', (id, exercise) => {
    const solution = SOLUTIONS[id]!
    if (!('language' in solution)) throw new Error('expected a language')
    const { alphabet, language } = solution
    const right: Automaton = { type: exercise.type, ...drawTable(smallestTable(machineFor(language), alphabet), alphabet) }
    expect(checkExercise(id, right)).toEqual({ test: null, exact: true, tried: 0 })

    const wrong = { ...right, transitions: right.transitions.slice(0, -1) }
    const { test } = checkExercise(id, wrong)
    // The simulator agrees that this word goes wrong now and was right before.
    expect(run(wrong, test!).passed).toBe(false)
    expect(run(right, test!).passed).toBe(true)
  })

  it.each(Object.entries(RIGHT))('finds nothing wrong with a right automaton for %s', (id, automaton) => {
    const { test, tried } = checkExercise(id, automaton)
    expect(test).toBeNull()
    expect(tried).toBeGreaterThan(5)
  })

  it('finds words the test cases miss', () => {
    // Accepts every listed word of dfa-01 correctly, but only knows words up to six symbols.
    const words = EXERCISES.find((e) => e.id === 'dfa-01')!.testCases
    const accepted = words.filter((t) => t.expectedAccepted).map((t) => t.input)
    const nodes = [...new Set(accepted.flatMap((w) => [...w].map((_, i) => w.slice(0, i + 1))))]
    const automaton = build('DFA', accepted.map((w) => `q${w}`), nodes.map((w) => `q${w.slice(0, -1)} ${w.slice(-1)} q${w}`))
    expect(words.every((t) => run(automaton, t).passed)).toBe(true)
    expect(checkExercise('dfa-01', automaton).test).toEqual({ input: 'aaab', expectedAccepted: true })
  })

  it('stops in time for machines that never halt', () => {
    const started = Date.now()
    expect(checkExercise('tm-01', build('TM', ['q1'], ['q0 I/I q0', 'q0 □/□ q0'])).test?.input).toBe('I')
    expect(Date.now() - started).toBeLessThan(2000)
  })
})

describe('hints', () => {
  const automaton = build('DFA', ['q1'], ['q0 a q1', 'q0 b q0', 'q1 a q1', 'q1 b q1'])
  const facts = collectFacts(automaton, checkExercise('dfa-01', automaton).test!)

  it('start with a question that names neither word nor state', () => {
    const question = guidingQuestion(automaton, facts)
    expect(question).toMatch(/\?$/)
    expect(question).not.toMatch(/q\d|„/)
  })

  it('name a state that stands for two situations', () => {
    const { text, stateIds } = locate('dfa-01', automaton, facts)
    expect(stateIds).toEqual(['q1'])
    expect(text).toContain('im selben Zustand q1')
  })

  it('name the place where a machine stops', () => {
    const machine = build('TM', ['q1'], ['q0 I/R q0'])
    const { text, stateIds } = locate('tm-01', machine, collectFacts(machine, checkExercise('tm-01', machine).test!))
    expect(stateIds).toEqual(['q0'])
    expect(text).toContain('leeren Feld')
  })

  it('ask about the way to a wrong final state', () => {
    const pda = build('PDA', ['q1'], ['q0 a,$,$ q1'])
    const { text, stateIds } = locate('pda-01', pda, collectFacts(pda, checkExercise('pda-01', pda).test!))
    expect(stateIds).toEqual(['q1'])
    expect(text).toMatch(/„a“ erreicht den Endzustand q1.*\?$/)
  })
})
