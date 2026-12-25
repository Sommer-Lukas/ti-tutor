/** drawingTikz.ts — Writes a drawing as LaTeX code, using TikZ and its automata library. */

import { START_LENGTH, textWidth } from './drawing'
import type { State } from './automaton'
import type { Drawing } from './drawing'
import { NODE_RADIUS, START_ANGLE } from './edgeGeometry'
import type { Point } from './edgeGeometry'
import { tr } from './i18n'

/** Pixels on the canvas per centimetre: a state is 1 cm wide. */
const PER_CM = 2 * NODE_RADIUS
/** Text width of LaTeX's article class. */
const MAX_WIDTH = 12

const SPECIAL: Record<string, string> = {
  ε: '$\\varepsilon$',
  '□': '$\\square$',
  '\\': '\\textbackslash{}',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}',
  '"': '\\char34{}',
  '<': '$<$',
  '>': '$>$',
  '|': '$|$',
  α: '$\\alpha$',
  β: '$\\beta$',
  γ: '$\\gamma$',
  δ: '$\\delta$',
  λ: '$\\lambda$',
  σ: '$\\sigma$',
  ω: '$\\omega$',
  Γ: '$\\Gamma$',
  Σ: '$\\Sigma$',
}

const escapeTex = (text: string) =>
  [...text].map((c) => SPECIAL[c] ?? (/[#$%&_{}]/.test(c) ? `\\${c}` : c)).join('')

/** q0 is written as q with an index, as in textbooks. */
const nameToTex = (label: string) => {
  const plain = label.trim().replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080))
  const indexed = plain.match(/^([A-Za-z])_?(\d+)$/)
  return indexed ? `$${indexed[1]}_{${indexed[2]}}$` : escapeTex(label)
}

export function toTikz({ states, lines, bounds }: Drawing): string {
  const n = (value: number) => String(Math.round((value / PER_CM) * 100) / 100 || 0)
  // The first state is the origin; TikZ counts upwards.
  const origin = states[0]?.state.position ?? { x: 0, y: 0 }
  const at = (p: Point) => `(${n(p.x - origin.x)},${n(origin.y - p.y)})`
  const names = new Map(states.map(({ state }, i) => [state.id, `s${i}`]))

  const width = bounds.width / PER_CM
  const options = [
    '->',
    '>={Stealth[round]}',
    'semithick',
    'initial text={}',
    `initial distance=${n(START_LENGTH)}cm`,
    'every state/.style={minimum size=1cm, inner sep=1pt}',
    'every edge label/.style={fill=white, inner sep=2pt}',
    ...(width > MAX_WIDTH ? [`scale=${(MAX_WIDTH / width).toFixed(2)}`, 'transform shape'] : []),
  ]

  const nodes = states.map(({ state }) => {
    const style = [
      'state',
      ...(state.isStart && startsLeft(state) ? ['initial'] : []),
      ...(state.isFinal ? ['accepting'] : []),
    ]
    const name = nameToTex(state.label)
    const isWide = textWidth(state.label) > 46
    return `  \\node[${style.join(', ')}] (${names.get(state.id)}) at ${at(state.position)} {${isWide ? `\\resizebox{0.8cm}{!}{${name}}` : name}};`
  })

  const edges = lines.flatMap(({ transition, to, curve: [a, b, c], label }) =>
    transition
      ? `  \\draw (${names.get(transition.from)}) .. controls ${at(b)} and ${at(c)} .. node[every edge label] {${escapeTex(label)}} (${names.get(transition.to)});`
      : // `initial` only knows four directions.
        states.some(({ state }) => state.id === to && !startsLeft(state))
        ? `  \\draw ${at(a)} -- (${names.get(to)});`
        : [],
  )

  return [
    '\\begin{tikzpicture}[',
    ...options.map((o) => `    ${o},`),
    '  ]',
    ...nodes,
    '',
    ...edges,
    '\\end{tikzpicture}',
  ].join('\n')
}

const startsLeft = (state: State) => Math.abs(state.startAngle ?? START_ANGLE) === 180

const packagesFor = (code: string) => [
  '\\usepackage{tikz}',
  ...(code.includes('\\square') ? ['\\usepackage{amssymb}'] : []),
  '\\usetikzlibrary{automata, arrows.meta}',
]

/** For pasting into a document; names what its preamble needs. */
export const toTikzSnippet = (drawing: Drawing) => {
  const code = toTikz(drawing)
  return [tr('% In die Präambel:', '% Add to the preamble:'), ...packagesFor(code).map((p) => `% ${p}`), code, ''].join('\n')
}

/** A file that can be compiled as it is, with nothing but TikZ installed. */
export const toTexFile = (drawing: Drawing) => {
  const code = toTikz(drawing)
  return [
    '\\documentclass{article}',
    ...packagesFor(code),
    '\\pagestyle{empty}',
    '',
    '\\begin{document}',
    '\\begin{center}',
    code,
    '\\end{center}',
    '\\end{document}',
    '',
  ].join('\n')
}
