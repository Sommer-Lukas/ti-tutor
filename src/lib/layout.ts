/**
 * layout.ts — Places the states of an automaton so that it is easy to read.
 *
 * Columns follow the distance from the start, so most lines lead to the right.
 */

import type { State, Transition } from './automaton'
import type { AutomatonType } from './automatonTypes'
import { textWidth } from './drawing'
import { NODE_RADIUS } from './edgeGeometry'
import type { Point } from './edgeGeometry'
import { canvasLabel } from './transitionNotation'

/** Distance between neighbouring columns and rows. */
export const COLUMN = 170
const ROW = 150

type Cell = [column: number, row: number]

/** How hard a drawing is to read: crossing lines and lines through states or their loops count most. */
function clutter(cells: Cell[], lines: [number, number][], hasLoop: boolean[]): number {
  const side = (a: Cell, b: Cell, c: Cell) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  let score = 0
  lines.forEach(([from, to], i) => {
    const [a, b] = [cells[from]!, cells[to]!]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const length = Math.hypot(dx, dy)
    score += length
    cells.forEach((c, s) => {
      if (s === from || s === to) return
      const along = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / length ** 2
      const away = Math.abs(dx * (c[1] - a[1]) - dy * (c[0] - a[0])) / length
      if (along > 0 && along < 1 && away < (hasLoop[s] ? 0.8 : 0.3)) score += 6
    })
    for (const [from2, to2] of lines.slice(i + 1)) {
      if ([from2, to2].some((s) => s === from || s === to)) continue
      const [c, d] = [cells[from2]!, cells[to2]!]
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) score += 10
    }
  })
  return score
}

/** The search below takes too long for larger automata. */
const MAX_ARRANGED = 14

/** Moves single states to free places as long as the drawing gets clearer. Start states stay on the left. */
function arrange(cells: Cell[], lines: [number, number][], hasLoop: boolean[], isRoot: boolean[]): Cell[] {
  const columns = Math.max(...cells.map((c) => c[0]))
  const rows = cells.map((c) => c[1])
  let best = cells
  let least = clutter(best, lines, hasLoop)
  for (let improved = true; improved; ) {
    improved = false
    for (let s = 0; s < cells.length; s++) {
      if (isRoot[s]) continue
      for (let column = 1; column <= columns + 1; column++) {
        for (let row = Math.min(...rows) - 1; row <= Math.max(...rows) + 1; row += 0.5) {
          if (best.some((c, i) => i !== s && c[0] === column && Math.abs(c[1] - row) < 1)) continue
          const next = best.map<Cell>((c, i) => (i === s ? [column, row] : c))
          const score = clutter(next, lines, hasLoop)
          if (score < least - 0.01) [best, least, improved] = [next, score, true]
        }
      }
    }
  }
  return best
}

/** Sorts every column by the average height of the neighbours; quick enough for any size. */
function sortColumns(columns: number[][], lines: [number, number][]): Cell[] {
  const cells: Cell[] = []
  const place = () =>
    columns.forEach((column, x) => column.forEach((s, i) => (cells[s] = [x, i - (column.length - 1) / 2])))
  place()
  for (let round = 0; round < 8; round++) {
    for (const column of columns) {
      const height = new Map(
        column.map((s) => {
          const near = lines.flatMap(([a, b]) => (a === s ? [cells[b]![1]] : b === s ? [cells[a]![1]] : []))
          return [s, near.length ? near.reduce((sum, y) => sum + y, 0) / near.length : cells[s]![1]]
        }),
      )
      column.sort((a, b) => height.get(a)! - height.get(b)!)
    }
    place()
  }
  return cells
}

/** Positions for states 0 to `count` - 1, given their connections and the start states. */
export function layout(count: number, moves: [number, number][], starts: number[], columnWidth = COLUMN): Point[] {
  const depth: number[] = []
  const columns: number[][] = []
  // States that cannot be reached start a row of their own.
  for (const root of [...starts, ...Array.from({ length: count }, (_, i) => i)]) {
    if (depth[root] !== undefined) continue
    depth[root] = 0
    const queue = [root]
    for (const from of queue) {
      ;(columns[depth[from]!] ??= []).push(from)
      for (const [a, to] of moves) {
        if (a !== from || depth[to] !== undefined) continue
        depth[to] = depth[from]! + 1
        queue.push(to)
      }
    }
  }
  const isRoot = depth.map((d) => d === 0)
  // Two states connected in both directions count as one line.
  const pairs = new Set(moves.filter(([a, b]) => a !== b).map(([a, b]) => `${Math.min(a, b)} ${Math.max(a, b)}`))
  const lines = [...pairs].map((pair) => pair.split(' ').map(Number) as [number, number])
  const hasLoop = depth.map((_, s) => moves.some(([a, b]) => a === s && b === s))

  let cells: Cell[]
  if (count > MAX_ARRANGED) {
    cells = sortColumns(columns, lines)
  } else {
    const first: Cell[] = []
    columns.forEach((column, x) => column.forEach((s, i) => (first[s] = [x, i - (column.length - 1) / 2])))
    cells = arrange(first, lines, hasLoop, isRoot)
  }
  return cells.map(([column, row]) => ({ x: 200 + column * columnWidth, y: 300 + row * ROW }))
}

/** Rearranges a drawing. Bent lines go back to their default shape, because they fitted the old places. */
export function tidyUp(type: AutomatonType, states: State[], transitions: Transition[]) {
  const index = new Map(states.map((s, i) => [s.id, i]))
  const widest = Math.max(0, ...transitions.filter((t) => t.from !== t.to).map((t) => textWidth(canvasLabel(t, type))))
  const positions = layout(
    states.length,
    transitions.map((t) => [index.get(t.from)!, index.get(t.to)!]),
    states.flatMap((s, i) => (s.isStart ? [i] : [])),
    Math.max(COLUMN, 2 * NODE_RADIUS + widest + 70),
  )
  states.forEach((s, i) => {
    s.position = positions[i]!
    delete s.startAngle
  })
  for (const t of transitions) {
    delete t.curve
    delete t.loop
  }
}
