import { describe, expect, it } from 'vitest'
import type { State, Transition } from '../lib/automaton'
import { layout, tidyUp } from '../lib/layout'

const apart = (points: { x: number; y: number }[]) =>
  Math.min(...points.flatMap((a, i) => points.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))))

describe('layout', () => {
  it('keeps states apart for every size', () => {
    for (const count of [2, 7, 14, 15, 40]) {
      const moves = Array.from({ length: count * 2 }, (_, i): [number, number] => [i % count, (i * 7 + 1) % count])
      expect(apart(layout(count, moves, [0]))).toBeGreaterThan(80)
    }
  })

  it('also places states that cannot be reached', () => {
    const points = layout(4, [[0, 1], [2, 3]], [0])
    expect(points).toHaveLength(4)
    expect(apart(points)).toBeGreaterThan(80)
  })

  it('starts on the left and drops shapes made for the old places', () => {
    const states: State[] = ['a', 'b', 'c'].map((id) => ({ id, label: id, isStart: id === 'c', isFinal: false, position: { x: 0, y: 0 }, startAngle: 90 }))
    const transitions: Transition[] = [
      { id: '1', from: 'c', to: 'a', symbol: 'x', curve: { distance: 90, weight: 0.5 } },
      { id: '2', from: 'a', to: 'b', symbol: 'x' },
    ]
    tidyUp('DFA', states, transitions)
    const [a, b, c] = states.map((s) => s.position.x) as [number, number, number]
    expect(c < a && a < b).toBe(true)
    expect(transitions[0]!.curve).toBeUndefined()
    expect(states[2]!.startAngle).toBeUndefined()
  })
})
