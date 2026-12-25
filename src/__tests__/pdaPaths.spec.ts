import { describe, expect, it } from 'vitest'
import type { State, Transition } from '../lib/automaton'
import { AutomatonSimulator } from '../lib/automatonSimulator'
import { sizeOf } from '../lib/ai/tutor'
import { wordsOver } from '../lib/language'

const pda = (finals: string[], moves: string[]) => {
  const ids = [...new Set(moves.flatMap((m) => [m.split(' ')[0]!, m.split(' ')[2]!]))].sort()
  const states = ids.map<State>((id, i) => ({ id, label: id, isStart: i === 0, isFinal: finals.includes(id), position: { x: 0, y: 0 } }))
  const transitions = moves.map<Transition>((m, i) => {
    const [from, label, to] = m.split(' ') as [string, string, string]
    const [pdaInput, pdaStackTop, pdaStackPush] = label.split(',').map((s) => (s === 'ε' ? '' : s))
    return { id: String(i), from, to, symbol: '', pdaInput, pdaStackTop, pdaStackPush }
  })
  return new AutomatonSimulator(states, transitions, 'PDA', { startStackSymbol: '$' })
}

/** Even palindromes: the PDA has to guess where the middle is. */
const PALINDROMES = pda(['q2'], [
  ...['$', 'A', 'B'].flatMap((top) => [`q0 a,${top},${top}A q0`, `q0 b,${top},${top}B q0`, `q0 ε,${top},${top} q1`]),
  'q1 a,A,ε q1', 'q1 b,B,ε q1', 'q1 ε,$,$ q2',
])

describe('pushdown automata with a choice', () => {
  it('accept exactly the words some path accepts', () => {
    for (const w of wordsOver(['a', 'b'], 500)) {
      const isPalindrome = w.length % 2 === 0 && w === [...w].reverse().join('')
      expect([w, PALINDROMES.accepts(w)]).toEqual([w, isPalindrome])
    }
  })

  it('show the path that leads to success', () => {
    const { steps, accepted } = PALINDROMES.simulate('abba')
    expect(accepted).toBe(true)
    expect(steps.map((s) => s.currentState)).toEqual(['q0', 'q0', 'q0', 'q1', 'q1', 'q1', 'q2'])
    expect(steps[steps.length - 1]).toMatchObject({ remainingInput: '', stack: ['$'] })
  })

  it('say when several paths were tried in vain', () => {
    expect(PALINDROMES.simulate('ab').isOneOfSeveralPaths).toBe(true)
    expect(pda(['q1'], ['q0 a,$,$ q1']).simulate('aa').isOneOfSeveralPaths).toBeUndefined()
  })

  it('come to an end when ε-transitions pile up symbols', () => {
    const started = Date.now()
    expect(pda(['q1'], ['q0 ε,$,$$ q0', 'q0 a,A,A q1']).accepts('a')).toBe(false)
    expect(Date.now() - started).toBeLessThan(1500)
  })
})

describe('size of a solved DFA', () => {
  const s = (id: string, isFinal = false): State => ({ id, label: id, isStart: id === 'q0', isFinal, position: { x: 0, y: 0 } })
  const t = (from: string, symbol: string, to: string): Transition => ({ id: from + symbol, from, to, symbol })
  const moves = [t('q0', 'a', 'q1'), t('q0', 'b', 'q0'), t('q1', 'a', 'q1'), t('q1', 'b', 'q2'), t('q2', 'a', 'q1'), t('q2', 'b', 'q0')]

  it('is compared with the smallest one', () => {
    expect(sizeOf('dfa-01', { type: 'DFA', states: [s('q0'), s('q1'), s('q2', true)], transitions: moves })).toEqual({ used: 3, smallest: 3 })
    const larger = [...moves.filter((m) => m.id !== 'q2b'), t('q2', 'b', 'q3'), t('q3', 'a', 'q1'), t('q3', 'b', 'q3')]
    expect(sizeOf('dfa-01', { type: 'DFA', states: [s('q0'), s('q1'), s('q2', true), s('q3')], transitions: larger })).toEqual({ used: 4, smallest: 3 })
    expect(sizeOf('nfa-01', { type: 'NFA', states: [], transitions: [] })).toBeNull()
  })
})
