import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import type { State, Transition } from '../lib/automaton'
import { AutomatonSimulator } from '../lib/automatonSimulator'
import type { AutomatonType } from '../lib/automatonTypes'
import { alongPath, samplePath } from '../lib/edgeGeometry'
import { usePlayback } from '../lib/playback'
import { buildRun, decidingStates, pathFates } from '../lib/run'

const state = (id: string, isStart = false, isFinal = false): State => ({
  id,
  label: id,
  isStart,
  isFinal,
  position: { x: 0, y: 0 },
})
const edge = (id: string, from: string, to: string, symbol: string, rest = {}): Transition => ({
  id,
  from,
  to,
  symbol,
  ...rest,
})
const simulate = (
  type: AutomatonType,
  states: State[],
  transitions: Transition[],
  input: string,
  expectedOutput?: string,
) =>
  buildRun(
    { type, states, transitions },
    new AutomatonSimulator(states, transitions, type).simulate(input, {
      expectedOutput,
      tmHeadEnd: 'any',
    }),
  )

const three = [state('q0', true), state('q1'), state('q2', false, true)]

describe('buildRun', () => {
  it('names the transition taken in every step', () => {
    const run = simulate('DFA', three, [edge('a', 'q0', 'q1', 'a'), edge('b', 'q1', 'q2', 'b')], 'ab')
    expect(run.frames.map((f) => f.moves.map((m) => m.transitionId))).toEqual([[], ['a'], ['b']])
    expect(run).toMatchObject({ accepted: true, blocked: false })
  })

  it('does not count being stuck as a step', () => {
    const run = simulate('DFA', three, [edge('a', 'q0', 'q1', 'a')], 'aa')
    expect(run.frames).toHaveLength(2)
    expect(run.blocked).toBe(true)
  })

  it('keeps stack symbols that stay on the stack', () => {
    const run = simulate(
      'PDA',
      three,
      [
        edge('1', 'q0', 'q0', '', { pdaInput: 'a', pdaStackTop: '$', pdaStackPush: '$a' }),
        edge('2', 'q0', 'q0', '', { pdaInput: 'a', pdaStackTop: 'a', pdaStackPush: 'aa' }),
        edge('3', 'q0', 'q1', '', { pdaInput: 'b', pdaStackTop: 'a', pdaStackPush: '' }),
      ],
      'aab',
    )
    const ids = run.frames.map((f) => f.stackItems.map((i) => i.id))
    expect(ids).toEqual([[0], [0, 1], [0, 1, 2], [0, 1]])
    expect(run.frames[1]!.moves[0]).toMatchObject({ transitionId: '1', symbol: 'a' })
  })

  it('keeps the tape in place when it grows to the left', () => {
    const run = simulate(
      'TM',
      three,
      [edge('1', 'q0', 'q1', '1', { tmMove: 'L' }), edge('2', 'q1', 'q2', '#', { tmMove: 'L' })],
      '1',
      '1',
    )
    expect(run.frames.map((f) => f.tapeStart)).toEqual([0, -1, -2])
    for (const f of run.frames) expect(f.tape![0 - f.tapeStart]).toBe('1')
  })
})

describe('pathFates', () => {
  const transitions = [
    edge('1', 'q0', 'q0', 'a'),
    edge('2', 'q0', 'q0', 'b'),
    edge('3', 'q0', 'q1', 'a'),
    edge('4', 'q1', 'q2', 'b'),
  ]

  it('follows all paths and tells where they lead', () => {
    const run = simulate('NFA', three, transitions, 'aab')
    expect(run.frames[1]!.moves.map((m) => m.transitionId)).toEqual(['1', '3'])
    const fates = pathFates(run, three).map((m) => Object.fromEntries(m))
    expect(fates).toEqual([
      { q0: 'accepting' },
      { q0: 'accepting', q1: 'dead' },
      { q0: 'ended', q1: 'accepting' },
      { q0: 'ended', q2: 'accepting' },
    ])
    expect(decidingStates(run, three)).toEqual(['q2'])
  })

  it('marks every path as dead when all get stuck', () => {
    const run = simulate('NFA', three, [edge('1', 'q0', 'q1', 'a')], 'aa')
    expect(pathFates(run, three).map((m) => [...m.values()])).toEqual([['dead'], ['dead']])
  })

  it('stays small for words with very many paths', () => {
    const both = ['q0', 'q1'].flatMap((a) => ['q0', 'q1'].map((b) => edge(a + b, a, b, 'a')))
    const run = simulate('NFA', three, both, 'a'.repeat(60))
    expect(pathFates(run, three)).toHaveLength(61)
  })
})

describe('movement along a transition', () => {
  it('runs from end to end at constant speed', () => {
    const path = samplePath({ x: 0, y: 0 }, [{ x: 10, y: 0 }], { x: 100, y: 0 })
    expect(alongPath(path, 0)).toEqual({ x: 0, y: 0 })
    expect(alongPath(path, 0.5).x).toBeCloseTo(50, 0)
    expect(alongPath(path, 1).x).toBeCloseTo(100)
  })

  it('goes around a loop', () => {
    const path = samplePath({ x: -10, y: 0 }, [{ x: -40, y: -80 }, { x: 40, y: -80 }], { x: 10, y: 0 })
    expect(alongPath(path, 0.5)).toMatchObject({ x: expect.closeTo(0, 0), y: expect.closeTo(-80, 0) })
  })
})

describe('usePlayback', () => {
  let scope: ReturnType<typeof effectScope>
  const start = (last: number) => scope.run(() => usePlayback(() => last))!

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    scope = effectScope()
  })
  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it('plays to the end and starts again from there', () => {
    const p = start(2)
    p.play()
    vi.advanceTimersByTime(600)
    expect(p.movingFrom.value).toBe(0)
    vi.advanceTimersByTime(3000)
    expect([p.index.value, p.isPlaying.value]).toEqual([2, false])
    p.play()
    expect([p.index.value, p.isPlaying.value]).toEqual([0, true])
  })

  it('counts every click, even during a movement', () => {
    const p = start(5)
    p.next()
    p.next()
    p.next()
    vi.advanceTimersByTime(1000)
    expect(p.position.value).toBe(3)
    p.previous()
    p.previous()
    vi.advanceTimersByTime(1000)
    expect(p.position.value).toBe(1)
  })

  it('rests on a step after dragging and stays in range', () => {
    const p = start(3)
    p.seek(1.4)
    expect(p.movingFrom.value).toBe(1)
    p.settle()
    vi.advanceTimersByTime(1000)
    expect(p.position.value).toBe(1)
    p.seek(9)
    p.next()
    expect(p.position.value).toBe(3)
  })
})
