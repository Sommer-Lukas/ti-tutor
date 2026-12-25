import { describe, expect, it } from 'vitest'
import type { State, Transition } from '../lib/automaton'
import { sizeOf } from '../lib/ai/tutor'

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
