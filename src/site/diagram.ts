/** diagram.ts — Draws an automaton as SVG, with the same shapes as the editor. */

import { TM_BLANK, getTransitionLabel } from '../lib/automaton'
import type { State, Transition } from '../lib/automaton'
import type { AutomatonType } from '../lib/automatonTypes'
import {
  NODE_RADIUS,
  angleBetween,
  controlPoint,
  curvePoint,
  defaultCurve,
  defaultLoop,
  loopSweep,
  pointAt,
} from '../lib/edgeGeometry'
import type { Point } from '../lib/edgeGeometry'

const LINE_HEIGHT = 18
const MARGIN = 16
const round = (n: number) => Math.round(n * 10) / 10
const at = (p: Point) => `${round(p.x)} ${round(p.y)}`
export const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function drawAutomaton(type: AutomatonType, states: State[], transitions: Transition[], label: string): string {
  // Transitions between the same states share one line, unlike in the editor.
  const lines = new Map<string, { transition: Transition; labels: string[] }>()
  for (const t of transitions) {
    const key = `${t.from}>${t.to}`
    const line = lines.get(key) ?? { transition: t, labels: [] }
    line.labels.push(getTransitionLabel({ ...t, symbol: t.symbol || TM_BLANK }, type))
    lines.set(key, line)
  }
  const merged = [...lines.values()].map((l) => l.transition)
  const positionOf = (id: string) => states.find((s) => s.id === id)!.position

  const points: Point[] = []
  const shapes: string[] = []
  const texts: string[] = []
  const write = (p: Point, labels: string[], above: boolean) => {
    // Short symbols fit next to each other, longer ones are stacked.
    const rows = labels.every((l) => l.length < 3) ? [labels.join(', ')] : labels
    const top = above ? p.y - (rows.length - 1) * LINE_HEIGHT : p.y
    rows.forEach((row, i) => {
      const y = top + i * LINE_HEIGHT
      const half = row.length * 4.5
      points.push({ x: p.x - half, y: y - 12 }, { x: p.x + half, y: y + 6 })
      texts.push(`<text x="${round(p.x)}" y="${round(y)}">${escapeHtml(row)}</text>`)
    })
  }

  for (const { transition, labels } of lines.values()) {
    const s = positionOf(transition.from)
    if (transition.from === transition.to) {
      const { angle, size } = defaultLoop(transition, states, merged)
      const half = loopSweep(size) / 2
      // The far end of the curve lies at a quarter border plus three quarters control point.
      const reach = (size / Math.cos((half * Math.PI) / 180) - NODE_RADIUS / 4) / 0.75
      const [a, b] = [angle - half, angle + half]
      shapes.push(
        `<path d="M${at(pointAt(s, a, NODE_RADIUS))} C${at(pointAt(s, a, reach))} ${at(pointAt(s, b, reach))} ${at(pointAt(s, b, NODE_RADIUS + 2))}"/>`,
      )
      const end = pointAt(s, angle, size)
      points.push(end)
      write({ x: end.x, y: end.y - 9 }, labels, true)
    } else {
      const t = positionOf(transition.to)
      const curve = defaultCurve(transition, states, merged)
      const c = controlPoint(s, t, curve)
      const start = pointAt(s, angleBetween(s, c), NODE_RADIUS)
      const end = pointAt(t, angleBetween(t, c), NODE_RADIUS + 2)
      shapes.push(`<path d="M${at(start)} Q${at(c)} ${at(end)}"/>`)
      const middle = curvePoint(s, t, curve, 0.5)
      points.push(middle)
      const bendsDown = middle.y > (s.y + t.y) / 2 + 1
      // Steep lines get their label beside them.
      const steep = Math.abs(t.y - s.y) > Math.abs(t.x - s.x)
      if (steep) {
        const side = middle.x >= (s.x + t.x) / 2 ? 1 : -1
        write({ x: middle.x + side * 30, y: middle.y + 5 }, labels, false)
      } else {
        write({ x: middle.x, y: middle.y + (bendsDown ? 20 : -9) }, labels, !bendsDown)
      }
    }
  }

  for (const s of states) {
    const { x, y } = s.position
    points.push({ x: x - NODE_RADIUS, y: y - NODE_RADIUS }, { x: x + NODE_RADIUS, y: y + NODE_RADIUS })
    if (s.isStart) {
      shapes.push(`<path d="M${x - NODE_RADIUS - 44} ${y} L${x - NODE_RADIUS - 2} ${y}"/>`)
      points.push({ x: x - NODE_RADIUS - 44, y })
    }
    shapes.push(`<circle cx="${x}" cy="${y}" r="${NODE_RADIUS}"/>`)
    if (s.isFinal) shapes.push(`<circle cx="${x}" cy="${y}" r="${NODE_RADIUS - 5}"/>`)
    texts.push(`<text x="${x}" y="${y + 5}">${escapeHtml(s.label)}</text>`)
  }

  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [left, top] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN]
  const [width, height] = [Math.max(...xs) + MARGIN - left, Math.max(...ys) + MARGIN - top]
  return `<svg class="diagram" viewBox="${[left, top, width, height].map(round).join(' ')}" width="${Math.round(width)}" height="${Math.round(height)}" role="img" aria-label="${escapeHtml(label)}"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 1 L10 5 L0 9 z"/></marker></defs>${shapes.join('')}${texts.join('')}</svg>`
}
