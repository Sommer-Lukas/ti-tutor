/**
 * verify.ts — Checks what the model claims about the automaton.
 *
 * A model that checks its own answer overlooks its own mistakes, so statements
 * are compared with the automaton and the simulator. Only clear statements are
 * recognised; anything hypothetical or ambiguous is left alone, because a wrong
 * correction would be worse than none.
 */

import { collectFacts, missingMoves, shortWords, wordsInQuestion } from './facts'
import type { Automaton, Facts } from './facts'
import { buildPrompt, cleanAnswer } from './prompt'
import type { PromptInput, PromptMessage } from './prompt'

export interface Check {
  /** Number of statements that could be compared. */
  checked: number
  /** What is actually true, for every wrong statement. */
  corrections: string[]
}

interface Context {
  automaton: Automaton
  question: string
  /** Runs the conversation is about. */
  runs: Facts[]
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const NUMBERS: Record<string, number> = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6 }

const HYPOTHETICAL =
  /(?<!\p{L})(würde\p{L}*|wäre\p{L}*|müsste\p{L}*|sollte\p{L}*|soll|könnte\p{L}*|falls|wenn|sobald|damit|angenommen|erwartet\p{L}*|statt|ergänz\p{L}*|änder\p{L}*|füge\p{L}*)(?!\p{L})/iu
const NEGATION = /(?<!\p{L})(kein\p{L}*|nicht|weder|nie)(?!\p{L})/iu

export function checkAnswer(answer: string, { automaton, question, runs }: Context): Check {
  const { states, transitions, type } = automaton
  const truths = new Map<string, boolean>()
  /** Records a statement; `truth` is only shown if the statement is wrong. */
  const claim = (isRight: boolean, truth: string) => truths.set(truth, (truths.get(truth) ?? true) && isRight)

  // Labels of one character cannot be told apart from input symbols.
  const byLabel = new Map(states.filter((s) => s.label.length > 1).map((s) => [s.label, s]))
  const labels = [...byLabel.keys()].sort((a, b) => b.length - a.length).map(escape)
  const S = labels.length ? `(?<![\\p{L}\\p{N}_])(${labels.join('|')})(?![\\p{L}\\p{N}_])` : '((?!))'
  const each = (pattern: string, text: string, visit: (m: RegExpMatchArray) => void) => {
    for (const m of text.matchAll(new RegExp(pattern, 'giu'))) visit(m)
  }

  const claimRole = (label: string, role: string, positive: boolean) => {
    const state = byLabel.get(label)
    if (!state) return
    const isStart = /^start|^anfang/i.test(role)
    const actual = isStart ? state.isStart : state.isFinal
    claim(actual === positive, `${label} ist ${actual ? 'ein' : 'kein'} ${isStart ? 'Startzustand' : 'Endzustand'}.`)
  }

  const claimMove = (from: string, symbol: string, to: string) => {
    const [a, b] = [byLabel.get(from), byLabel.get(to)]
    if (!a || !b || (type !== 'DFA' && type !== 'NFA')) return
    const targets = transitions.filter((t) => t.from === a.id && t.symbol === symbol).map((t) => t.to)
    const names = targets.map((id) => states.find((s) => s.id === id)?.label ?? id).join(' und ')
    claim(
      targets.includes(b.id),
      targets.length
        ? `Von ${from} führt „${symbol}“ nach ${names}.`
        : `Von ${from} gibt es keinen Übergang mit „${symbol}“.`,
    )
  }

  const known = new Map(runs.map((r) => [r.test.input, r]))
  const runOf = (input: string): Facts | null =>
    // Whether a Turing machine accepts depends on the output expected in a test.
    known.get(input) ?? (type === 'TM' ? null : collectFacts(automaton, { input, expectedAccepted: true }))
  const claimVerdict = (run: Facts, accepted: boolean) =>
    claim(
      run.accepted === accepted,
      `${run.test.input ? `„${run.test.input}“` : 'Das leere Wort'} wird ${run.accepted ? 'akzeptiert' : 'abgelehnt'}.`,
    )

  // Some models write q₀ instead of q0.
  const text = cleanAnswer(answer).replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080))
  const only = runs.length === 1 ? runs[0]! : null

  const yesNo = /^(ja|nein)(?!\p{L})/iu.exec(text)
  const asked = /^\s*(?:und\s+)?(?:wird|ist)\s.*\s(akzeptiert|abgelehnt)\s*\?*\s*$/iu.exec(question)
  if (yesNo && asked && only && !NEGATION.test(question)) {
    // "Ja, das Wort würde nicht akzeptiert" contradicts itself.
    if (/^[^.!?\n]*(?<!\p{L})nicht\s+(?:zu\s+)?akzeptier/iu.test(text)) claimVerdict(only, false)
    claimVerdict(only, (yesNo[1]!.toLowerCase() === 'ja') === (asked[1]!.toLowerCase() === 'akzeptiert'))
  }

  const claimComplete = (positive: boolean) => {
    if (type !== 'DFA') return
    const missing = missingMoves(automaton)
    claim(
      positive === !missing.length,
      missing.length ? `Der Automat ist nicht vollständig, es fehlt ${missing.join(', ')}.` : 'Der Automat ist vollständig.',
    )
  }

  const ROLE = '(Start|Anfangs|End|Final)zustand'
  if (yesNo && !NEGATION.test(question)) {
    const isYes = yesNo[1]!.toLowerCase() === 'ja'
    each(`^\\s*ist\\s+(?:Zustand\\s+)?${S}\\s+(?:ein\\s+|der\\s+)?${ROLE}`, question, (m) => claimRole(m[1]!, m[2]!, isYes))
    if (/^\s*ist\s+(?:der|mein|dieser)\s+(?:automat|dea)\s+vollständig/i.test(question)) claimComplete(isYes)
  }
  const FILL = '((?:(?!ist|sind)\\p{L}+\\s+){0,3}?)'

  for (const sentence of text.match(/[^.!?\n]+[.!?]*/g) ?? []) {
    if (sentence.endsWith('?')) continue

    // "erkennt alle Wörter, die auf „ab“ enden": a counterexample settles it.
    const language =
      /(?<!\p{L})Wörter\p{L}*,?\s+(?:die\s+)?(?:(auf|mit)\s+(?:de[mnr]\s+\p{L}+\s+)?["„“'‚]?([^\s"„“”'‚‘’,.]+)["“”'‘’]?\s+(enden|beginnen|anfangen)|["„“'‚]?([^\s"„“”'‚‘’,.]+)["“”'‘’]?\s+(?:als\s+Teilwort\s+)?enthalten)/iu.exec(
        sentence,
      )
    const part = language?.[2] ?? language?.[4]
    if (
      part &&
      wordsInQuestion(`„${part}“`, automaton).length &&
      /(?<!\p{L})(akzeptiert|erkennt|sprache)(?!\p{L})/iu.test(sentence.slice(0, language!.index)) &&
      !/(?<!\p{L})(nicht|kein\p{L}*|und|oder|zum\s+beispiel|einige|manche)(?!\p{L})/iu.test(
        sentence.slice(0, language!.index + language![0].length),
      )
    ) {
      const verb = language![3]?.toLowerCase() ?? 'enthalten'
      const fits = (w: string) =>
        verb === 'enden' ? w.endsWith(part) : verb === 'enthalten' ? w.includes(part) : w.startsWith(part)
      const words = shortWords(automaton)
      // "nur" alone does not promise that every such word is accepted.
      const isOnly = /(?<!\p{L})nur(?!\p{L})/iu.test(sentence) && !/(?<!\p{L})alle(?!\p{L})/iu.test(sentence)
      const counter = words.find(({ word, accepted }) => fits(word) !== accepted && (accepted || !isOnly))
      const property = { enden: `endet auf „${part}“`, enthalten: `enthält „${part}“` }[verb] ?? `beginnt mit „${part}“`
      if (words.length) {
        claim(
          !counter,
          counter
            ? counter.accepted
              ? `${counter.word ? `„${counter.word}“` : 'Das leere Wort'} wird akzeptiert, obwohl nicht gilt: ${property}.`
              : `„${counter.word}“ ${property}, wird aber abgelehnt.`
            : `Jedes kurze Wort bestätigt: ${property}.`,
        )
      }
      continue
    }

    // States that do not exist, as long as all of them follow the usual naming.
    const hypothetical = HYPOTHETICAL.test(sentence)
    if (!hypothetical && states.every((s) => /^q\d+$/.test(s.label))) {
      each('(?<![\\p{L}\\p{N}_])(q\\d+)(?![\\p{L}\\p{N}_])', sentence, (m) => {
        if (!byLabel.has(m[1]!)) claim(false, `Es gibt nur die Zustände ${[...byLabel.keys()].join(', ')}.`)
      })
    }
    if (hypothetical) continue

    // The most common theory mistake: NFAs are not more powerful than DFAs.
    const isStronger = /größere\p{L}*\s+(klasse|menge)|mächtiger|mehr\s+sprachen/iu.exec(sentence)
    if (
      /(?<!\p{L})(NEA|NFA|nichtdeterministisch)/iu.test(sentence) &&
      !/kellerautomat|PDA|turing/i.test(sentence) &&
      ((isStronger && !NEGATION.test(sentence.slice(0, isStronger.index))) ||
        /nicht\s+(immer\s+)?(dieselbe|die\s+gleiche)\p{L}*\s+sprache/iu.test(sentence))
    ) {
      claim(false, 'DEA und NEA erkennen genau dieselben Sprachen, nämlich die regulären.')
    }

    // "q0 ist kein Endzustand", "q0, der kein Endzustand ist", "Endzustand q2"
    each(`${S}[)“"]?(?:\\s+und\\s+(?:das|dies|er))?\\s+ist\\s+${FILL}${ROLE}(?!\\p{L})`, sentence, (m) =>
      claimRole(m[1]!, m[3]!, !NEGATION.test(m[2]!)),
    )
    each(`${S}[)“"]?,\\s+(?:der|welcher|was|das|und\\s+das)\\s+(ist\\s+)?${FILL}${ROLE}(?!\\p{L})`, sentence, (m) =>
      claimRole(m[1]!, m[4]!, !NEGATION.test(m[3]!)),
    )
    each(`${S}[)“"]?\\s+${FILL}${ROLE}\\s+(?:ist|sei)(?!\\p{L})`, sentence, (m) =>
      claimRole(m[1]!, m[3]!, !NEGATION.test(m[2]!)),
    )
    each(`(kein\\p{L}*\\s+)?${ROLE}\\s+\\(?(?:ist\\s+|sind\\s+)?(?:nur\\s+)?${S}(?!\\s+(?:ist|nicht))`, sentence, (m) =>
      claimRole(m[3]!, m[2]!, !m[1]),
    )
    each(`Endzustände\\s+(?:ist|sind)\\s+(?:nur\\s+)?${S}`, sentence, (m) => claimRole(m[1]!, 'End', true))

    each('(?:Automat|DEA)\\s+ist\\s+(?:(?!vollst|unvollst)\\p{L}+\\s+){0,2}?(un)?vollständig(?!\\p{L}|\\s+(?:gelesen|deterministisch|beschrieben))', sentence, (m) =>
      claimComplete(!m[1] && !NEGATION.test(m[0])),
    )

    // "Der Automat hat zwei Endzustände"
    each(
      'Automat\\p{L}*\\s+(?:\\p{L}+\\s+){0,4}?(?:hat|besitzt)\\s+(?:nur\\s+|genau\\s+)?(\\p{L}+|\\d+)\\s+(End|Start)?zustände',
      sentence,
      (m) => {
        const count = NUMBERS[m[1]!.toLowerCase()] ?? parseInt(m[1]!, 10)
        if (!count || /(?<!\p{L})ein(?:e|er)?\s+(?:\p{L}+\s+)?automat/iu.test(sentence)) return
        const role = m[2]?.toLowerCase()
        const actual = states.filter((s) => (role === 'end' ? s.isFinal : role === 'start' ? s.isStart : true)).length
        const noun = role ? `${role === 'end' ? 'Endzustände' : 'Startzustände'}` : 'Zustände'
        claim(actual === count, `Anzahl der ${noun}: ${actual}.`)
      },
    )

    const isNegated = NEGATION.test(sentence) || /fehl/i.test(sentence)
    const C = '["„\'‚]?([^\\s"„“”\'‚‘’,]|ε)["“”\'‘’]?(?!\\p{L})'
    const BY = '(?:mit\\s+|bei\\s+|für\\s+|über\\s+|durch\\s+|(?=die\\s+Eingabe|das\\s+(?:Zeichen|Symbol)))(?:de[mnr]\\s+|das\\s+|die\\s+|einem\\s+|ein\\s+)?(?:Zeichen\\s+|Symbol\\s+|Buchstaben\\s+|Eingabe\\s+)?'
    const TO = '(?:(?:zurück|wieder)\\s+)?(?:zu|zum|nach|in)\\s+(?:den\\s+|dem\\s+)?(?:Zustand\\s+)?'
    if (!isNegated) {
      each(`(?:von|in|bei)\\s+(?:Zustand\\s+)?${S}\\s+(?:(?:führt|geht|gelangt|kommt)\\s+(?:\\p{L}+\\s+)?)?${BY}${C}\\s+(?:(?:führt|geht|gelangt|kommt|wechselt)\\s+(?:\\p{L}+\\s+)?)?${TO}${S}`, sentence, (m) =>
        claimMove(m[1]!, m[2]!, m[3]!),
      )
      each(`von\\s+(?:Zustand\\s+)?${S}\\s+führt\\s+(?:de[rn]|ein)\\s+Übergang\\s+${BY}${C}\\s+(?:direkt\\s+)?${TO}${S}`, sentence, (m) =>
        claimMove(m[1]!, m[2]!, m[3]!),
      )
      each(`von\\s+(?:Zustand\\s+)?${S}\\s+führt\\s+(?:das\\s+)?(?:ein\\s+)?(?:Zeichen\\s+)?${C}\\s+${TO}${S}`, sentence, (m) =>
        claimMove(m[1]!, m[2]!, m[3]!),
      )
      each(`von\\s+(?:Zustand\\s+)?${S}\\s+${TO}${S}\\s+${BY}${C}`, sentence, (m) => claimMove(m[1]!, m[3]!, m[2]!))
      each(`${S}\\s*-+\\s*([^\\s-])\\s*-*(?:>|→)\\s*${S}`, sentence, (m) => claimMove(m[1]!, m[2]!, m[3]!))
    }
    if (!isNegated) {
      each(`${C}\\s+führt\\s+(?:de[nr]\\s+\\p{L}+\\s+)?von\\s+(?:Zustand\\s+)?${S}\\s+${TO}${S}`, sentence, (m) =>
        claimMove(m[2]!, m[1]!, m[3]!),
      )
      each(`${S}\\s*(?:→|-+>)\\s*${S}\\s*\\(${C}\\)`, sentence, (m) => claimMove(m[1]!, m[3]!, m[2]!))
    }
    // "Der Übergang von q1 nach q2 für das Zeichen b ist nicht definiert"
    each(`Übergang\\s+(?:von\\s+)?${S}\\s*(?:→|-+>|nach|zu)\\s*${S}\\s+(?:${BY}${C}\\s+)?(?:ist\\s+)?(?:fehlt|nicht\\s+(?:definiert|möglich|vorhanden)|existiert\\s+nicht)`, sentence, (m) => {
      const [a, b] = [byLabel.get(m[1]!)!, byLabel.get(m[2]!)!]
      if (type !== 'DFA' && type !== 'NFA') return
      const move = transitions.find((t) => t.from === a.id && t.to === b.id && (!m[3] || t.symbol === m[3]))
      claim(!move, move ? `Von ${m[1]} führt „${move.symbol}“ nach ${m[2]}.` : `Von ${m[1]} führt kein solcher Übergang nach ${m[2]}.`)
    })
    each(`${S}\\s+(?:fehlt|gibt\\s+es\\s+kein\\p{L}*|hat\\s+kein\\p{L}*)\\s+(?:ein\\s+|der\\s+)?Übergang\\s+(?:mit|für)\\s+${C}`, sentence, (m) => {
      const state = byLabel.get(m[1]!)!
      if (type !== 'DFA' && type !== 'NFA') return
      const exists = transitions.find((t) => t.from === state.id && t.symbol === m[2])
      const target = exists && states.find((s) => s.id === exists.to)?.label
      claim(!exists, exists ? `Von ${m[1]} führt „${m[2]}“ nach ${target}.` : `Von ${m[1]} gibt es keinen Übergang mit „${m[2]}“.`)
    })

    // Which word is the sentence about?
    const quoted = [...sentence.matchAll(/["„“‚'`]([^"„“”‚‘’'`\s]+)["“”‘’'`]/g)].map((m) => m[1]!)
    const words = [...new Set(quoted.filter((w) => w.length > 1 && (known.has(w) || wordsInQuestion(`„${w}“`, automaton).length)))]
    const run =
      words.length === 1
        ? runOf(words[0]!)
        : !words.length && /(?<!\p{L})(das|dieses|dein) wort|die eingabe|der automat|^\s*es\s/iu.test(sentence)
          ? only
          : null
    if (!run) continue

    const verdicts = new Set<boolean>()
    // "Der Automat akzeptiert nur Wörter, die …" is about the language, not about this word.
    const isGeneral = /(?<!\p{L})(wörter\p{L}*|alle\p{L}*|jede\p{L}*|sprache|nur)(?!\p{L})/iu.test(sentence)
    const isActive = /der automat\s(?:\p{L}+\s)?akzeptiert/iu.test(sentence) && !words.length && !/das wort|die eingabe/i.test(sentence)
    for (const clause of isGeneral || isActive ? [] : sentence.split(/[,;:()]|\s(?:weil|da|denn|und|aber|sondern|obwohl)\s/u)) {
      const accepts = /(?<!\p{L})(?:akzeptiert)(?!\p{L})/iu.test(clause)
      const rejects = /(?<!\p{L})(?:abgelehnt|verworfen)(?!\p{L})|lehnt\s.*\sab\s*$/iu.test(clause)
      if (accepts !== rejects) verdicts.add(accepts !== NEGATION.test(clause))
    }
    if (verdicts.size === 1) claimVerdict(run, [...verdicts][0]!)

    // "gelangt nie in q2"
    each(`(?:nie|nicht|niemals)\\s+(?:(?:in|zu|zum)\\s+)?(?:de[nmr]\\s+)?(?:\\p{L}*zustand\\s+)?${S}\\s+(?:erreicht|gelangt|kommt)|${S}\\s+(?:nie|niemals)\\s+(?:erreicht|gelangt|kommt)`, sentence, (m) => {
      const label = (m[1] ?? m[2])!
      const visited = run.trace.some((step) => step.stateIds.includes(byLabel.get(label)!.id))
      claim(!visited, `Bei „${run.test.input || 'ε'}“ wird ${label} ${visited ? 'unterwegs erreicht' : 'nicht erreicht'}.`)
    })

    // "endet in q1", "steht nach dem Lesen in q1"
    const end = run.trace[run.trace.length - 1]
    if (end && !isNegated && /(?<!\p{L})(endet|landet|am ende|gesamte[ns]?|vollständig)(?!\p{L})/iu.test(sentence)) {
      each(`(?:endet|landet|steht|hält)\\s+(?:[\\p{L}„“"]+\\s+){0,7}?(?:in|bei)\\s+(?:dem\\s+|einem\\s+)?(?:Zustand\\s+|Endzustand\\s+)?\\(?${S}`, sentence, (m) =>
        claim(end.stateIds.includes(byLabel.get(m[1]!)!.id), `Der Automat endet bei „${run.test.input || 'ε'}“ in ${end.label}.`),
      )
    }
  }

  return {
    checked: truths.size,
    corrections: [...truths].filter(([, isRight]) => !isRight).map(([truth]) => truth),
  }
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
