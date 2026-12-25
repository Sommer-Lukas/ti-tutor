/** prompt.ts — Builds what the model gets to read, within its small memory. */

import { describeAutomaton, describeFacts, listWords, missingMoves } from './facts'
import type { Automaton, Examples, Facts } from './facts'
import { tr } from '../i18n'
import { definitionsFor } from './glossary'
import { commonState } from './repair'
import type { Repair } from './repair'

export interface Message {
  role: 'user' | 'assistant'
  content: string
}
export type PromptMessage = Message | { role: 'system'; content: string }

export interface PromptInput {
  automaton: Automaton
  /** The test being explained; null in the general chat. */
  facts: Facts | null
  /** Verified single changes, see `findRepairs`. */
  repairs: Repair[]
  /** Exercises get hints instead of the solution. */
  exercise?: { title: string; description: string }
  /** Simulated words the user asked about. */
  extraFacts?: Facts[]
  /** Set if the question is about the whole language. */
  examples?: Examples | null
  history: Message[]
  /** Facts an earlier attempt at this answer got wrong. */
  corrections?: string[]
  /** The smallest model copies its own earlier answers, so it only gets the question. */
  questionOnly?: boolean
}

/**
 * The model holds 4096 tokens including its answer. German text with symbols
 * needs roughly one token per 2.5 characters.
 */
const MAX_CHARS = 8500
const MAX_AUTOMATON_CHARS = 3500

const clip = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max)}\n…`)

/** Small models recite whatever they are given, so changes are only mentioned on request. */
const ASKS_FOR_HELP = /tipp|hilf|hinweis|lös|korr|änder|repar|fehlt|verbesser|richtig|anders|fix|hint|help|solve|correct|chang|wrong|missing|improve/i

function repairText({ repairs, exercise, automaton, facts, history }: PromptInput): string {
  const question = history[history.length - 1]?.content ?? ''
  if (!facts || facts.passed || !repairs.length || !ASKS_FOR_HELP.test(question)) return ''
  if (exercise) {
    const id = commonState(repairs)
    const label = automaton.states.find((s) => s.id === id)?.label
    return label ? tr(`Geprüfter Tipp: Das Problem liegt bei Zustand ${label}.`, `Verified hint: the problem is at state ${label}.`) : ''
  }
  const { passed, total } = repairs[0]!
  const options = repairs.slice(0, 3).map((r) => r.text)
  const isOne = options.length === 1
  return tr(
    `${isOne ? 'Mögliche Änderung' : 'Mögliche einzelne Änderungen'}, mit der ${passed} von ${total} Tests bestehen: ${options.join('; oder: ')}.`,
    `${isOne ? 'Possible change' : 'Possible single changes'} with which ${passed} of ${total} tests pass: ${options.join('; or: ')}.`,
  )
}

export function buildPrompt(input: PromptInput): PromptMessage[] {
  const { automaton, facts, exercise, extraFacts = [], examples, history } = input
  const question = history[history.length - 1]?.content ?? ''
  const definitions = definitionsFor(question)
  const system = [
    tr(
      'Du bist Tutor für Automatentheorie und hilfst Studierenden. Antworte auf Deutsch, in höchstens vier kurzen Sätzen, ohne Formatierung.',
      'You are a tutor for automata theory and help students. Answer in English, in at most four short sentences, without formatting.',
    ),
    tr(
      'Die folgenden Angaben hat ein Simulator berechnet, sie stimmen. Erfinde keine Zustände, Übergänge oder Ergebnisse. Wenn die Angaben für eine Frage zum Automaten nicht reichen, sage das.',
      'A simulator computed the following facts, and they are correct. Do not invent states, transitions or results. If the facts are not enough to answer a question about the automaton, say so.',
    ),
    exercise
      ? tr(
          'Die Person löst gerade eine Aufgabe. Gib Denkanstöße, verrate aber nicht die Lösung.',
          'The person is solving an exercise. Give food for thought, but do not reveal the solution.',
        )
      : '',
    exercise ? `${tr('AUFGABE', 'EXERCISE')}\n${exercise.title}: ${clip(exercise.description, 900)}` : '',
    `${tr('AUTOMAT', 'AUTOMATON')}\n${clip(describeAutomaton(automaton), MAX_AUTOMATON_CHARS)}`,
    extraFacts.length
      ? `${tr('Die Frage betrifft', 'The question is about')} ${extraFacts.map((f) => `\n${describeRun(f)}`).join('\n')}`
      : facts && `TEST\n${describeFacts(facts)}`,
    automaton.type === 'DFA' && /vollständig|fehl|fangzust|falle|senke|complete|missing|trap|sink|dead state/i.test(question)
      ? `${tr('FEHLENDE ÜBERGÄNGE', 'MISSING TRANSITIONS')}\n${missingMoves(automaton).join(', ') || tr('keine, der Automat ist vollständig', 'none, the automaton is complete')}`
      : '',
    definitions.length ? `${tr('DEFINITIONEN', 'DEFINITIONS')}\n${definitions.join('\n')}` : '',
    examples
      ? tr(
          `KÜRZESTE WÖRTER\nAkzeptiert: ${listWords(examples.accepted)}\nAbgelehnt: ${listWords(examples.rejected)}\nBeschreibe höchstens, was diesen Wörtern gemeinsam ist, und nenne es eine Vermutung.`,
          `SHORTEST WORDS\nAccepted: ${listWords(examples.accepted)}\nRejected: ${listWords(examples.rejected)}\nAt most, describe what these words have in common, and call it a guess.`,
        )
      : '',
    repairText(input),
    input.corrections?.length
      ? `${tr('BESONDERS WICHTIG, das wird oft falsch gesagt:', 'ESPECIALLY IMPORTANT, this is often stated wrongly:')}\n${input.corrections.join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')

  // The newest messages matter most; the last one is the question itself.
  const messages = input.questionOnly ? history.slice(-1) : history
  let room = MAX_CHARS - system.length
  const kept: Message[] = []
  for (const message of [...messages].reverse()) {
    room -= message.content.length
    if (kept.length && room < 0) break
    kept.unshift(message)
  }
  while (kept.length > 1 && kept[0]!.role === 'assistant') kept.shift()
  return [{ role: 'system', content: system }, ...kept]
}

/** For words without an expectation, only what happened counts. */
const describeRun = (facts: Facts) =>
  describeFacts(facts).replace(/^((?:Ergebnis|Result): \p{L}+).*$/mu, '$1')

/** Removes the reasoning some models start with, and markup. */
export const cleanAnswer = (answer: string) =>
  answer
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, '')
    .replace(/<\|channel>[\s\S]*?(<channel\|>|$)/g, '')
    .replace(/\*\*|`/g, '')
    .replace(/^#{1,6} /gm, '')
    .trimStart()

/** Small models can get caught repeating themselves. Returns the text before that, else null. */
export function cutLoop(text: string): string | null {
  const match = /(.{1,24}?)\1{7,}$/s.exec(text)
  return match && match[1]!.trim() ? `${text.slice(0, match.index)}…` : null
}

export type AnswerPart = { text: string; stateId?: string }

/** Splits an answer so state names can be shown as links to the canvas. */
export function splitAnswer(answer: string, automaton: Automaton): AnswerPart[] {
  const text = cleanAnswer(answer)
  const byLabel = new Map(
    automaton.states.filter((s) => s.label.length > 1).map((s) => [s.label, s.id]),
  )
  if (!byLabel.size) return [{ text }]
  const labels = [...byLabel.keys()]
    .sort((a, b) => b.length - a.length)
    .map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(${labels.join('|')})(?![\\p{L}\\p{N}_])`, 'gu')
  return text
    .split(pattern)
    .filter(Boolean)
    .map((part) => (byLabel.has(part) ? { text: part, stateId: byLabel.get(part) } : { text: part }))
}
