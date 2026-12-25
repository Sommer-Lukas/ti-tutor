/**
 * exerciseText.ts — Exercises in the language of the user. The catalogue is
 * German; English titles and tasks come from the pages for search engines.
 */

import { EXERCISE_PAGES } from '../site/exercisePages'
import type { Exercise } from './exercises'
import { language, tr } from './i18n'

const ENGLISH_HINTS: Record<string, string> = {
  'nfa-01': 'Use nondeterminism: guess when the second-to-last symbol comes. You only need 3 states.',
  'nfa-02': 'Guess nondeterministically when the substring XXYZX begins. Once found, accept right away.',
  'nfa-03': 'Use two parallel paths: one for the prefix "ab", one for the suffix "ba".',
  'nfa-04': 'After the y’s, count the x’s modulo 3 with three states. Only the state "0 mod 3" accepts.',
  'nfa-05': 'Guess nondeterministically when the third-to-last symbol comes, then read exactly 2 more symbols.',
  'nfa-06': 'Use separate branches and block the other pattern after a match.',
  'nfa-07': 'Guess the middle of the palindrome nondeterministically and check the symmetry. List short cases explicitly.',
  'nfa-08': 'Guess the block at the start nondeterministically and remember it. At the end, check whether the last 2 symbols match.',
  'nfa-09': 'Which short substring is in every aⁿbⁿ with n ≥ 1? It is enough to look for that one.',
  'pda-01': 'Push a symbol for every "a" and pop one for every "b". Accept when the stack is empty (only the start symbol is left).',
  'pda-02': 'Push for every a, pop for every b. Accept in the final state if more b’s follow or the stack has become empty.',
  'pda-03': 'Push all symbols before c onto the stack. After c, pop and compare with the input.',
  'pda-04': 'Use the stack for the a’s and reduce it with the b’s. Build it up again with the c’s and reduce it with the d’s.',
  'pda-05': 'Push a symbol only for every second a. Then pop one symbol for every b.',
  'pda-06': 'Push for every a. Pop for every b. Accept only if at least one symbol (other than $) is left on the stack.',
  'pda-07': 'Push one symbol for a’s (e.g. A) and another for b’s (e.g. B). Pop B’s for c and A’s for d.',
  'pda-08': 'Push for the first a’s. Do nothing for the b’s. Pop and compare for the second a’s.',
  'pda-09': 'Push a symbol for every a and every b. Pop one for every c. Accept with an empty stack.',
  'pda-10': 'Push for every a. Pop for every b and every c. At least one b is required.',
  'pda-11': 'Push only for every second a. Push for b’s. Pop for c’s, and pop the a symbols for d’s.',
  'tm-01': 'Move right to the blank, write an I and halt.',
  'tm-02': 'Replace the first a with b, write $, then replace the remaining (n-1) a’s with b’s.',
  'tm-03': 'Replace every c and d with I, then add one more I. Put the head at the start.',
  'tm-04': 'Check that the first symbol is c, move to the last symbol, check that it is d.',
  'tm-05': 'For every I, add another I at the end. Mark the I’s you have processed (e.g. with X).',
  'tm-06': 'Move to the end and add 1 with a carry from right to left (0→1, 1→0 with carry).',
  'tm-07': 'Mark and compare the outer symbols from both ends and work towards the middle.',
  'tm-08': 'Just delete the last I.',
  'tm-09': 'Mark every symbol and copy it to the end. Use helper symbols as marks.',
}

export const localized = (exercise: Exercise): Exercise => {
  if (language.value === 'de') return exercise
  const { title, task } = EXERCISE_PAGES[exercise.id]!.en
  return { ...exercise, title, description: task, hint: ENGLISH_HINTS[exercise.id] }
}

const DIFFICULTIES: Record<Exercise['difficulty'], string> = { leicht: 'easy', mittel: 'medium', schwer: 'hard' }
export const difficultyName = (difficulty: Exercise['difficulty']) => tr(difficulty, DIFFICULTIES[difficulty])
