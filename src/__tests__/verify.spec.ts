import { describe, expect, it } from 'vitest'
import { collectFacts } from '../lib/ai/facts'
import type { Automaton } from '../lib/ai/facts'
import type { PromptMessage } from '../lib/ai/prompt'
import { answerChecked, checkAnswer } from '../lib/ai/verify'

const st = (id: string, isStart = false, isFinal = false) => ({
  id,
  label: id,
  isStart,
  isFinal,
  position: { x: 0, y: 0 },
})
const tr = (from: string, symbol: string, to: string) => ({ id: `${from}${symbol}${to}`, from, to, symbol })

/** Words ending in "ab"; q2 has no transition for b. */
const automaton: Automaton = {
  type: 'DFA',
  states: [st('q0', true), st('q1'), st('q2', false, true)],
  transitions: [tr('q0', 'b', 'q0'), tr('q0', 'a', 'q1'), tr('q1', 'a', 'q1'), tr('q1', 'b', 'q2'), tr('q2', 'a', 'q1')],
}
const runFor = (input: string) => collectFacts(automaton, { input, expectedAccepted: true })
const check = (answer: string, word = 'bb', question = `Warum wird „${word}“ abgelehnt?`) =>
  checkAnswer(answer, { automaton, question, runs: [runFor(word)] })

describe('checkAnswer', () => {
  it.each([
    ['Der Automat steht in q0, der kein Endzustand ist.', 1],
    ['q0 ist kein Endzustand, der Endzustand q2 wird nicht erreicht.', 2],
    ['Endzustände sind nur q2.', 1],
    ['Von q0 führt „b“ nach q0.', 1],
    ['Von q1 nach q2 mit b.', 1],
    ['In q2 fehlt ein Übergang für „b“.', 1],
    ['Die Tabelle zeigt, dass von Zustand q2 die Eingabe a zu Zustand q1 führt.', 1],
    ["Das erste Symbol 'a' führt den Automat von q0 nach q1.", 1],
    ['Der Übergang q2 → q0 ist nicht möglich.', 1],
    ['Von Zustand q₂ führt der Übergang mit dem Symbol „a“ direkt zum Zustand q₁.', 1],
    ['Das Wort „bb“ wird abgelehnt, weil q0 kein Endzustand ist.', 2],
    ['Das Wort wird nicht akzeptiert.', 1],
    ['Der Automat akzeptiert nur Wörter, die auf „ab“ enden.', 1],
    ['Der Automat akzeptiert nur Wörter, die „ab“ enthalten.', 1],
    ['Nach dem Lesen endet der Automat in q0.', 1],
  ])('confirms "%s"', (answer, checked) => {
    expect(check(answer)).toEqual({ checked, corrections: [] })
  })

  it.each([
    ['q0 ist ein Endzustand.', 'q0 ist kein Endzustand.'],
    ['Der Startzustand ist q1.', 'q1 ist kein Startzustand.'],
    ['Der Automat landet in q2, der kein Endzustand ist.', 'q2 ist ein Endzustand.'],
    ['Von q0 führt „a“ nach q2.', 'Von q0 führt „a“ nach q1.'],
    ['Von q2 nach q0 mit b.', 'Von q2 gibt es keinen Übergang mit „b“.'],
    ['In q1 fehlt ein Übergang für „b“.', 'Von q1 führt „b“ nach q2.'],
    ['Das Wort „bb“ wird akzeptiert.', '„bb“ wird abgelehnt.'],
    ['Das Wort „aab“ wird abgelehnt.', '„aab“ wird akzeptiert.'],
    ['Nach dem Lesen endet der Automat in q1.', 'Der Automat endet bei „bb“ in q0.'],
    ['Der Übergang von q1 → q2 für das Zeichen b ist nicht definiert.', 'Von q1 führt „b“ nach q2.'],
    ['Es gibt die Regel q0 → q2 (a).', 'Von q0 führt „a“ nach q1.'],
    ['Der Zustand q₀ ist ein Endzustand.', 'q0 ist kein Endzustand.'],
    ['Der Automat führt bei q2 mit der Eingabe a wieder in den Zustand q0.', 'Von q2 führt „a“ nach q1.'],
    [
      'Der DEA erkennt nur genau die regulären Sprachen, während der NEA eine größere Klasse von Sprachen akzeptiert, die nicht regulär sein können.',
      'DEA und NEA erkennen genau dieselben Sprachen, nämlich die regulären.',
    ],
    ['Die Sprache erkennt alle Wörter, die auf "a" enden, abgesehen davon.', '„a“ endet auf „a“, wird aber abgelehnt.'],
    ['Der Automat akzeptiert alle Wörter, die mit b beginnen.', '„b“ beginnt mit „b“, wird aber abgelehnt.'],
    ['Der Automat erkennt alle Wörter, die auf „ab“ enden.', '„abbab“ endet auf „ab“, wird aber abgelehnt.'],
    ['Der Weg führt über q7.', 'Es gibt nur die Zustände q0, q1, q2.'],
    ['Der Automat ist deterministisch und hat nur zwei Endzustände (q2).', 'Anzahl der Endzustände: 1.'],
  ])('corrects "%s"', (answer, truth) => {
    expect(check(answer).corrections).toContain(truth)
  })

  it('knows which states a run passes', () => {
    const answer = 'Der Automat akzeptiert "abb" nicht, da er in den Endzustand q2 nie gelangt.'
    expect(check(answer, 'abb').corrections).toEqual(['Bei „abb“ wird q2 unterwegs erreicht.'])
    expect(check('Bei „bb“ wird q2 nie erreicht.').corrections).toEqual([])
  })

  it('knows whether the automaton is complete', () => {
    const ask = (answer: string) => check(answer, 'bb', 'Ist der Automat vollständig?').corrections
    const truth = ['Der Automat ist nicht vollständig, es fehlt q2 mit b.']
    expect(ask('Ja, das ist er.')).toEqual(truth)
    expect(ask('Der gegebene Automat ist vollständig.')).toEqual(truth)
    expect(ask('Nein, der Automat ist nicht vollständig.')).toEqual([])
    expect(ask('Der Automat ist unvollständig.')).toEqual([])
  })

  it('compares yes and no with the question', () => {
    expect(check('Ja, das stimmt.', 'bb', 'Ist q1 ein Endzustand?').corrections).toEqual(['q1 ist kein Endzustand.'])
    const ask = (answer: string) => check(answer, 'aabab', 'Wird aabab akzeptiert?').corrections
    expect(ask('Ja, das Wort wird akzeptiert.')).toEqual([])
    expect(ask('Ja, der Automat würde das Wort nicht akzeptieren.')).toEqual(['„aabab“ wird akzeptiert.'])
    expect(ask('Nein, das Wort wird akzeptiert.')).toEqual(['„aabab“ wird akzeptiert.'])
  })

  it.each([
    'Wenn q0 ein Endzustand wäre, würde „bb“ akzeptiert.',
    'Ein Wort wird akzeptiert, wenn der Automat in einem Endzustand endet.',
    'Ein DEA hat genau einen Startzustand.',
    'Füge einen Zustand q3 hinzu.',
    'Ist q0 ein Endzustand?',
    'Ein NEA ist nicht mächtiger als ein DEA.',
    'DEA und NEA erkennen dieselbe Sprachklasse.',
    'Der Automat akzeptiert Folgen mit b am Ende.',
    'Wörter mit „bb“ am Ende werden nicht alle akzeptiert.',
    'Das Wort „bb“ sollte akzeptiert werden.',
  ])('leaves "%s" alone', (answer) => {
    expect(check(answer).corrections).toEqual([])
  })
})

describe('answerChecked', () => {
  const input = {
    automaton,
    facts: runFor('bb'),
    repairs: [],
    history: [{ role: 'user' as const, content: 'Warum wird „bb“ abgelehnt?' }],
  }
  const model = (answers: string[]) => {
    const prompts: PromptMessage[][] = []
    const ask = async (messages: PromptMessage[], onText: (text: string) => void) => {
      onText(answers[prompts.length]!)
      prompts.push(messages)
      return true
    }
    return { prompts, ask }
  }

  it('tries again with the right facts until nothing is wrong', async () => {
    const { prompts, ask } = model(['q0 ist ein Endzustand.', 'q0 ist kein Endzustand.'])
    const result = await answerChecked(input, ask, () => {}, () => false)
    expect(result).toMatchObject({ round: 2, text: 'q0 ist kein Endzustand.', check: { corrections: [] } })
    expect(prompts[0]![0]!.content).not.toContain('BESONDERS WICHTIG')
    expect(prompts[1]![0]!.content).toContain('q0 ist kein Endzustand.')
  })

  it('gives up after three attempts and keeps the best one', async () => {
    const { prompts, ask } = model([
      'q0 ist ein Endzustand. q1 ist ein Endzustand.',
      'q1 ist ein Endzustand.',
      'q0 ist ein Endzustand. q1 ist ein Endzustand.',
    ])
    const result = await answerChecked(input, ask, () => {}, () => false)
    expect(prompts).toHaveLength(3)
    expect(result).toMatchObject({ round: 2, check: { corrections: ['q1 ist kein Endzustand.'] } })
  })

  it('does not start again after being stopped', async () => {
    const { prompts, ask } = model(['q0 ist ein Endzustand.'])
    await answerChecked(input, ask, () => {}, () => true)
    expect(prompts).toHaveLength(1)
  })
})
