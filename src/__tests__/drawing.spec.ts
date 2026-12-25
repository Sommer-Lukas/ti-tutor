// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { State, Transition } from '../lib/automaton'
import { curveAt, drawingOf, textWidth, toSvg } from '../lib/drawing'
import { toPdf } from '../lib/drawingPdf'
import { toTexFile, toTikz, toTikzSnippet } from '../lib/drawingTikz'
import { NODE_RADIUS, curvePoint } from '../lib/edgeGeometry'

const state = (id: string, x: number, y = 0, more: Partial<State> = {}): State => ({
  id, label: id, isStart: false, isFinal: false, position: { x, y }, ...more,
})
const states = [state('q0', 0, 0, { isStart: true }), state('q1', 200, 0, { isFinal: true })]
const line = (from: string, to: string, more: Partial<Transition> = {}): Transition => ({ id: `${from}${to}`, from, to, symbol: 'a', ...more })
const latin = (bytes: Uint8Array) => [...bytes].map((b) => String.fromCharCode(b)).join('')

describe('drawing', () => {
  it('follows the bends of the canvas', () => {
    const curve = { distance: 90, weight: 0.3 }
    const [drawn] = drawingOf('DFA', states, [line('q0', 'q1', { curve })]).lines
    for (const u of [0, 0.25, 0.5, 1]) {
      const [a, b] = [curveAt(drawn!.curve, u), curvePoint(states[0]!.position, states[1]!.position, curve, u)]
      expect(a.x).toBeCloseTo(b.x)
      expect(a.y).toBeCloseTo(b.y)
    }
  })

  it('draws loops as large as on the canvas', () => {
    const [drawn] = drawingOf('DFA', states, [line('q0', 'q0', { loop: { angle: 90, size: 130 } })]).lines
    expect(drawn!.middle.x).toBeCloseTo(0)
    expect(drawn!.middle.y).toBeCloseTo(130)
  })

  it('has room for everything', () => {
    const { bounds } = drawingOf('DFA', states, [line('q0', 'q0', { loop: { angle: -90, size: 200 } })])
    expect(bounds.y).toBeLessThan(-200)
    expect(bounds.x).toBeLessThan(-NODE_RADIUS - 48)
    expect(bounds.x + bounds.width).toBeGreaterThan(200 + NODE_RADIUS)
  })

  it('makes long names fit into the state', () => {
    const { states: drawn } = drawingOf('DFA', [state('Zwischenzustand', 0)], [])
    expect(textWidth('Zwischenzustand', drawn[0]!.fontSize)).toBeLessThanOrEqual(46.01)
  })
})

describe('formats', () => {
  it('escape names in SVG', () => {
    const svg = toSvg(drawingOf('DFA', [state('<b>&\u0001', 0)], []))
    expect(svg).toContain('&lt;b&gt;&amp;</text>')
  })

  it('write a PDF whose table points at the objects', () => {
    const pda = [line('q0', 'q1', { symbol: '', pdaInput: 'a', pdaStackTop: '', pdaStackPush: '名' })]
    const pdf = latin(toPdf(drawingOf('PDA', states, pda), () => ({ width: 2, height: 1, pixels: new Uint8Array([0, 255]) })))
    const table = Number(pdf.match(/startxref\n(\d+)/)![1])
    expect(pdf.slice(table, table + 4)).toBe('xref')
    const offsets = [...pdf.slice(table).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]))
    expect(offsets).toHaveLength(7)
    offsets.forEach((offset, i) => expect(pdf.slice(offset)).toMatch(new RegExp(`^${i + 1} 0 obj`)))
    for (const [, length, content] of pdf.matchAll(/\/Length (\d+)>>\nstream\n([\s\S]*?)\nendstream/g)) {
      expect(content).toHaveLength(Number(length))
    }
  })

  it('draw start arrows in any direction in LaTeX', () => {
    const tikz = (startAngle?: number) => toTikz(drawingOf('DFA', [state('q0', 0, 0, { isStart: true, startAngle })], []))
    expect(tikz()).toContain('[state, initial]')
    expect(tikz(-90)).toContain('\\draw (0,1.36) -- (s0);')
    expect(tikz(-90)).not.toContain('[state, initial]')
  })

  it('write LaTeX with escaped text and the packages it needs', () => {
    const tape = drawingOf('TM', [state('a_b%', 0), ...states], [line('q0', 'q1', { symbol: '□', tmWrite: '#' })])
    expect(toTikz(tape)).toContain('{a\\_b\\%}')
    expect(toTikz(tape)).toContain('{$q_{0}$}')
    expect(toTikz(tape)).toContain('{$\\square$/\\#}')
    expect(toTexFile(tape)).toContain('\\usepackage{amssymb}')
    expect(toTikzSnippet(drawingOf('DFA', states, []))).not.toContain('amssymb')
  })
})
