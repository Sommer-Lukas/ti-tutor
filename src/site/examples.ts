/**
 * examples.ts — One example automaton per type.
 *
 * Drawn on the pages in src/site and opened in the editor through a link.
 */

import type { State, Transition } from '../lib/automaton'
import type { AutomatonType } from '../lib/automatonTypes'

export type Lang = 'de' | 'en'
export type Text = Record<Lang, string>

export interface Example {
  /** Value in the link to the editor: /?beispiel=dea and /?example=dfa. */
  key: Text
  name: Text
  states: State[]
  transitions: Transition[]
  /** Words with the expected result; for Turing machines the expected output. */
  words: [input: string, expected: boolean | string][]
}

const state = (id: string, x: number, options: Partial<State> = {}): State => ({
  id,
  label: id,
  isStart: false,
  isFinal: false,
  position: { x, y: 250 },
  ...options,
})
let nextId = 0
const move = (from: string, to: string, symbol: string, extra: Partial<Transition> = {}): Transition => ({
  id: `example-${nextId++}`,
  from,
  to,
  symbol,
  ...extra,
})
const stack = (from: string, to: string, pdaInput: string, pdaStackTop: string, pdaStackPush: string) =>
  move(from, to, pdaInput, { pdaInput, pdaStackTop, pdaStackPush })

export const EXAMPLES: Record<AutomatonType, Example> = {
  DFA: {
    key: { de: 'dea', en: 'dfa' },
    name: { de: 'Binärzahl durch 3 teilbar', en: 'Binary number divisible by 3' },
    states: [state('q0', 250, { isStart: true, isFinal: true }), state('q1', 450), state('q2', 650)],
    transitions: [
      move('q0', 'q0', '0'),
      move('q0', 'q1', '1'),
      move('q1', 'q0', '1'),
      move('q1', 'q2', '0'),
      move('q2', 'q1', '0'),
      move('q2', 'q2', '1'),
    ],
    words: [
      ['0', true],
      ['11', true],
      ['110', true],
      ['1001', true],
      ['1', false],
      ['10', false],
      ['111', false],
    ],
  },
  NFA: {
    key: { de: 'nea', en: 'nfa' },
    name: { de: 'Endet auf 01', en: 'Ends in 01' },
    states: [state('q0', 250, { isStart: true }), state('q1', 450), state('q2', 650, { isFinal: true })],
    transitions: [
      move('q0', 'q0', '0'),
      move('q0', 'q0', '1'),
      move('q0', 'q1', '0'),
      move('q1', 'q2', '1'),
    ],
    words: [
      ['01', true],
      ['1101', true],
      ['0001', true],
      ['0', false],
      ['10', false],
      ['011', false],
    ],
  },
  PDA: {
    key: { de: 'kellerautomat', en: 'pda' },
    name: { de: 'aⁿb²ⁿ mit n ≥ 1', en: 'aⁿb²ⁿ with n ≥ 1' },
    states: [state('q0', 250, { isStart: true }), state('q1', 470), state('q2', 690, { isFinal: true })],
    transitions: [
      stack('q0', 'q0', 'a', '$', '$AA'),
      stack('q0', 'q0', 'a', 'A', 'AAA'),
      stack('q0', 'q1', 'b', 'A', ''),
      stack('q1', 'q1', 'b', 'A', ''),
      stack('q1', 'q2', '', '$', '$'),
    ],
    words: [
      ['abb', true],
      ['aabbbb', true],
      ['aaabbbbbb', true],
      ['ab', false],
      ['aabbb', false],
      ['abbb', false],
      ['bba', false],
    ],
  },
  TM: {
    key: { de: 'turingmaschine', en: 'turing-machine' },
    name: { de: 'Vertauscht 0 und 1', en: 'Swaps 0 and 1' },
    states: [
      state('q0', 400, { isStart: true }),
      state('q1', 250, { position: { x: 250, y: 410 } }),
      state('q2', 550, { position: { x: 550, y: 410 } }),
      state('q3', 620, { isFinal: true }),
    ],
    transitions: [
      move('q0', 'q1', '0', { tmWrite: '1' }),
      move('q1', 'q0', '1', { tmMove: 'R' }),
      move('q0', 'q2', '1', { tmWrite: '0' }),
      move('q2', 'q0', '0', { tmMove: 'R' }),
      move('q0', 'q3', '□', { tmMove: 'L' }),
    ],
    words: [
      ['0', '1'],
      ['01', '10'],
      ['110', '001'],
      ['1010', '0101'],
    ],
  },
}
