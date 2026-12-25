/**
 * verify.ts — Checks what the model claims about the automaton.
 *
 * A model that checks its own answer overlooks its own mistakes, so statements
 * are compared with the automaton and the simulator. Only clear statements are
 * recognised; anything hypothetical or ambiguous is left alone, because a wrong
 * correction would be worse than none.
 */

import { language } from '../i18n'
import { makeClaims } from './claims'
import type { Check, Context } from './claims'
import { buildPrompt } from './prompt'
import type { PromptInput, PromptMessage } from './prompt'
import { readEnglish } from './readEnglish'
import { readGerman } from './readGerman'

export type { Check } from './claims'

export function checkAnswer(answer: string, context: Context): Check {
  const claims = makeClaims(context)
  const read = language.value === 'de' ? readGerman : readEnglish
  read(answer, context, claims)
  return claims.result()
}

/** One answer and up to two new attempts. */
export const MAX_ROUNDS = 3

export interface Draft {
  text: string
  round: number
  /** Missing while the answer is still being written. */
  check?: Check
}

/**
 * Lets the model answer until the simulator finds nothing wrong. Every new
 * attempt starts fresh with the correct facts, because small models tend to
 * repeat a wrong answer they are shown. Returns the attempt with the fewest
 * mistakes, or null if the model is no longer on the device.
 */
export async function answerChecked(
  input: PromptInput,
  ask: (messages: PromptMessage[], onText: (text: string) => void) => Promise<boolean>,
  onDraft: (draft: Draft) => void,
  isStopped: () => boolean,
): Promise<Draft | null> {
  const context: Context = {
    automaton: input.automaton,
    question: input.history[input.history.length - 1]?.content ?? '',
    runs: input.extraFacts?.length ? input.extraFacts : input.facts ? [input.facts] : [],
  }
  let corrections: string[] = []
  let best: Draft | null = null
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    let text = ''
    const isKnown = await ask(buildPrompt({ ...input, corrections }), (value) => {
      text = value
      onDraft({ text, round })
    })
    if (!isKnown) return null
    const draft: Draft = { text, round, check: checkAnswer(text, context) }
    // A stopped answer is incomplete; a new attempt would ignore the wish to stop.
    if (isStopped()) return draft
    if (!best || draft.check!.corrections.length < best.check!.corrections.length) best = draft
    if (!draft.check!.corrections.length) break
    corrections = [...new Set([...corrections, ...draft.check!.corrections])]
  }
  return best
}
