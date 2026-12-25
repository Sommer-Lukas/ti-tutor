import { describe, expect, it } from 'vitest'
import type { State, Transition } from '@/lib/automaton'
import {
  bendCurve,
  curvePoint,
  defaultCurve,
  defaultLoop,
  dragLoop,
  LOOP_MIN_SIZE,
} from '@/lib/edgeGeometry'

const state = (id: string, x: number, y: number, isStart = false): State => ({
  id,
  label: id,
  isStart,
  isFinal: false,
  position: { x, y },
})
const edge = (id: string, from: string, to: string): Transition => ({ id, from, to, symbol: 'a' })

const s = { x: 0, y: 0 }
const t = { x: 300, y: 0 }
const straight = { distance: 0, weight: 0.5 }

describe('bendCurve', () => {
  it.each([
    [{ x: 150, y: 0 }, { x: 150, y: 90 }],
    [{ x: 150, y: 0 }, { x: 190, y: -120 }],
    [{ x: 110, y: 0 }, { x: 90, y: 70 }],
  ])('keeps the grabbed spot under the cursor (%o -> %o)', (grab, cursor) => {
    const curve = bendCurve(s, t, straight, grab, cursor)
    const closest = Math.min(
      ...Array.from({ length: 201 }, (_, i) => {
        const p = curvePoint(s, t, curve, i / 200)
        return Math.hypot(p.x - cursor.x, p.y - cursor.y)
      }),
    )
    expect(closest).toBeLessThan(3)
  })

  it('does not jump when an already bent line is grabbed', () => {
    const start = { distance: 120, weight: 0.4 }
    const grab = curvePoint(s, t, start, 0.5)
    const curve = bendCurve(s, t, start, grab, grab)
    expect(curve.distance).toBeCloseTo(120, 0)
    expect(curve.weight).toBeCloseTo(0.4, 1)
  })

  it('snaps to straight when nearly straight', () => {
    expect(bendCurve(s, t, straight, { x: 150, y: 0 }, { x: 160, y: 4 })).toEqual(straight)
  })
})

describe('defaultCurve', () => {
  it('draws a single transition straight', () => {
    const states = [state('q0', 0, 0), state('q1', 300, 0)]
    const e = edge('e0', 'q0', 'q1')
    expect(defaultCurve(e, states, [e]).distance).toBeCloseTo(0)
  })

  it('separates opposite and parallel transitions', () => {
    const states = [state('q0', 0, 0), state('q1', 300, 0)]
    const edges = [edge('e0', 'q0', 'q1'), edge('e1', 'q1', 'q0'), edge('e2', 'q0', 'q1')]
    const mids = edges.map((e) => {
      const [from, to] = e.from === 'q0' ? [s, t] : [t, s]
      return curvePoint(from, to, defaultCurve(e, states, edges), 0.5).y
    })
    mids.sort((a, b) => a - b)
    expect(mids[1]! - mids[0]!).toBeGreaterThan(20)
    expect(mids[2]! - mids[1]!).toBeGreaterThan(20)
  })

  it('steers around a state lying on the direct line', () => {
    const states = [state('q0', 0, 0), state('q1', 200, 0), state('q2', 400, 0)]
    for (const e of [edge('e0', 'q2', 'q0'), edge('e1', 'q0', 'q2')]) {
      const [from, to] = e.from === 'q0' ? [0, 400] : [400, 0]
      const mid = curvePoint({ x: from, y: 0 }, { x: to, y: 0 }, defaultCurve(e, states, [e]), 0.5)
      expect(mid.y).toBeGreaterThan(40)
    }
  })
})

describe('loops', () => {
  it('puts several loops of one state on different sides', () => {
    const states = [state('q0', 0, 0, true)]
    const edges = [edge('e0', 'q0', 'q0'), edge('e1', 'q0', 'q0'), edge('e2', 'q0', 'q0')]
    const angles = edges.map((e) => defaultLoop(e, states, edges).angle)
    expect(new Set(angles).size).toBe(3)
    expect(angles[0]).toBe(-90)
  })

  it('avoids the side a neighbour is on', () => {
    const states = [state('q0', 0, 0), state('q1', 0, -200)]
    const edges = [edge('e0', 'q0', 'q0'), edge('e1', 'q0', 'q1')]
    expect(defaultLoop(edges[0]!, states, edges).angle).not.toBe(-90)
  })

  it('grows when dragged outward and rotates when dragged sideways', () => {
    const start = { angle: -90, size: 80 }
    const bigger = dragLoop(s, start, { x: 0, y: -80 }, { x: 0, y: -160 })
    expect(bigger).toEqual({ angle: -90, size: 160 })
    const rotated = dragLoop(s, start, { x: 0, y: -80 }, { x: 80, y: 0 })
    expect(rotated.angle).toBe(0)
    expect(rotated.size).toBeCloseTo(80)
  })

  it('never collapses into the state', () => {
    const loop = dragLoop(s, { angle: 0, size: 80 }, { x: 80, y: 0 }, { x: 1, y: 0 })
    expect(loop.size).toBe(LOOP_MIN_SIZE)
  })
})
