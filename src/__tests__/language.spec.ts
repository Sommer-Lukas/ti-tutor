import { describe, expect, it } from 'vitest'
import { AutomatonSimulator } from '../lib/automatonSimulator'
import { EXERCISES } from '../lib/exercises'
import {
  LanguageError,
  acceptsWord,
  drawTable,
  findConflict,
  machineFor,
  machineOf,
  shortestDifference,
  smallestTable,
  wordsOver,
} from '../lib/language'
import type { Language } from '../lib/language'
import { SOLUTIONS } from '../lib/solutions'

const AB = ['a', 'b']
const reverse = (w: string) => [...w].reverse().join('')
const count = (w: string, c: string) => w.split(c).length - 1

/** Every condition next to an independent description of the same words. */
const CASES: [Language, string[], (w: string) => boolean][] = [
  [{ kind: 'starts', text: 'ab' }, AB, (w) => w.startsWith('ab')],
  [{ kind: 'ends', text: 'aba' }, AB, (w) => w.endsWith('aba')],
  [{ kind: 'contains', text: 'aab' }, AB, (w) => w.includes('aab')],
  [{ kind: 'equals', text: '' }, AB, (w) => w === ''],
  [{ kind: 'count', text: 'a', compare: 'min', n: 2 }, AB, (w) => count(w, 'a') >= 2],
  [{ kind: 'count', text: 'a', compare: 'max', n: 0 }, AB, (w) => !w.includes('a')],
  [{ kind: 'count', text: 'b', compare: 'multiple', n: 3 }, AB, (w) => count(w, 'b') % 3 === 0],
  [{ kind: 'count', text: 'aa', compare: 'exact', n: 2 }, AB, (w) => (w.match(/a(?=a)/g) ?? []).length === 2],
  [{ kind: 'length', compare: 'multiple', n: 2 }, AB, (w) => w.length % 2 === 0],
  [{ kind: 'length', compare: 'max', n: 3 }, AB, (w) => w.length <= 3],
  [{ kind: 'position', text: 'b', n: 2, fromEnd: false }, AB, (w) => w[1] === 'b'],
  [{ kind: 'position', text: 'b', n: 3, fromEnd: true }, AB, (w) => w[w.length - 3] === 'b'],
  [{ kind: 'pattern', text: 'a(b|aa)*b?' }, AB, (w) => /^a(b|aa)*b?$/.test(w)],
  [{ kind: 'pattern', text: '(a*)*' }, AB, (w) => /^a*$/.test(w)],
  [{ kind: 'divisible', n: 5, base: 2 }, ['0', '1'], (w) => parseInt(w || '0', 2) % 5 === 0],
  [{ not: { any: [{ kind: 'ends', text: 'a' }, { kind: 'starts', text: 'b' }] } }, AB, (w) => !w.endsWith('a') && !w.startsWith('b')],
]

const EXERCISE_WORDS: Record<string, (w: string) => boolean> = {
  'dfa-01': (w) => w.endsWith('ab'),
  'dfa-02': (w) => w.includes('XXYZX'),
  'dfa-03': (w) => /aaa|bbb/.test(w),
  'dfa-04': (w) => count(w, 'a') !== 3,
  'dfa-05': (w) => count(w, 'a') === 2 && count(w, 'b') === 1,
  'dfa-06': (w) => /^(ab)+(aabb)+$/.test(w),
  'dfa-07': (w) => /^(abb+|baa+)$/.test(w),
  'dfa-08': (w) => !/10?1/.test(w),
  'nfa-01': (w) => w[w.length - 2] === '1',
  'nfa-02': (w) => w.includes('XXYZX'),
  'nfa-03': (w) => w.startsWith('ab') || w.endsWith('ba'),
  'nfa-04': (w) => /^x+y+(xxx)*$/.test(w),
  'nfa-05': (w) => w[w.length - 3] === 'a',
  'nfa-06': (w) => w.includes('aa') !== w.includes('bb'),
  'nfa-07': (w) => w.length <= 5 && w === reverse(w),
  'nfa-08': (w) => w.length >= 4 && w.slice(0, 2) === w.slice(-2),
  'nfa-09': (w) => w.includes('ab'),
}

describe('conditions', () => {
  it.each(CASES)('%j', (language, alphabet, isIn) => {
    const machine = machineFor(language)
    const { states, transitions } = drawTable(smallestTable(machine, alphabet), alphabet)
    const simulator = new AutomatonSimulator(states, transitions, 'DFA')
    const words = [...wordsOver(alphabet, 500)]
    expect(words.filter((w) => acceptsWord(machine, w) !== isIn(w))).toEqual([])
    // The drawn automaton, run by the real simulator, accepts the same words.
    expect(words.filter((w) => simulator.accepts(w) !== isIn(w))).toEqual([])
  })

  it('builds the smallest automaton and leaves out the trap state', () => {
    const size = (l: Language, alphabet = AB) => smallestTable(machineFor(l), alphabet).next.length
    expect(size({ kind: 'ends', text: 'ab' })).toBe(3)
    expect(size({ kind: 'starts', text: 'ab' })).toBe(3)
    expect(size({ kind: 'divisible', n: 3, base: 2 }, ['0', '1'])).toBe(3)
    expect(size({ kind: 'position', text: 'a', n: 3, fromEnd: true })).toBe(8)
  })

  it('explains broken patterns', () => {
    for (const text of ['(ab', 'ab)', '*a']) {
      expect(() => machineFor({ kind: 'pattern', text })).toThrow(LanguageError)
    }
  })
})

describe('comparison', () => {
  const ends = machineFor({ kind: 'ends', text: 'ab' })

  it('finds the shortest difference', () => {
    expect(shortestDifference(ends, ends, AB)).toBeNull()
    expect(shortestDifference(ends, machineFor({ kind: 'contains', text: 'ab' }), AB)).toBe('aba')
  })

  it('finds a state that stands for two situations', () => {
    // q1 is reached by "a" and by "ab", but only "ab" belongs to the language.
    const state = (id: string, isStart: boolean, isFinal: boolean) => ({ id, label: id, isStart, isFinal, position: { x: 0, y: 0 } })
    const drawn = machineOf(
      [state('q0', true, false), state('q1', false, true)],
      ['q0 a q1', 'q0 b q0', 'q1 a q1', 'q1 b q1'].map((t, i) => {
        const [from, symbol, to] = t.split(' ') as [string, string, string]
        return { id: String(i), from, symbol, to }
      }),
    )
    const difference = shortestDifference(drawn, ends, AB)!
    const conflict = findConflict(drawn, ends, AB, difference)!
    const [inside, outside] = conflict.words
    expect(difference).toBe('a')
    expect(conflict.state).toBe('["q1"]')
    expect((inside + conflict.suffix).endsWith('ab')).toBe(true)
    expect((outside + conflict.suffix).endsWith('ab')).toBe(false)
  })
})

describe('solutions of the exercises', () => {
  it('exist for every exercise and agree with its test words', () => {
    expect(Object.keys(SOLUTIONS).sort()).toEqual(EXERCISES.map((e) => e.id).sort())
    const wrong = EXERCISES.flatMap((e) => {
      const solution = SOLUTIONS[e.id]!
      return e.testCases
        .filter(({ input, ...expected }) =>
          'language' in solution
            ? acceptsWord(machineFor(solution.language), input) !== expected.expectedAccepted
            : JSON.stringify(Object.entries(solution.expect(input) ?? {}).sort()) !== JSON.stringify(Object.entries(expected).sort()),
        )
        .map((t) => `${e.id} ${t.input}`)
    })
    expect(wrong).toEqual([])
  })

  it.each(Object.entries(EXERCISE_WORDS))('%s matches an independent description', (id, isIn) => {
    const solution = SOLUTIONS[id]!
    const machine = machineFor((solution as { language: Language }).language)
    const words = [...wordsOver(solution.alphabet, 1500)]
    expect(words.filter((w) => acceptsWord(machine, w) !== isIn(w))).toEqual([])
  })
})
