/**
 * language.ts — Regular languages as code: conditions such as "ends in ab" are
 * combined into the smallest DFA, and two languages can be compared exactly.
 *
 * Nothing here is guessed. The language model only translates a sentence into
 * conditions (see ai/describe.ts), and the exercises describe their solution
 * with the same conditions (see solutions.ts).
 */

import type { State, Transition } from './automaton'

export type Compare = 'min' | 'max' | 'exact' | 'multiple'

export type Condition =
  | { kind: 'starts' | 'ends' | 'contains' | 'equals'; text: string }
  /** How often a text occurs; overlapping occurrences count. */
  | { kind: 'count'; text: string; compare: Compare; n: number }
  | { kind: 'length'; compare: Compare; n: number }
  /** The n-th symbol, counted from the start or from the end. */
  | { kind: 'position'; text: string; n: number; fromEnd: boolean }
  /** Regular expression with | * + ? and brackets; a dot is any symbol. */
  | { kind: 'pattern'; text: string }
  /** The word read as a number in base 2 or 10; the empty word is 0. */
  | { kind: 'divisible'; n: number; base: number }

export type Language = Condition | { all: Language[] } | { any: Language[] } | { not: Language }

/** Reads a word symbol by symbol. States are strings, so they can be compared. */
export interface Machine {
  start: string
  step(state: string, symbol: string): string
  accepts(state: string): boolean
}

export class LanguageError extends Error {}

// ---------------------------------------------------------------------------
// Regular expressions
// ---------------------------------------------------------------------------

type Expression =
  | { op: 'symbol'; symbol: string | null }
  | { op: 'empty' }
  | { op: 'join'; left: Expression; right: Expression }
  | { op: 'choice'; left: Expression; right: Expression }
  | { op: 'star'; inner: Expression }

const EMPTY: Expression = { op: 'empty' }
const join = (left: Expression, right: Expression): Expression => ({ op: 'join', left, right })
const choice = (left: Expression, right: Expression): Expression => ({ op: 'choice', left, right })
const star = (inner: Expression): Expression => ({ op: 'star', inner })
const ANY: Expression = { op: 'symbol', symbol: null }
const literal = (text: string) =>
  [...text].reduceRight<Expression>((rest, symbol) => join({ op: 'symbol', symbol }, rest), EMPTY)
const repeat = (inner: Expression, n: number): Expression => (n > 0 ? join(inner, repeat(inner, n - 1)) : EMPTY)

export function parsePattern(source: string): Expression {
  const symbols = [...source.replace(/\s/g, '')]
  let at = 0
  const parseChoice = (): Expression => {
    let left = parseJoin()
    while (symbols[at] === '|') {
      at++
      left = choice(left, parseJoin())
    }
    return left
  }
  const parseJoin = (): Expression => {
    let left = EMPTY
    while (at < symbols.length && symbols[at] !== '|' && symbols[at] !== ')') left = join(left, parseRepeat())
    return left
  }
  const parseRepeat = (): Expression => {
    let inner = parseAtom()
    while (symbols[at] === '*' || symbols[at] === '+' || symbols[at] === '?') {
      const mark = symbols[at++]
      inner = mark === '*' ? star(inner) : mark === '+' ? join(inner, star(inner)) : choice(inner, EMPTY)
    }
    return inner
  }
  const parseAtom = (): Expression => {
    const symbol = symbols[at++]!
    if (symbol === '(') {
      const inner = parseChoice()
      if (symbols[at++] !== ')') throw new LanguageError('In der Form fehlt eine schließende Klammer.')
      return inner
    }
    if ('*+?'.includes(symbol)) throw new LanguageError(`Vor „${symbol}“ muss in der Form ein Zeichen stehen.`)
    if (symbol === 'ε') return EMPTY
    return symbol === '.' ? ANY : { op: 'symbol', symbol }
  }
  const result = parseChoice()
  if (at < symbols.length) throw new LanguageError('In der Form ist eine Klammer zu viel.')
  return result
}

/** Follows all ways through the expression at once. */
function expressionMachine(expression: Expression): Machine {
  const moves: { symbol: string | null; to: number }[][] = []
  const jumps: number[][] = []
  const add = () => {
    moves.push([])
    jumps.push([])
    return moves.length - 1
  }
  /** Returns the state before the expression, given the one after it. */
  const build = (e: Expression, end: number): number => {
    if (e.op === 'empty') return end
    if (e.op === 'join') return build(e.left, build(e.right, end))
    const start = add()
    if (e.op === 'symbol') moves[start]!.push({ symbol: e.symbol, to: end })
    else if (e.op === 'choice') jumps[start]!.push(build(e.left, end), build(e.right, end))
    else jumps[start]!.push(end, build(e.inner, start))
    return start
  }
  const end = add()
  const start = build(expression, end)
  const close = (ids: number[]) => {
    const seen = new Set<number>()
    const open = [...ids]
    while (open.length) {
      const id = open.pop()!
      if (seen.has(id)) continue
      seen.add(id)
      open.push(...jumps[id]!)
    }
    return [...seen].sort((a, b) => a - b).join(',')
  }
  const idsOf = (state: string) => (state ? state.split(',').map(Number) : [])
  return {
    start: close([start]),
    step: (state, symbol) =>
      close(idsOf(state).flatMap((id) => moves[id]!.filter((m) => m.symbol === null || m.symbol === symbol).map((m) => m.to))),
    accepts: (state) => idsOf(state).includes(end),
  }
}

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

const compares = (compare: Compare, count: number, n: number) =>
  compare === 'min' ? count >= n : compare === 'max' ? count <= n : compare === 'exact' ? count === n : count % n === 0

function countMachine(compare: Compare, n: number, isHit: (tail: string) => boolean, tailLength: number): Machine {
  // Counting on makes no difference once the limit has been passed.
  const next = (count: number) => (compare === 'multiple' ? (count + 1) % n : Math.min(count + 1, n + 1))
  return {
    start: '0|',
    step(state, symbol) {
      const bar = state.indexOf('|')
      const tail = [...state.slice(bar + 1), symbol].slice(-tailLength).join('')
      const count = Number(state.slice(0, bar))
      const kept = [...tail].slice(tailLength > 1 ? -(tailLength - 1) : tail.length).join('')
      return `${isHit(tail) ? next(count) : count}|${kept}`
    },
    accepts: (state) => compares(compare, Number(state.slice(0, state.indexOf('|'))), n),
  }
}

function conditionMachine(c: Condition): Machine {
  switch (c.kind) {
    case 'starts':
      return expressionMachine(join(literal(c.text), star(ANY)))
    case 'ends':
      return expressionMachine(join(star(ANY), literal(c.text)))
    case 'contains':
      return expressionMachine(join(star(ANY), join(literal(c.text), star(ANY))))
    case 'equals':
      return expressionMachine(literal(c.text))
    case 'pattern':
      return expressionMachine(parsePattern(c.text))
    case 'position':
      return expressionMachine(
        c.fromEnd
          ? join(star(ANY), join(literal(c.text), repeat(ANY, c.n - 1)))
          : join(repeat(ANY, c.n - 1), join(literal(c.text), star(ANY))),
      )
    case 'count':
      return countMachine(c.compare, c.n, (tail) => tail === c.text, [...c.text].length)
    case 'length':
      return countMachine(c.compare, c.n, () => true, 1)
    case 'divisible':
      return {
        start: '0',
        step: (state, symbol) => String((Number(state) * c.base + Number(symbol)) % c.n),
        accepts: (state) => state === '0',
      }
  }
}

export function machineFor(language: Language): Machine {
  if ('kind' in language) return conditionMachine(language)
  if ('not' in language) {
    const inner = machineFor(language.not)
    return { ...inner, accepts: (state) => !inner.accepts(state) }
  }
  const isAll = 'all' in language
  const parts = (isAll ? language.all : language.any).map(machineFor)
  const statesOf = (state: string) => JSON.parse(state) as string[]
  return {
    start: JSON.stringify(parts.map((p) => p.start)),
    step: (state, symbol) => JSON.stringify(statesOf(state).map((s, i) => parts[i]!.step(s, symbol))),
    accepts: (state) => {
      const test = (s: string, i: number) => parts[i]!.accepts(s)
      return isAll ? statesOf(state).every(test) : statesOf(state).some(test)
    },
  }
}

/** A drawn DFA or NFA. Missing transitions lead to the empty set, which accepts nothing. */
export function machineOf(states: State[], transitions: Transition[]): Machine {
  const finals = new Set(states.filter((s) => s.isFinal).map((s) => s.id))
  const encode = (ids: string[]) => JSON.stringify([...new Set(ids)].sort())
  return {
    start: encode(states.filter((s) => s.isStart).map((s) => s.id)),
    step(state, symbol) {
      const ids = new Set(JSON.parse(state) as string[])
      return encode(transitions.filter((t) => ids.has(t.from) && t.symbol === symbol).map((t) => t.to))
    },
    accepts: (state) => (JSON.parse(state) as string[]).some((id) => finals.has(id)),
  }
}

export function acceptsWord(machine: Machine, word: string): boolean {
  let state = machine.start
  for (const symbol of word) state = machine.step(state, symbol)
  return machine.accepts(state)
}

// ---------------------------------------------------------------------------
// Smallest DFA
// ---------------------------------------------------------------------------

export interface Table {
  /** For every state the next state for every symbol, or -1 if no word can be accepted from there. */
  next: number[][]
  final: boolean[]
}

const MAX_STATES = 3000

/** The smallest DFA, numbered in the order the states are reached. State 0 is the start. */
export function smallestTable(machine: Machine, alphabet: string[]): Table {
  const ids = new Map([[machine.start, 0]])
  const states = [machine.start]
  const next: number[][] = []
  for (let i = 0; i < states.length; i++) {
    next.push(
      alphabet.map((symbol) => {
        const target = machine.step(states[i]!, symbol)
        if (!ids.has(target)) {
          if (states.length >= MAX_STATES) throw new LanguageError('Dafür wären zu viele Zustände nötig.')
          ids.set(target, states.length)
          states.push(target)
        }
        return ids.get(target)!
      }),
    )
  }
  const final = states.map((s) => machine.accepts(s))

  // Splits groups until all states in a group behave the same.
  let group = final.map(Number)
  for (let count = new Set(group).size; ; ) {
    const names = new Map<string, number>()
    group = group.map((own, i) => {
      const name = [own, ...next[i]!.map((t) => group[t])].join()
      if (!names.has(name)) names.set(name, names.size)
      return names.get(name)!
    })
    if (names.size === count) break
    count = names.size
  }

  const useful = new Set(states.flatMap((_, i) => (final[i] ? [group[i]!] : [])))
  for (let size = -1; size !== useful.size; ) {
    size = useful.size
    states.forEach((_, i) => next[i]!.some((t) => useful.has(group[t]!)) && useful.add(group[i]!))
  }

  const order = [group[0]!]
  const result: Table = { next: [], final: [] }
  for (let i = 0; i < order.length; i++) {
    const member = group.indexOf(order[i]!)
    result.final.push(final[member]!)
    result.next.push(
      next[member]!.map((t) => {
        const target = group[t]!
        if (!useful.has(target)) return -1
        if (!order.includes(target)) order.push(target)
        return order.indexOf(target)
      }),
    )
  }
  return result
}

const COLUMN = 170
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

/** Moves single states to free places as long as the drawing gets clearer. The start stays on the left. */
function arrange(cells: Cell[], lines: [number, number][], hasLoop: boolean[]): Cell[] {
  if (cells.length > MAX_ARRANGED) return cells
  const columns = Math.max(...cells.map((c) => c[0]))
  const rows = cells.map((c) => c[1])
  let best = cells
  let least = clutter(best, lines, hasLoop)
  for (let improved = true; improved; ) {
    improved = false
    for (let s = 1; s < cells.length; s++) {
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

/** Draws the table: columns by distance from the start, so most lines lead to the right. */
export function drawTable({ next, final }: Table, alphabet: string[]): { states: State[]; transitions: Transition[] } {
  const depth = [0]
  const queue = [0]
  for (const from of queue) {
    for (const to of next[from]!) {
      if (to < 0 || depth[to] !== undefined) continue
      depth[to] = depth[from]! + 1
      queue.push(to)
    }
  }
  const columns: number[][] = []
  queue.forEach((s) => (columns[depth[s]!] ??= []).push(s))
  const lines = next.flatMap((row, from) =>
    [...new Set(row)].filter((to) => to > from || (to >= 0 && to < from && !next[to]!.includes(from))).map<[number, number]>((to) => [from, to]),
  )
  const cells = arrange(
    next.map<Cell>((_, i) => {
      const column = columns[depth[i]!]!
      return [depth[i]!, column.indexOf(i) - (column.length - 1) / 2]
    }),
    lines,
    next.map((row, i) => row.includes(i)),
  )
  const states = next.map<State>((_, i) => ({
    id: `q${i}`,
    label: `q${i}`,
    isStart: i === 0,
    isFinal: final[i]!,
    position: {
      x: 200 + cells[i]![0] * COLUMN,
      y: 300 + cells[i]![1] * ROW,
    },
  }))
  const transitions = next.flatMap((row, from) =>
    row.flatMap<Transition>((to, i) =>
      to < 0 ? [] : [{ id: `${from}-${i}`, from: `q${from}`, to: `q${to}`, symbol: alphabet[i]! }],
    ),
  )
  return { states, transitions }
}

// ---------------------------------------------------------------------------
// Comparing and listing words
// ---------------------------------------------------------------------------

/** Visits every reachable combination of both machines, shortest words first. */
function* walk(a: Machine, b: Machine, alphabet: string[]) {
  const seen = new Set<string>()
  const queue = [{ a: a.start, b: b.start, word: '' }]
  for (const entry of queue) {
    const key = `${entry.a}\n${entry.b}`
    if (seen.has(key)) continue
    if (seen.size > 50000) throw new LanguageError('Der Vergleich ist zu groß.')
    seen.add(key)
    yield entry
    for (const c of alphabet) queue.push({ a: a.step(entry.a, c), b: b.step(entry.b, c), word: entry.word + c })
  }
}

/** The shortest word only one of the machines accepts, or null if they accept the same words. */
export function shortestDifference(a: Machine, b: Machine, alphabet: string[]): string | null {
  for (const entry of walk(a, b, alphabet)) {
    if (a.accepts(entry.a) !== b.accepts(entry.b)) return entry.word
  }
  return null
}

export interface Conflict {
  /** Two words that lead to the same state although they mean different things. */
  words: [string, string]
  /** With this appended, only the first word belongs to the language. */
  suffix: string
  state: string
}

/**
 * Finds a state on the way of `word` that is reached by two words which would
 * need different states: with the same rest of the word, only one belongs to
 * the language. Then a state is missing, or a transition leads to the wrong one.
 */
export function findConflict(drawn: Machine, wanted: Machine, alphabet: string[], word: string): Conflict | null {
  const reached = new Map<string, { b: string; word: string }[]>()
  for (const { a, b, word: prefix } of walk(drawn, wanted, alphabet)) {
    if (!reached.has(a)) reached.set(a, [])
    reached.get(a)!.push({ b, word: prefix })
  }
  let state = drawn.start
  for (const symbol of ['', ...word]) {
    if (symbol) state = drawn.step(state, symbol)
    if (state === '[]') return null
    const [first, ...others] = reached.get(state) ?? []
    for (const other of others) {
      const suffix = shortestDifference({ ...wanted, start: first!.b }, { ...wanted, start: other.b }, alphabet)
      if (suffix === null) continue
      const isFirst = acceptsWord(wanted, first!.word + suffix)
      return { state, suffix, words: isFirst ? [first!.word, other.word] : [other.word, first!.word] }
    }
  }
  return null
}

/** All words up to a number, shortest first. */
export function* wordsOver(alphabet: string[], limit: number): Generator<string> {
  let words = ['']
  for (let count = 0; words.length; ) {
    for (const word of words) {
      if (count++ >= limit) return
      yield word
    }
    const longer: string[] = []
    for (const word of words) for (const c of alphabet) if (longer.length < limit) longer.push(word + c)
    words = longer
  }
}

/** The shortest accepted and rejected words. */
export function shortestWords(machine: Machine, alphabet: string[], count: number) {
  const accepted: string[] = []
  const rejected: string[] = []
  for (const word of wordsOver(alphabet, 3000)) {
    const list = acceptsWord(machine, word) ? accepted : rejected
    if (list.length < count) list.push(word)
    if (accepted.length === count && rejected.length === count) break
  }
  return { accepted, rejected }
}
