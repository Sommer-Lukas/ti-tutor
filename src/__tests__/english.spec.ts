import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AUTOMATON_TYPES } from '../lib/automatonTypes'
import { collectFacts } from '../lib/ai/facts'
import type { Automaton } from '../lib/ai/facts'
import { buildPrompt } from '../lib/ai/prompt'
import { findRepairs } from '../lib/ai/repair'
import { checkAnswer } from '../lib/ai/verify'
import { EXERCISES } from '../lib/exercises'
import { localized } from '../lib/exerciseText'
import { language } from '../lib/i18n'

const st = (id: string, isStart = false, isFinal = false) => ({ id, label: id, isStart, isFinal, position: { x: 0, y: 0 } })
const move = (from: string, symbol: string, to: string) => ({ id: `${from}${symbol}${to}`, from, to, symbol })

/** Words ending in "ab"; q2 has no transition for b. */
const automaton: Automaton = {
  type: 'DFA',
  states: [st('q0', true), st('q1'), st('q2', false, true)],
  transitions: [move('q0', 'b', 'q0'), move('q0', 'a', 'q1'), move('q1', 'a', 'q1'), move('q1', 'b', 'q2'), move('q2', 'a', 'q1')],
}
const runFor = (input: string) => collectFacts(automaton, { input, expectedAccepted: true })
const check = (answer: string, word = 'bb', question = `Why is “${word}” rejected?`) =>
  checkAnswer(answer, { automaton, question, runs: [runFor(word)] })

beforeAll(() => {
  language.value = 'en'
})
afterAll(() => {
  language.value = 'de'
})

describe('checking an English answer', () => {
  it.each([
    ['The automaton is in q0, which is not a final state.', 1],
    ['q0 is not a final state, and in the automaton the final state q2 is never reached.', 3],
    ['q0 is a non-accepting state.', 1],
    ['The start state is q0.', 1],
    ['The only final state is q2.', 1],
    ['From q0, “b” leads to q0.', 1],
    ['From q1 to q2 with b.', 1],
    ['In q0, on reading a, the automaton moves to q1.', 1],
    ['The symbol a takes the automaton from q0 to q1.', 1],
    ['q1 has a transition on "b" to q2.', 1],
    ['q2 has no transition for “b”.', 1],
    ['There is no transition from q2 to q0.', 1],
    ['The word “bb” is rejected because q0 is not a final state.', 2],
    ['The word is not accepted.', 1],
    ['The automaton accepts only words that end in “ab”.', 1],
    ['The automaton accepts only words containing the substring "ab".', 1],
    ['After reading the whole word, the automaton ends in q0.', 1],
    ['The automaton has three states.', 1],
    ['The DFA is not complete.', 1],
  ])('confirms "%s"', (answer, checked) => {
    expect(check(answer)).toEqual({ checked, corrections: [] })
  })

  it.each([
    ['q0 is a final state.', 'q0 is not a final state.'],
    ["q2 isn't an accepting state.", 'q2 is a final state.'],
    ['The start state is q1.', 'q1 is not a start state.'],
    ['From q0, “a” leads to q2.', 'From q0, “a” leads to q1.'],
    ['From q2 to q0 with b.', 'From q2 there is no transition with “b”.'],
    ['With the symbol a, the automaton goes from q0 to q2.', 'From q0, “a” leads to q1.'],
    ['q1 has no transition for “b”.', 'From q1, “b” leads to q2.'],
    ['The word “bb” is accepted.', '“bb” is rejected.'],
    ['The word “aab” is rejected.', '“aab” is accepted.'],
    ['After reading the whole word, the automaton ends in q1.', 'With “bb”, the automaton ends in q0.'],
    ['The automaton does not reach q0.', 'With “bb”, q0 is reached on the way.'],
    ['The automaton has two final states.', 'Number of final states: 1.'],
    ['The automaton is complete.', 'The automaton is not complete, q2 with b is missing.'],
    ['The automaton moves to q7.', 'The only states are q0, q1, q2.'],
    ['An NFA is more powerful than a DFA.', 'DFAs and NFAs recognize exactly the same languages, namely the regular ones.'],
    ['It accepts all words that start with “a”.', '“a” starts with “a” but is rejected.'],
    ['The language contains all words ending in b.', '“b” ends in “b” but is rejected.'],
  ])('corrects "%s"', (answer, truth) => {
    expect(check(answer).corrections).toContain(truth)
  })

  it('takes yes and no as an answer', () => {
    expect(check('Yes.', 'bb', 'Is “bb” accepted?').corrections).toEqual(['“bb” is rejected.'])
    expect(check('No, it is not.', 'bb', 'Is q1 a final state?')).toEqual({ checked: 1, corrections: [] })
  })

  it.each([
    'If q0 were a final state, the word would be accepted.',
    'A DFA has exactly one start state.',
    'You could add a transition from q2 to q0 with b.',
    'A word is accepted when the run ends in a final state.',
    'NFAs are not more powerful than DFAs.',
    'The automaton accepts words that contain a b followed by something.',
    'In q0 there is a loop with a transition to itself.',
    'The word must end in “ab” to be accepted.',
    'A transition leads from one state to the next.',
  ])('leaves "%s" alone', (answer) => {
    expect(check(answer)).toEqual({ checked: 0, corrections: [] })
  })
})

describe('English texts', () => {
  const GERMAN = /[äöüßÄÖÜ„]|\b(der|die|das|und|nicht|ein|eine|mit|von|wird|Zustand|Wort)\b/

  it('cover every exercise', () => {
    for (const exercise of EXERCISES) {
      const { title, description, hint } = localized(exercise)
      expect(`${title} ${description} ${hint ?? ''}`).not.toMatch(GERMAN)
      expect(!!hint).toBe(!!exercise.hint)
    }
    expect(Object.values(AUTOMATON_TYPES).map((c) => `${c.shortName}: ${c.name}`).join()).not.toMatch(GERMAN)
  })

  it('reach the model without any German', () => {
    const test = { input: 'abb', expectedAccepted: true }
    const facts = collectFacts(automaton, test)
    const repairs = findRepairs(automaton, test, [test])
    const history = [{ role: 'user' as const, content: 'Which transition is missing in this DFA, and what is a trap state?' }]
    const prompt = buildPrompt({ automaton, facts, repairs, history, examples: { accepted: ['ab'], rejected: [''] }, corrections: ['x'] })
    expect(prompt[0]!.content).not.toMatch(GERMAN)
    expect(prompt[0]!.content).toContain('Answer in English')
    expect(facts.reason).toBe('In q2 there is no transition for “b”, so the automaton stops there.')
  })
})
