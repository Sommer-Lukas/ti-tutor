/**
 * edgeGeometry.ts — Shapes of transitions on the canvas.
 *
 * Pure functions that (a) pick a readable default shape for transitions the
 * user has not shaped, and (b) translate a drag on a line into a new shape so
 * that the grabbed part of the line stays under the cursor.
 *
 * Angles are in degrees, 0 = right, 90 = below (canvas y points down).
 */

import type { CurveShape, LoopShape, State, Transition } from './automaton'

export interface Point {
  x: number
  y: number
}

export const NODE_RADIUS = 28
export const START_ANGLE = 180
export const LOOP_SIZE = 80
export const LOOP_MIN_SIZE = 56
export const LOOP_MAX_SIZE = 400

/** Control point offset between neighbouring parallel transitions. */
const PARALLEL_GAP = 72
/** Free space kept between a default line and an unrelated state. */
const STATE_CLEARANCE = NODE_RADIUS + 14
/** Bends flatter than this (control point offset) snap to a straight line. */
const STRAIGHT_SNAP = 14
/** Loops closer than this to a multiple of 45° snap to it. */
const ANGLE_SNAP = 5

const toRad = (deg: number) => (deg * Math.PI) / 180
const toDeg = (rad: number) => (rad * 180) / Math.PI
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Normalises an angle to (-180, 180]. */
export const normalizeAngle = (deg: number): number => {
  const a = ((deg % 360) + 360) % 360
  return a > 180 ? a - 360 : a
}

export const angleBetween = (from: Point, to: Point): number =>
  toDeg(Math.atan2(to.y - from.y, to.x - from.x))

export const pointAt = (center: Point, angle: number, radius: number): Point => ({
  x: center.x + Math.cos(toRad(angle)) * radius,
  y: center.y + Math.sin(toRad(angle)) * radius,
})

export const snapAngle = (deg: number): number => {
  const nearest = Math.round(deg / 45) * 45
  return normalizeAngle(Math.abs(deg - nearest) <= ANGLE_SNAP ? nearest : deg)
}

// ---------------------------------------------------------------------------
// Curves between two states
// ---------------------------------------------------------------------------

export const controlPoint = (s: Point, t: Point, curve: CurveShape): Point => {
  const len = distance(s, t) || 1
  const nx = -(t.y - s.y) / len
  const ny = (t.x - s.x) / len
  return {
    x: s.x + (t.x - s.x) * curve.weight + nx * curve.distance,
    y: s.y + (t.y - s.y) * curve.weight + ny * curve.distance,
  }
}

const toCurve = (s: Point, t: Point, c: Point): CurveShape => {
  const len = distance(s, t) || 1
  const dx = (t.x - s.x) / len
  const dy = (t.y - s.y) / len
  return {
    distance: (c.x - s.x) * -dy + (c.y - s.y) * dx,
    weight: ((c.x - s.x) * dx + (c.y - s.y) * dy) / len,
  }
}

/** The line starts and ends on the state's border, facing the control point. */
const endpoints = (s: Point, t: Point, c: Point): [Point, Point] => [
  pointAt(s, angleBetween(s, c), NODE_RADIUS),
  pointAt(t, angleBetween(t, c), NODE_RADIUS),
]

export const curvePoint = (s: Point, t: Point, curve: CurveShape, u: number): Point => {
  const c = controlPoint(s, t, curve)
  const [p0, p2] = endpoints(s, t, c)
  const a = (1 - u) ** 2
  const b = 2 * u * (1 - u)
  const d = u ** 2
  return { x: a * p0.x + b * c.x + d * p2.x, y: a * p0.y + b * c.y + d * p2.y }
}

/** Curve parameter of the point on the line that is closest to `p`. */
export const nearestParam = (s: Point, t: Point, curve: CurveShape, p: Point): number => {
  let best = 0.5
  let bestDistance = Infinity
  for (let i = 0; i <= 50; i++) {
    const d = distance(curvePoint(s, t, curve, i / 50), p)
    if (d < bestDistance) {
      bestDistance = d
      best = i / 50
    }
  }
  return best
}

/**
 * Bends a line that was grabbed at `grab` so the grabbed spot follows the
 * cursor to `cursor`.
 */
export const bendCurve = (
  s: Point,
  t: Point,
  start: CurveShape,
  grab: Point,
  cursor: Point,
): CurveShape => {
  // Close to a state a small movement would swing the whole curve, so the
  // grabbed spot is treated as lying a little further along the line.
  const u = clamp(nearestParam(s, t, start, grab), 0.25, 0.75)
  const from = curvePoint(s, t, start, u)
  const target = { x: from.x + cursor.x - grab.x, y: from.y + cursor.y - grab.y }

  // The end points depend on the control point, so approach it iteratively.
  let c = controlPoint(s, t, start)
  const b = 2 * u * (1 - u)
  for (let i = 0; i < 12; i++) {
    const [p0, p2] = endpoints(s, t, c)
    c = {
      x: (target.x - (1 - u) ** 2 * p0.x - u ** 2 * p2.x) / b,
      y: (target.y - (1 - u) ** 2 * p0.y - u ** 2 * p2.y) / b,
    }
  }

  const curve = toCurve(s, t, c)
  if (Math.abs(curve.distance) < STRAIGHT_SNAP) return { distance: 0, weight: 0.5 }
  return { distance: curve.distance, weight: clamp(curve.weight, -0.5, 1.5) }
}

const isBlocked = (s: Point, t: Point, curve: CurveShape, obstacles: Point[]): boolean => {
  for (let i = 1; i < 20; i++) {
    const p = curvePoint(s, t, curve, i / 20)
    if (obstacles.some((o) => distance(o, p) < STATE_CLEARANCE)) return true
  }
  return false
}

/** Default bend: spreads parallel transitions and steers around other states. */
export const defaultCurve = (
  transition: Transition,
  states: State[],
  transitions: Transition[],
): CurveShape => {
  const straight = { distance: 0, weight: 0.5 }
  const source = states.find((s) => s.id === transition.from)
  const target = states.find((s) => s.id === transition.to)
  if (!source || !target) return straight

  const siblings = transitions.filter(
    (t) =>
      (t.from === transition.from && t.to === transition.to) ||
      (t.from === transition.to && t.to === transition.from),
  )
  // Offsets are measured along one fixed direction for the whole bundle so
  // that forward and backward transitions end up on different sides.
  const [a, b] = [transition.from, transition.to].sort() as [string, string]
  const flipped = transition.from !== a
  const ordered = [
    ...siblings.filter((t) => t.from === a),
    ...siblings.filter((t) => t.from === b),
  ]
  const index = ordered.findIndex((t) => t.id === transition.id)
  const slot = ((ordered.length - 1) / 2 - index) * -PARALLEL_GAP

  const obstacles = states
    .filter((s) => s.id !== source.id && s.id !== target.id)
    .map((s) => s.position)

  // Loops sit on top by default, so prefer detours that lead below the states.
  const first = flipped ? target : source
  const second = flipped ? source : target
  const below = second.position.x >= first.position.x ? 1 : -1
  const detours = [0, 130, -130, 180, -180, 240, -240]

  const shapeFor = (detour: number): CurveShape => {
    const offset = slot + detour * below
    return { distance: flipped ? -offset : offset, weight: 0.5 }
  }
  const free = detours
    .map(shapeFor)
    .find((shape) => !isBlocked(source.position, target.position, shape, obstacles))
  return free ?? shapeFor(0)
}

// ---------------------------------------------------------------------------
// Self-loops
// ---------------------------------------------------------------------------

/** Opening angle of a loop; long loops get slimmer so they do not balloon. */
export const loopSweep = (size: number): number => clamp(72 - (size - LOOP_SIZE) * 0.12, 40, 72)

/** Drag on a loop: distance changes its size, direction rotates it. */
export const dragLoop = (
  center: Point,
  start: LoopShape,
  grab: Point,
  cursor: Point,
): LoopShape => {
  const grabRadius = Math.max(distance(center, grab), start.size * 0.6)
  const size = start.size * (distance(center, cursor) / grabRadius)
  const angle = start.angle + angleBetween(center, cursor) - angleBetween(center, grab)
  return { size: clamp(size, LOOP_MIN_SIZE, LOOP_MAX_SIZE), angle: snapAngle(normalizeAngle(angle)) }
}

const LOOP_SIDES = [-90, 90, -45, -135, 45, 135, 0, 180]

/** Default loop: the first side of the state that is not used by anything else. */
export const defaultLoop = (
  transition: Transition,
  states: State[],
  transitions: Transition[],
): LoopShape => {
  const state = states.find((s) => s.id === transition.from)
  if (!state) return { angle: -90, size: LOOP_SIZE }

  const used: number[] = []
  if (state.isStart) used.push(state.startAngle ?? START_ANGLE)
  for (const t of transitions) {
    if (t.from === t.to) continue
    const otherId = t.from === state.id ? t.to : t.to === state.id ? t.from : null
    const other = states.find((s) => s.id === otherId)
    if (other) used.push(angleBetween(state.position, other.position))
  }

  const loops = transitions.filter((t) => t.from === state.id && t.to === state.id)
  for (const l of loops) if (l.loop) used.push(l.loop.angle)

  const gap = (angle: number) =>
    Math.min(180, ...used.map((u) => Math.abs(normalizeAngle(u - angle))))

  for (const loop of loops) {
    if (loop.loop) continue
    let angle = LOOP_SIDES.find((side) => gap(side) >= 44)
    angle ??= LOOP_SIDES.reduce((best, side) => (gap(side) > gap(best) ? side : best))
    if (loop.id === transition.id) return { angle, size: LOOP_SIZE }
    used.push(angle)
  }
  return { angle: -90, size: LOOP_SIZE }
}

// ---------------------------------------------------------------------------
// Movement along a transition
// ---------------------------------------------------------------------------

/**
 * Points at equal distances along a line made of quadratic curves, one per
 * control point. Successive curves meet halfway between their control points.
 */
export const samplePath = (start: Point, controls: Point[], end: Point, count = 40): Point[] => {
  const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const inner = controls.length ? controls : [middle(start, end)]
  const fine: Point[] = [start]
  inner.forEach((c, i) => {
    const from = i === 0 ? start : middle(inner[i - 1]!, c)
    const to = i === inner.length - 1 ? end : middle(c, inner[i + 1]!)
    for (let k = 1; k <= 32; k++) {
      const u = k / 32
      const [a, b, d] = [(1 - u) ** 2, 2 * u * (1 - u), u ** 2]
      fine.push({ x: a * from.x + b * c.x + d * to.x, y: a * from.y + b * c.y + d * to.y })
    }
  })

  const lengths = [0]
  for (let i = 1; i < fine.length; i++) lengths.push(lengths[i - 1]! + distance(fine[i - 1]!, fine[i]!))
  const total = lengths[lengths.length - 1]!
  let k = 1
  return Array.from({ length: count + 1 }, (_, i) => {
    const wanted = (total * i) / count
    while (k < fine.length - 1 && lengths[k]! < wanted) k++
    const [a, b] = [fine[k - 1]!, fine[k]!]
    const part = (wanted - lengths[k - 1]!) / (lengths[k]! - lengths[k - 1]! || 1)
    return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }
  })
}

export const alongPath = (path: Point[], progress: number): Point => {
  const at = clamp(progress, 0, 1) * (path.length - 1)
  const a = path[Math.floor(at)]!
  const b = path[Math.ceil(at)]!
  const part = at - Math.floor(at)
  return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part }
}
