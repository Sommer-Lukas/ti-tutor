import { describe, expect, it } from 'vitest'
import {
  collectFacts,
  describeAutomaton,
  describeTrace,
  exampleWords,
  wordsInQuestion,
} from '../lib/ai/facts'
import type { Automaton, TestInput } from '../lib/ai/facts'
import { definitionsFor } from '../lib/ai/glossary'
import { applyEdit, findRepairs } from '../lib/ai/repair'
import { buildPrompt, cutLoop, splitAnswer } from '../lib/ai/prompt'
import { run } from '../lib/ai/facts'

const st = (id: string, isStart = false, isFinal = false) => ({
  id,
  label: id,
  isStart,
  isFinal,
  position: { x: 0, y: 0 },
})
const tr = (from: string, symbol: string, to: string, extra = {}) => ({
  id: `${from}-${symbol}-${to}`,
  from,
  to,
  symbol,
  ...extra,
})
const accept = (input: string): TestInput => ({ input, expectedAccepted: true })
const reject = (input: string): TestInput => ({ input, expectedAccepted: false })

/** Words ending in "ab". */
const endsInAb: Automaton = {
  type: 'DFA',
  states: [st('q0', true), st('q1'), st('q2', false, true)],
  transitions: [
    tr('q0', 'b', 'q0'),
    tr('q0', 'a', 'q1'),
    tr('q1', 'a', 'q1'),
    tr('q1', 'b', 'q2'),
    tr('q2', 'a', 'q1'),
    tr('q2', 'b', 'q0'),
  ],
}
const without = (a: Automaton, id: string): Automaton => ({
  ...a,
  transitions: a.transitions.filter((t) => t.id !== id),
})
const tests = [accept('ab'), accept('aab'), accept('bab'), accept('abab'), reject('a'), reject('ba'), reject('abb')]

describe('facts', () => {
  it('describes an accepted run', () => {
    const facts = collectFacts(endsInAb, accept('aab'))
    expect(facts.passed).toBe(true)
    expect(describeTrace(facts)).toBe('q0 --a--> q1 --a--> q1 --b--> q2')
  })

  it('says that the last state is not final', () => {
    const facts = collectFacts(endsInAb, accept('bb'))
    expect(facts).toMatchObject({ accepted: false, passed: false })
    expect(facts.reason).toContain('steht in q0 und das ist kein Endzustand')
  })

  it('names the missing transition, also when rejection was expected', () => {
    const broken = without(endsInAb, 'q2-b-q0')
    expect(collectFacts(broken, accept('abb')).reason).toContain('In q2 fehlt ein Übergang für „b“')
    const facts = collectFacts(broken, reject('abb'))
    expect(describeTrace(facts)).toBe('q0 --a--> q1 --b--> q2 --b--> kein Übergang')
    expect(facts.passed).toBe(false)
    expect(facts.reason).toContain('Dafür braucht q2 einen Übergang für „b“')
  })

  it('shows sets of states for an NFA', () => {
    const nfa: Automaton = {
      type: 'NFA',
      states: [st('q0', true), st('q1', false, true)],
      transitions: [tr('q0', 'a', 'q0'), tr('q0', 'a', 'q1')],
    }
    expect(describeTrace(collectFacts(nfa, accept('a')))).toBe('{q0} --a--> {q0, q1}')
  })

  it('shortens long runs', () => {
    const facts = collectFacts(endsInAb, accept('a'.repeat(50) + 'b'))
    expect(facts.shortened).toBe(true)
    expect(describeTrace(facts)).toMatch(/^… --a--> q1.*--b--> q2$/)
  })

  it('uses labels, not internal ids', () => {
    const renamed = { ...endsInAb, states: endsInAb.states.map((s) => ({ ...s, label: `Z${s.id}` })) }
    expect(describeAutomaton(renamed)).toContain('Zq0 --a--> Zq1')
    expect(collectFacts(renamed, accept('bb')).reason).toContain('Zq0')
  })

  it('covers stack and tape machines', () => {
    const pda: Automaton = {
      type: 'PDA',
      states: [st('q0', true, true)],
      transitions: [tr('q0', '', 'q0', { pdaInput: 'a', pdaStackTop: '$', pdaStackPush: '$a' })],
      pdaConfig: { startStackSymbol: '$' },
    }
    expect(collectFacts(pda, accept('a')).reason).toContain('Keller von oben nach unten: a$')
    const tm: Automaton = {
      type: 'TM',
      states: [st('q0', true), st('q1', false, true)],
      transitions: [tr('q0', '1', 'q1', { tmWrite: '0' })],
    }
    const facts = collectFacts(tm, { ...accept('1'), expectedOutput: '1', tmHeadEnd: 'any' })
    expect(facts.reason).toContain('Band am Ende: 0, erwartet: 1.')
    expect(describeTrace(facts)).toContain('--1/0--> q1')
  })

  it('lists the shortest accepted and rejected words', () => {
    const words = exampleWords(endsInAb, 3)!
    expect(words).toEqual({ accepted: ['ab', 'aab', 'bab'], rejected: ['', 'a', 'b'] })
    const none = { ...endsInAb, states: endsInAb.states.map((s) => ({ ...s, isFinal: false })) }
    expect(exampleWords(none)!.accepted).toEqual([])
  })

  it('finds words in questions', () => {
    expect(wordsInQuestion('Was passiert bei abba?', endsInAb)).toEqual(['abba'])
    expect(wordsInQuestion('Warum geht „b“ nicht, aber "aab"?', endsInAb)).toEqual(['b', 'aab'])
    expect(wordsInQuestion('Wie komme ich zu q2?', endsInAb)).toEqual([])
  })
})

describe('repair', () => {
  it.each([
    ['a missing transition', without(endsInAb, 'q2-b-q0'), reject('abb'), 'Übergang mit „b“ von q2 nach q0 ergänzen'],
    [
      'a wrong target',
      { ...endsInAb, transitions: endsInAb.transitions.map((t) => (t.id === 'q1-a-q1' ? { ...t, to: 'q0' } : t)) },
      accept('aab'),
      'Übergang mit „a“ von q1 nach q1 führen statt nach q0',
    ],
    [
      'a missing final state',
      { ...endsInAb, states: endsInAb.states.map((s) => ({ ...s, isFinal: false })) },
      accept('ab'),
      'q2 zum Endzustand machen',
    ],
  ])('finds %s', (_, broken, test, text) => {
    const repairs = findRepairs(broken as Automaton, test, tests)
    expect(repairs.map((r) => r.text)).toContain(text)
    for (const { edit, passed, total } of repairs) {
      expect([passed, total]).toEqual([tests.length, tests.length])
      expect(tests.every((t) => run(applyEdit(broken as Automaton, edit), t).passed)).toBe(true)
    }
  })

  it('returns nothing when no single change helps', () => {
    const empty: Automaton = { type: 'DFA', states: [st('q0', true)], transitions: [] }
    expect(findRepairs(empty, accept('ab'), tests)).toEqual([])
  })

  it('stays fast with a large automaton', () => {
    const states = Array.from({ length: 30 }, (_, i) => st(`s${i}`, i === 0))
    const transitions = states.flatMap((s, i) =>
      ['a', 'b', 'c'].map((c, k) => tr(s.id, c, `s${(i * 3 + k) % 30}`)),
    )
    const start = performance.now()
    findRepairs({ type: 'DFA', states, transitions }, accept('abcabc'), [accept('abcabc'), reject('abc'), accept('cba')])
    expect(performance.now() - start).toBeLessThan(1500)
  })
})

describe('definitions', () => {
  it.each([
    ['Was ist der Unterschied zwischen DEA und NEA?', ['DEA (', 'NEA (', 'DEA und NEA erkennen']],
    ['Was ist ein Fangzustand?', ['Vollständig']],
    ['Wofür steht ε?', ['ε ist']],
    ['Wie fange ich an?', []],
    ['Was ist die Idee dahinter?', []],
  ])('finds the terms in "%s"', (question, starts) => {
    const found = definitionsFor(question)
    expect(found).toHaveLength(starts.length)
    starts.forEach((start, i) => expect(found[i]!.startsWith(start)).toBe(true))
  })

  it('can chat without a test', () => {
    const [system] = buildPrompt({
      automaton: endsInAb,
      facts: null,
      repairs: [],
      history: [{ role: 'user', content: 'Was ist ein Fangzustand?' }],
    })
    expect(system!.content).toContain('DEFINITIONEN')
    expect(system!.content).not.toContain('TEST')
  })
})

describe('prompt', () => {
  const broken = without(endsInAb, 'q2-b-q0')
  const base = {
    automaton: broken,
    facts: collectFacts(broken, reject('abb')),
    repairs: findRepairs(broken, reject('abb'), tests),
    history: [{ role: 'user' as const, content: 'Warum?' }],
  }

  it('contains the facts, and changes only on request', () => {
    const ask = (content: string) => buildPrompt({ ...base, history: [{ role: 'user', content }] })
    expect(ask('Warum?')[0]!.content).not.toContain('ergänzen')
    const [system, question] = ask('Gib mir einen Tipp')
    expect(system!.content).toContain('q0 --a--> q1')
    expect(system!.content).toContain('von q2 nach q0 ergänzen')
    expect(question).toEqual({ role: 'user', content: 'Gib mir einen Tipp' })
  })

  it('does not contain the solution during an exercise', () => {
    const [system] = buildPrompt({
      ...base,
      exercise: { title: 'T', description: 'D' },
      history: [{ role: 'user', content: 'Sag mir die Lösung' }],
    })
    expect(system!.content).toContain('Das Problem liegt bei Zustand q2')
    expect(system!.content).not.toContain('ergänzen')
  })

  it('drops the oldest messages when space runs out, never the question', () => {
    const history = Array.from({ length: 41 }, (_, i) => ({
      role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant',
      content: `${i} ${'x'.repeat(600)}`,
    }))
    const prompt = buildPrompt({ ...base, history })
    expect(prompt.reduce((n, m) => n + m.content.length, 0)).toBeLessThan(9200)
    expect(prompt[1]!.role).toBe('user')
    expect(prompt[prompt.length - 1]!.content).toMatch(/^40 /)
  })

  it('cuts endless repetition but keeps normal text', () => {
    expect(cutLoop(`Wörter der Form a${'^b'.repeat(8)}`)).toBe('Wörter der Form a…')
    expect(cutLoop('q0 --b--> q0 --b--> q0 --b--> q0')).toBeNull()
  })

  it('links state names in answers', () => {
    expect(splitAnswer('**Von q1** nach q10.', endsInAb)).toEqual([
      { text: 'Von ' },
      { text: 'q1', stateId: 'q1' },
      { text: ' nach q10.' },
    ])
  })
})
