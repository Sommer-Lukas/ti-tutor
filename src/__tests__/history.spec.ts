import { beforeEach, describe, expect, it } from 'vitest'
import type { State, Transition } from '@/lib/automaton'
import { canRedo, canUndo, record, redo, resetHistory, undo } from '@/lib/history'

const graph = () => ({
  states: [
    { id: 'q0', label: 'q0', isStart: true, isFinal: false, position: { x: 0, y: 0 } },
  ] as State[],
  transitions: [] as Transition[],
})

describe('history', () => {
  beforeEach(resetHistory)

  it('undoes and redoes a change in place', () => {
    const g = graph()
    const { states } = g
    record(g)
    states[0]!.label = 'start'
    undo(g)
    expect(g.states).toBe(states)
    expect(states[0]!.label).toBe('q0')
    redo(g)
    expect(states[0]!.label).toBe('start')
  })

  it('undoes grouped typing in one step', () => {
    const g = graph()
    for (const label of ['a', 'ab', 'abc']) {
      record(g, 'label:q0')
      g.states[0]!.label = label
    }
    undo(g)
    expect(g.states[0]!.label).toBe('q0')
    expect(canUndo.value).toBe(false)
  })

  it('drops the redo stack after a new change', () => {
    const g = graph()
    record(g)
    undo(g)
    expect(canRedo.value).toBe(true)
    record(g)
    expect(canRedo.value).toBe(false)
  })
})
