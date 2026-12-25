/**
 * tutor.ts — Finds out what is wrong with an exercise and helps in small steps.
 *
 * Everything is computed (see solutions.ts). Reworded by a small language model
 * the questions became misleading, so it only answers what the user asks
 * afterwards. Nothing here ever shows the solution.
 */

import { EXERCISES } from '../exercises'
import type { ExerciseTestCase } from '../exercises'
import { acceptsWord, findConflict, machineFor, machineOf, shortestDifference, smallestTable, wordsOver } from '../language'
import { buildRun } from '../run'
import { SOLUTIONS } from '../solutions'
import { collectFacts, run, word } from './facts'
import type { Automaton, Facts } from './facts'
import { tr } from '../i18n'

export interface Verdict {
  /** The shortest word that goes wrong, or null if none was found. */
  test: ExerciseTestCase | null
  /** Whether all words are covered, or only the number of words tried. */
  exact: boolean
  tried: number
}

const MAX_WORDS = 2000
/** The simulator stops after 1000 steps, which slow but right Turing machines reach on longer words. */
const MAX_LENGTH = { TM: 8, other: 18 }
/** Turing machines that never stop make every word expensive. */
const MAX_MS = 1500

/** Words made of groups, such as aabbbcc: rare among all words but typical for PDA exercises. */
function groupedWords(alphabet: string[]): string[] {
  const sizes = alphabet.length > 3 ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6]
  const build = (symbols: string[]) =>
    symbols.reduce<string[]>((words, c) => words.flatMap((w) => sizes.map((n) => w + c.repeat(n))), [''])
  // The first symbol again at the end, as in aabaa.
  const words = [...build(alphabet), ...(alphabet.length === 2 ? build([...alphabet, alphabet[0]!]) : [])]
  return words.sort((a, b) => a.length - b.length)
}

export function checkExercise(id: string, automaton: Automaton): Verdict {
  const solution = SOLUTIONS[id]!
  const { alphabet } = solution
  if ('language' in solution) {
    const wanted = machineFor(solution.language)
    const input = shortestDifference(machineOf(automaton.states, automaton.transitions), wanted, alphabet)
    return {
      test: input === null ? null : { input, expectedAccepted: acceptsWord(wanted, input) },
      exact: true,
      tried: 0,
    }
  }
  const given = new Map(EXERCISES.find((e) => e.id === id)!.testCases.map((t) => [t.input, t]))
  const words = new Set([...wordsOver(alphabet, MAX_WORDS), ...groupedWords(alphabet), ...given.keys()])
  const deadline = Date.now() + MAX_MS
  let tried = 0
  const maxLength = automaton.type === 'TM' ? MAX_LENGTH.TM : MAX_LENGTH.other
  for (const input of [...words].filter((w) => w.length <= maxLength).sort((a, b) => a.length - b.length)) {
    if (Date.now() > deadline) break
    const expected = given.get(input) ?? solution.expect(input)
    if (!expected) continue
    const test = { ...expected, input }
    if (!run(automaton, test).passed) return { test, exact: false, tried }
    tried++
  }
  return { test: null, exact: false, tried }
}

/**
 * Compares a solved DFA with the smallest possible one. A trap state is not
 * counted, because whether to draw it is a matter of style.
 */
export function sizeOf(id: string, automaton: Automaton): { used: number; smallest: number } | null {
  const solution = SOLUTIONS[id]
  if (automaton.type !== 'DFA' || !solution || !('language' in solution)) return null
  const useful = new Set(automaton.states.filter((s) => s.isFinal).map((s) => s.id))
  for (let size = -1; size !== useful.size; ) {
    size = useful.size
    for (const t of automaton.transitions) if (useful.has(t.to)) useful.add(t.from)
  }
  return { used: useful.size, smallest: smallestTable(machineFor(solution.language), solution.alphabet).next.length }
}

/** A question that points in the right direction without naming a word or a state. */
export function guidingQuestion(automaton: Automaton, facts: Facts): string {
  const { input, expectedAccepted } = facts.test
  if (!automaton.states.some((s) => s.isFinal)) return tr('Wann ist ein Wort fertig und richtig? Dafür brauchst du einen Endzustand.', 'When is a word finished and right? You need a final state for that.')
  if (input === '') {
    return tr('Gehört das leere Wort zur Sprache? Was bedeutet das für den Startzustand?', 'Does the empty word belong to the language? What does that mean for the start state?')
  }
  if (facts.accepted && expectedAccepted) return tr('Was steht am Ende auf dem Band, und wo steht der Kopf?', 'What is on the tape at the end, and where is the head?')
  if (!expectedAccepted) return tr('Welche Wörter erreichen einen Endzustand, obwohl sie nicht zur Sprache gehören?', 'Which words reach a final state although they do not belong to the language?')
  if (automaton.type === 'PDA') return tr('Was liegt am Ende im Keller, und wie erkennst du daran, dass das Wort passt?', 'What is on the stack at the end, and how does it tell you that the word fits?')
  if (automaton.type === 'TM') return tr('Was macht die Maschine, wenn sie das Ende des Wortes erreicht?', 'What does the machine do when it reaches the end of the word?')
  if (facts.missing) return tr('Kann dein Automat in jedem Zustand alle Zeichen lesen, die dort noch kommen dürfen?', 'Can your automaton read every symbol that may still come in each state?')
  return tr('Was muss sich der Automat vom bisher gelesenen Teil merken, um am Ende richtig zu entscheiden?', 'What does the automaton have to remember about the part it has read to decide correctly at the end?')
}

/** Shows where the run goes wrong. */
export function locate(id: string, automaton: Automaton, facts: Facts): { text: string; stateIds: string[] } {
  const solution = SOLUTIONS[id]!
  const labels = (ids: string[]) =>
    ids.map((s) => automaton.states.find((state) => state.id === s)?.label ?? s).join(', ')
  if ('language' in solution && automaton.type === 'DFA') {
    const conflict = findConflict(
      machineOf(automaton.states, automaton.transitions),
      machineFor(solution.language),
      solution.alphabet,
      facts.test.input,
    )
    if (conflict) {
      const stateIds = JSON.parse(conflict.state) as string[]
      const [inside, outside] = conflict.words.map(word)
      const ending = conflict.suffix ? tr(`Kommt danach noch „${conflict.suffix}“, gehört`, `If “${conflict.suffix}” follows,`) : tr('Es gehört aber', 'But')
      return {
        stateIds,
        text: tr(`Nach ${inside} und nach ${outside} steht dein Automat im selben Zustand ${labels(stateIds)}. ${ending} nur das erste zur Sprache. Fehlt dafür ein Zustand, oder führt ein Übergang in den falschen?`, `After ${inside} and after ${outside}, your automaton is in the same state ${labels(stateIds)}. ${ending} only the first belongs to the language. Is a state missing, or does a transition lead to the wrong one?`),
      }
    }
  }
  if (automaton.type === 'TM' || automaton.type === 'PDA') {
    const { blocked, frames, accepted } = buildRun(automaton, run(automaton, facts.test))
    const last = frames[frames.length - 1]
    if (blocked && !accepted && last) {
      const symbol = automaton.type === 'TM' ? (last.tape?.[last.headPosition ?? 0] ?? '□') : last.remainingInput.charAt(0)
      const reading = symbol === '□' ? tr('einem leeren Feld', 'an empty cell') : symbol ? tr(`„${symbol}“`, `“${symbol}”`) : tr('dem Ende des Wortes', 'the end of the word')
      return { stateIds: last.states, text: tr(`In ${labels(last.states)} geht es bei ${reading} nicht weiter. Was müsste dort als Nächstes passieren?`, `In ${labels(last.states)} there is no way to continue at ${reading}. What should happen there next?`) }
    }
  }
  const end = facts.trace[facts.trace.length - 1]
  const stateIds = end?.stateIds ?? []
  if (facts.missing && stateIds.length) {
    return { stateIds, text: tr(`In ${labels(stateIds)} geht es mit „${facts.missing}“ nicht weiter. Wohin müsste der Automat dort wechseln?`, `In ${labels(stateIds)} there is no way to continue with “${facts.missing}”. Where should the automaton go from there?`) }
  }
  const { accepted, test } = facts
  if (stateIds.length && accepted && !test.expectedAccepted) {
    const { states } = automaton
    const finals = stateIds.filter((s) => states.find((state) => state.id === s)?.isFinal)
    return {
      stateIds: finals.length ? finals : stateIds,
      text: tr(`${word(test.input)} erreicht den Endzustand ${labels(finals.length ? finals : stateIds)}. Welcher Übergang auf dem Weg dorthin dürfte hier nicht möglich sein?`, `${word(test.input)} reaches the final state ${labels(finals.length ? finals : stateIds)}. Which transition on the way there should not be possible here?`),
    }
  }
  if (stateIds.length && !accepted && test.expectedAccepted) {
    return { stateIds, text: tr(`${word(test.input)} endet in ${labels(stateIds)}, also in keinem Endzustand. Was fehlt von dort bis zur Annahme?`, `${word(test.input)} ends in ${labels(stateIds)}, which is not a final state. What is missing from there to acceptance?`) }
  }
  return { stateIds, text: facts.reason }
}
