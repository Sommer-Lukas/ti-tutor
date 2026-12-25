/**
 * drawing.ts — The current automaton as a drawing outside the canvas.
 *
 * `drawingOf` repeats the shapes of the editor as lines, circles and texts.
 * The export formats (SVG and PNG here, PDF and LaTeX in their own files) only
 * translate these, so all of them show the same picture.
 */

import type { State, Transition } from './automaton'
import type { AutomatonType } from './automatonTypes'
import {
  NODE_RADIUS,
  START_ANGLE,
  angleBetween,
  controlPoint,
  defaultCurve,
  defaultLoop,
  loopSweep,
  pointAt,
} from './edgeGeometry'
import type { Point } from './edgeGeometry'
import { canvasLabel } from './transitionNotation'
import { tr } from './i18n'

export const FONT_SIZE = 15
export const LINE_WIDTH = 1.75
export const FINAL_RADIUS = NODE_RADIUS - 4
export const START_LENGTH = 48
const LABEL_PADDING = 4
const MARGIN = 12
const ARROW = { length: 10, half: 4.5 }
/** Space for the name inside a state. */
const NAME_WIDTH = 46

/** A cubic curve: start, two control points, end. */
export type Curve = [Point, Point, Point, Point]

export interface DrawnState {
  state: State
  fontSize: number
}

export interface DrawnLine {
  /** Missing for the start arrow. */
  transition?: Transition
  to: string
  /** From border to border. */
  curve: Curve
  /** The same line, stopping where the arrow head begins. */
  shaft: Curve
  arrow: [Point, Point, Point]
  label: string
  /** Middle of the line, where the label sits. */
  middle: Point
}

export interface Drawing {
  states: DrawnState[]
  lines: DrawnLine[]
  /** Boxes that keep the lines out of the labels. */
  labelBox: (line: DrawnLine) => { x: number; y: number; width: number; height: number }
  bounds: { x: number; y: number; width: number; height: number }
}

// prettier-ignore
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
]

/** Width of a character in thousandths of the font size. */
export function charWidth(char: string): number {
  if (char === 'ε') return 439
  const base = char.normalize('NFD').charCodeAt(0)
  return HELVETICA[base - 32] ?? (base < 0x2e80 ? 610 : 1000)
}

export const textWidth = (text: string, size = FONT_SIZE) =>
  ([...text].reduce((sum, c) => sum + charWidth(c), 0) * size) / 1000

export const curveAt = ([a, b, c, d]: Curve, u: number): Point => {
  const v = 1 - u
  const mix = (k: 'x' | 'y') => v ** 3 * a[k] + 3 * v * v * u * b[k] + 3 * v * u * u * c[k] + u ** 3 * d[k]
  return { x: mix('x'), y: mix('y') }
}

/** The head points at the centre of the state, like the line's last bit. */
function arrowAt(center: Point, angle: number): { arrow: DrawnLine['arrow']; base: Point } {
  const tip = pointAt(center, angle, NODE_RADIUS + LINE_WIDTH / 2)
  const base = pointAt(tip, angle, ARROW.length)
  return { arrow: [tip, pointAt(base, angle + 90, ARROW.half), pointAt(base, angle - 90, ARROW.half)], base }
}

/** A quadratic curve written as a cubic one. */
const quadratic = (from: Point, control: Point, to: Point): Curve => {
  const toward = (p: Point) => ({ x: p.x + ((control.x - p.x) * 2) / 3, y: p.y + ((control.y - p.y) * 2) / 3 })
  return [from, toward(from), toward(to), to]
}

function loopLine(center: Point, angle: number, size: number): Pick<DrawnLine, 'curve' | 'shaft' | 'arrow'> {
  const half = loopSweep(size) / 2
  // The far end of the curve lies at a quarter border plus three quarters control point.
  const reach = (size / Math.cos((half * Math.PI) / 180) - NODE_RADIUS / 4) / 0.75
  const [out, back] = [pointAt(center, angle - half, reach), pointAt(center, angle + half, reach)]
  const start = pointAt(center, angle - half, NODE_RADIUS)
  const { arrow, base } = arrowAt(center, angle + half)
  return { arrow, curve: [start, out, back, pointAt(center, angle + half, NODE_RADIUS)], shaft: [start, out, back, base] }
}

export function drawingOf(type: AutomatonType, states: State[], transitions: Transition[]): Drawing {
  const positions = new Map(states.map((s) => [s.id, s.position]))

  const lines: DrawnLine[] = transitions.map((transition) => {
    const from = positions.get(transition.from)!
    const to = positions.get(transition.to)!
    let shape: Pick<DrawnLine, 'curve' | 'shaft' | 'arrow'>
    if (transition.from === transition.to) {
      const { angle, size } = transition.loop ?? defaultLoop(transition, states, transitions)
      shape = loopLine(from, angle, size)
    } else {
      const c = controlPoint(from, to, transition.curve ?? defaultCurve(transition, states, transitions))
      const start = pointAt(from, angleBetween(from, c), NODE_RADIUS)
      const angle = angleBetween(to, c)
      const { arrow, base } = arrowAt(to, angle)
      shape = { arrow, curve: quadratic(start, c, pointAt(to, angle, NODE_RADIUS)), shaft: quadratic(start, c, base) }
    }
    return { transition, to: transition.to, ...shape, label: canvasLabel(transition, type), middle: curveAt(shape.curve, 0.5) }
  })

  for (const s of states) {
    if (!s.isStart) continue
    const angle = s.startAngle ?? START_ANGLE
    const start = pointAt(s.position, angle, NODE_RADIUS + START_LENGTH)
    const { arrow, base } = arrowAt(s.position, angle)
    const end = pointAt(s.position, angle, NODE_RADIUS)
    lines.push({ to: s.id, curve: [start, start, end, end], shaft: [start, start, base, base], arrow, label: '', middle: start })
  }

  const labelBox: Drawing['labelBox'] = ({ label, middle }) => {
    const width = textWidth(label) + 2 * LABEL_PADDING
    const height = FONT_SIZE + 2 * LABEL_PADDING
    return { x: middle.x - width / 2, y: middle.y - height / 2, width, height }
  }

  const points = [
    ...states.flatMap(({ position: { x, y } }) => [
      { x: x - NODE_RADIUS, y: y - NODE_RADIUS },
      { x: x + NODE_RADIUS, y: y + NODE_RADIUS },
    ]),
    ...lines.flatMap((line) => {
      const outline = Array.from({ length: 21 }, (_, i) => curveAt(line.curve, i / 20))
      if (!line.label) return outline
      const { x, y, width, height } = labelBox(line)
      return [...outline, { x, y }, { x: x + width, y: y + height }]
    }),
  ]
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)]
  const [x, y] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN]
  return {
    states: states.map((state) => ({
      state,
      fontSize: Math.min(FONT_SIZE, (FONT_SIZE * NAME_WIDTH) / Math.max(1, textWidth(state.label))),
    })),
    lines,
    labelBox,
    bounds: { x, y, width: Math.max(...xs) + MARGIN - x, height: Math.max(...ys) + MARGIN - y },
  }
}

// ---------------------------------------------------------------------------
// SVG and PNG
// ---------------------------------------------------------------------------

const round = (n: number) => Math.round(n * 100) / 100
const at = (p: Point) => `${round(p.x)} ${round(p.y)}`
/** Characters XML does not allow at all are dropped. */
const escapeXml = (text: string) =>
  [...text]
    .filter((c) => c >= ' ')
    .join('')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

export function toSvg({ states, lines, labelBox, bounds }: Drawing): string {
  const text = (p: Point, content: string, size: number) =>
    `<text x="${round(p.x)}" y="${round(p.y + size * 0.35)}" font-size="${round(size)}">${escapeXml(content)}</text>`
  const box = [bounds.x, bounds.y, bounds.width, bounds.height].map(round)
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${box[2]}" height="${box[3]}" font-family="Helvetica, Arial, sans-serif" text-anchor="middle">`,
    `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="#fff"/>`,
    `<g fill="none" stroke="#000" stroke-width="${LINE_WIDTH}">`,
    ...lines.map(({ shaft: [a, b, c, d] }) => `<path d="M${at(a)} C${at(b)} ${at(c)} ${at(d)}"/>`),
    ...states.flatMap(({ state: { position: p, isFinal } }) =>
      [NODE_RADIUS, ...(isFinal ? [FINAL_RADIUS] : [])].map((r) => `<circle cx="${round(p.x)}" cy="${round(p.y)}" r="${r}" fill="#fff"/>`),
    ),
    '</g>',
    ...lines.map(({ arrow }) => `<path d="M${arrow.map(at).join(' L')}Z"/>`),
    ...lines
      .filter((l) => l.label)
      .flatMap((line) => {
        const { x, y, width, height } = labelBox(line)
        return [
          `<rect x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${round(height)}" fill="#fff"/>`,
          text(line.middle, line.label, FONT_SIZE),
        ]
      }),
    ...states.map(({ state, fontSize }) => text(state.position, state.label, fontSize)),
    '</svg>',
  ].join('\n')
}

export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/** Sharp enough for print, but small enough for every browser's canvas. */
const PNG_SCALE = 4
const PNG_MAX_SIDE = 8000

export async function toPng(drawing: Drawing): Promise<Blob> {
  const { width, height } = drawing.bounds
  const image = new Image()
  image.src = svgUrl(toSvg(drawing))
  await image.decode()
  const scale = Math.min(PNG_SCALE, PNG_MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(tr('Das Bild konnte nicht erstellt werden.', 'The image could not be created.')))), 'image/png'),
  )
}
