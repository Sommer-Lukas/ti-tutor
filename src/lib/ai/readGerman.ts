/**
 * readGerman.ts — Finds statements in a German answer. Only clear ones are
 * recognised; anything hypothetical or ambiguous is left alone.
 */

import type { Claims, Context } from './claims'
import { wordsInQuestion } from './facts'
import { cleanAnswer } from './prompt'

const NUMBERS: Record<string, number> = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6 }

const HYPOTHETICAL =
  /(?<!\p{L})(würde\p{L}*|wäre\p{L}*|müsste\p{L}*|sollte\p{L}*|soll|könnte\p{L}*|falls|wenn|sobald|damit|angenommen|erwartet\p{L}*|statt|ergänz\p{L}*|änder\p{L}*|füge\p{L}*)(?!\p{L})/iu
const NEGATION = /(?<!\p{L})(kein\p{L}*|nicht|weder|nie)(?!\p{L})/iu

export function readGerman(answer: string, { automaton, question, runs }: Context, claims: Claims) {
  const { states } = automaton
  const { S, byLabel, each, known, runOf } = claims
  const { claimRole, claimMove, claimNoMove, claimNoSymbol, claimVerdict, claimComplete, claimLanguage } = claims
  const { claimExists, claimSamePower, claimCount, claimNotVisited, claimEnd } = claims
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
      // "nur" alone does not promise that every such word is accepted.
      const isOnly = /(?<!\p{L})nur(?!\p{L})/iu.test(sentence) && !/(?<!\p{L})alle(?!\p{L})/iu.test(sentence)
      claimLanguage(verb === 'enden' ? 'ends' : verb === 'enthalten' ? 'contains' : 'starts', part, isOnly)
      continue
    }

    // States that do not exist, as long as all of them follow the usual naming.
    const hypothetical = HYPOTHETICAL.test(sentence)
    if (!hypothetical && states.every((s) => /^q\d+$/.test(s.label))) {
      each('(?<![\\p{L}\\p{N}_])(q\\d+)(?![\\p{L}\\p{N}_])', sentence, (m) => {
        claimExists(m[1]!)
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
      claimSamePower()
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
        claimCount(count, m[2] ?? '')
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
      each(`(?<![\\p{L}\\p{N}])${C}\\s+führt\\s+(?:de[nr]\\s+\\p{L}+\\s+)?von\\s+(?:Zustand\\s+)?${S}\\s+${TO}${S}`, sentence, (m) =>
        claimMove(m[2]!, m[1]!, m[3]!),
      )
      each(`${S}\\s*(?:→|-+>)\\s*${S}\\s*\\(${C}\\)`, sentence, (m) => claimMove(m[1]!, m[3]!, m[2]!))
    }
    // "Der Übergang von q1 nach q2 für das Zeichen b ist nicht definiert"
    each(`Übergang\\s+(?:von\\s+)?${S}\\s*(?:→|-+>|nach|zu)\\s*${S}\\s+(?:${BY}${C}\\s+)?(?:ist\\s+)?(?:fehlt|nicht\\s+(?:definiert|möglich|vorhanden)|existiert\\s+nicht)`, sentence, (m) => {
      claimNoMove(m[1]!, m[2]!, m[3])
    })
    each(`${S}\\s+(?:fehlt|gibt\\s+es\\s+kein\\p{L}*|hat\\s+kein\\p{L}*)\\s+(?:ein\\s+|der\\s+)?Übergang\\s+(?:mit|für)\\s+${C}`, sentence, (m) => {
      claimNoSymbol(m[1]!, m[2]!)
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
      claimNotVisited(run, (m[1] ?? m[2])!)
    })

    // "endet in q1", "steht nach dem Lesen in q1"
    const end = run.trace[run.trace.length - 1]
    if (end && !isNegated && /(?<!\p{L})(endet|landet|am ende|gesamte[ns]?|vollständig)(?!\p{L})/iu.test(sentence)) {
      each(`(?:endet|landet|steht|hält)\\s+(?:[\\p{L}„“"]+\\s+){0,7}?(?:in|bei)\\s+(?:dem\\s+|einem\\s+)?(?:Zustand\\s+|Endzustand\\s+)?\\(?${S}`, sentence, (m) =>
        claimEnd(run, m[1]!),
      )
    }
  }

}
