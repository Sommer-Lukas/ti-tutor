/**
 * solutions.ts — What every exercise asks for, in a form that can be checked.
 *
 * DFA and NFA exercises are compared exactly. No such comparison exists for
 * PDAs and Turing machines, so those are tried on many words. Never shown to
 * the user as a solution.
 */

import type { ExerciseTestCase } from './exercises'
import type { Condition, Language } from './language'

export type Solution =
  | { alphabet: string[]; language: Language }
  | {
      alphabet: string[]
      /** What should happen with a word, or null if the exercise does not say. */
      expect: (word: string) => Omit<ExerciseTestCase, 'input'> | null
    }

const AB = ['a', 'b']
const text = (kind: 'starts' | 'ends' | 'contains' | 'equals', value: string): Condition => ({ kind, text: value })
const pattern = (value: string): Condition => ({ kind: 'pattern', text: value })
const reverse = (word: string) => [...word].reverse().join('')

/** Lengths of the groups of a pattern, or null if the word has another form. */
const lengths = (word: string, form: RegExp) => form.exec(word)?.slice(1).map((group) => group.length) ?? null
const counts =
  (form: RegExp, test: (...n: number[]) => boolean) =>
  (word: string): { expectedAccepted: boolean } => {
    const found = lengths(word, form)
    return { expectedAccepted: !!found && test(...found) }
  }
const output = (expectedOutput: string, tmHeadEnd: 'start' | 'end' | 'any' = 'any') => ({
  expectedAccepted: true,
  expectedOutput,
  tmHeadEnd,
})
/** The tape must still hold the word if it is accepted. */
const keeps = (word: string, accepted: boolean) => (accepted ? output(word) : { expectedAccepted: false })

export const SOLUTIONS: Record<string, Solution> = {
  'dfa-01': { alphabet: AB, language: text('ends', 'ab') },
  'dfa-02': { alphabet: ['X', 'Y', 'Z'], language: text('contains', 'XXYZX') },
  'dfa-03': { alphabet: AB, language: { any: [text('contains', 'aaa'), text('contains', 'bbb')] } },
  'dfa-04': { alphabet: AB, language: { not: { kind: 'count', text: 'a', compare: 'exact', n: 3 } } },
  'dfa-05': {
    alphabet: AB,
    language: {
      all: [
        { kind: 'count', text: 'a', compare: 'exact', n: 2 },
        { kind: 'count', text: 'b', compare: 'exact', n: 1 },
      ],
    },
  },
  'dfa-06': { alphabet: AB, language: pattern('(ab)+(aabb)+') },
  'dfa-07': { alphabet: AB, language: pattern('abb+|baa+') },
  'dfa-08': { alphabet: ['0', '1'], language: { not: { any: [text('contains', '11'), text('contains', '101')] } } },

  'nfa-01': { alphabet: ['0', '1'], language: { kind: 'position', text: '1', n: 2, fromEnd: true } },
  'nfa-02': { alphabet: ['X', 'Y', 'Z'], language: text('contains', 'XXYZX') },
  'nfa-03': { alphabet: AB, language: { any: [text('starts', 'ab'), text('ends', 'ba')] } },
  'nfa-04': { alphabet: ['x', 'y'], language: pattern('x+y+(xxx)*') },
  'nfa-05': { alphabet: AB, language: { kind: 'position', text: 'a', n: 3, fromEnd: true } },
  'nfa-06': {
    alphabet: AB,
    language: {
      any: [
        { all: [text('contains', 'aa'), { not: text('contains', 'bb') }] },
        { all: [text('contains', 'bb'), { not: text('contains', 'aa') }] },
      ],
    },
  },
  'nfa-07': {
    alphabet: AB,
    language: pattern('ε|a|b|aa|bb|a(a|b)a|b(a|b)b|aaaa|abba|baab|bbbb|aa(a|b)aa|ab(a|b)ba|ba(a|b)ab|bb(a|b)bb'),
  },
  'nfa-08': {
    alphabet: AB,
    language: {
      all: [
        { kind: 'length', compare: 'min', n: 4 },
        { any: ['aa', 'ab', 'ba', 'bb'].map((block) => ({ all: [text('starts', block), text('ends', block)] })) },
      ],
    },
  },
  'nfa-09': { alphabet: AB, language: text('contains', 'ab') },

  'pda-01': { alphabet: AB, expect: counts(/^(a+)(b+)$/, (a, b) => a === b) },
  'pda-02': { alphabet: AB, expect: counts(/^(a+)(b+)$/, (a, b) => a! <= b!) },
  'pda-03': {
    alphabet: ['a', 'b', 'c'],
    expect: (w) => ({ expectedAccepted: /^[ab]*c[ab]*$/.test(w) && w === reverse(w) }),
  },
  'pda-04': { alphabet: ['a', 'b', 'c', 'd'], expect: counts(/^(a+)(b+)(c+)(d+)$/, (a, b, c, d) => a === b && c === d) },
  'pda-05': { alphabet: AB, expect: counts(/^(a+)(b+)$/, (a, b) => a === 2 * b!) },
  'pda-06': { alphabet: AB, expect: counts(/^(a+)(b*)$/, (a, b) => a! > b!) },
  'pda-07': { alphabet: ['a', 'b', 'c', 'd'], expect: counts(/^(a+)(b+)(c+)(d+)$/, (a, b, c, d) => a === d && b === c) },
  'pda-08': { alphabet: AB, expect: counts(/^(a+)(b+)(a+)$/, (a, _, c) => a === c) },
  'pda-09': { alphabet: ['a', 'b', 'c'], expect: counts(/^(a*)(b+)(c+)$/, (a, b, c) => a! + b! === c) },
  'pda-10': { alphabet: ['a', 'b', 'c'], expect: counts(/^(a+)(b+)(c*)$/, (a, b, c) => a === b! + c!) },
  'pda-11': {
    alphabet: ['a', 'b', 'c', 'd'],
    expect: counts(/^(a+)(b+)(c+)(d+)$/, (a, b, c, d) => a === 2 * d! && b === c),
  },

  // The exercises say nothing about an empty tape, so it is left out.
  'tm-01': { alphabet: ['I'], expect: (w) => (w ? output(`${w}I`, 'end') : null) },
  'tm-02': { alphabet: ['a'], expect: (w) => (w ? output(`b$${'b'.repeat(w.length - 1)}`) : null) },
  'tm-03': { alphabet: ['c', 'd'], expect: (w) => (w ? output('I'.repeat(w.length + 1), 'start') : null) },
  'tm-04': { alphabet: ['c', 'd'], expect: (w) => (w ? keeps(w, w.startsWith('c') && w.endsWith('d')) : null) },
  'tm-05': { alphabet: ['I'], expect: (w) => (w.length > 1 ? output('I'.repeat(2 * w.length - 1), 'end') : null) },
  'tm-06': {
    alphabet: ['0', '1'],
    expect: (w) => (/^1/.test(w) ? output((parseInt(w, 2) + 1).toString(2)) : null),
  },
  'tm-07': { alphabet: AB, expect: (w) => (w ? keeps(w, w === reverse(w)) : null) },
  'tm-08': { alphabet: ['I'], expect: (w) => (w.length > 1 ? output(w.slice(1)) : null) },
  'tm-09': { alphabet: AB, expect: (w) => (w ? output(w + w) : null) },
}
