/**
 * readEnglish.ts — Finds statements in an English answer. Only clear ones are
 * recognised; anything hypothetical or ambiguous is left alone.
 */

import type { Claims, Context } from './claims'
import { wordsInQuestion } from './facts'
import { cleanAnswer } from './prompt'

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }

const HYPOTHETICAL =
  /\b(would|should|could|might|must|if|when|whenever|once|unless|until|suppose|assum\w*|expected|instead|add(?:ing|ed)?|chang\w*|needs?)\b/i
const NEGATION = /\b(not?|never|neither|nor|cannot|without)\b|n[’']t\b/i

export function readEnglish(answer: string, { automaton, question, runs }: Context, claims: Claims) {
  const { states } = automaton
  const { S, byLabel, each, known, runOf } = claims
  const { claimRole, claimMove, claimNoMove, claimNoSymbol, claimVerdict, claimComplete, claimLanguage } = claims
  const { claimExists, claimSamePower, claimCount, claimNotVisited, claimEnd } = claims

  // Some models write q₀ instead of q0.
  const text = cleanAnswer(answer).replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080))
  const only = runs.length === 1 ? runs[0]! : null
  const ROLE = '(start(?:ing)?|initial|final|accept(?:ing|ance)?)\\s+state'

  const yesNo = /^(yes|no)\b/i.exec(text)
  if (yesNo && !NEGATION.test(question)) {
    const isYes = yesNo[1]!.toLowerCase() === 'yes'
    const asked = /^\s*(?:and\s+)?(?:is|does|will|would)\s.*\b(accept|reject)(?:ed|s)?\b/i.exec(question)
    if (asked && only) claimVerdict(only, isYes === (asked[1]!.toLowerCase() === 'accept'))
    each(`^\\s*is\\s+(?:state\\s+)?${S}\\s+(?:an?\\s+|the\\s+)?${ROLE}`, question, (m) => claimRole(m[1]!, m[2]!, isYes))
    if (/^\s*is\s+(?:the|my|this)\s+(?:automaton|dfa)\s+complete/i.test(question)) claimComplete(isYes)
  }

  for (const sentence of text.match(/[^.!?\n]+[.!?]*/g) ?? []) {
    if (sentence.endsWith('?')) continue

    // "accepts all words that end in “ab”"
    const words =
      /\b(?:words?|strings?|inputs?)\s+(?:that\s+|which\s+)?(?:(end|start|begin)(?:s|ing)?\s+(?:in|with|on)|contain(?:s|ing)?|includ(?:es?|ing))\s+(?:(?:the|an?)\s+(?:(?:substring|string|suffix|prefix|symbols?|letters?|word|sequence|pattern)\s+)?)?(["“'‘]?)([^\s"“”'‘’,.]+)/i.exec(sentence)
    const part = words?.[3]
    if (
      part &&
      wordsInQuestion(`“${part}”`, automaton).length &&
      // An unquoted "a" in front of another word is the article.
      (words![2] || part.length > 1 || !/^\s+[\p{L}“"]/u.test(sentence.slice(words!.index + words![0].length))) &&
      /\b(accepts?|recogni[sz]es?|language)\b/i.test(sentence.slice(0, words!.index)) &&
      !/\b(not|no|and|or|some|for example|such as)\b|n[’']t\b/i.test(sentence.slice(0, words!.index + words![0].length)) &&
      !/^["”'’]?\s+(?:and|or|but|at least|at most|exactly|\w+ times)\b/i.test(sentence.slice(words!.index + words![0].length))
    ) {
      const verb = words![1]?.toLowerCase()
      const isOnly = /\bonly\b/i.test(sentence) && !/\b(all|every|exactly)\b/i.test(sentence)
      claimLanguage(verb === 'end' ? 'ends' : verb ? 'starts' : 'contains', part, isOnly)
      continue
    }

    if (HYPOTHETICAL.test(sentence)) continue
    // States that do not exist, as long as all of them follow the usual naming.
    if (states.every((s) => /^q\d+$/.test(s.label))) {
      each('(?<![\\p{L}\\p{N}_])(q\\d+)(?![\\p{L}\\p{N}_])', sentence, (m) => claimExists(m[1]!))
    }

    // The most common theory mistake: NFAs are not more powerful than DFAs.
    const isStronger = /(larger|bigger|greater)\s+(class|set)|more\s+powerful|more\s+languages/i.exec(sentence)
    if (
      /\b(NFAs?|nondeterministic|non-deterministic)\b/i.test(sentence) &&
      !/pushdown|PDA|turing/i.test(sentence) &&
      ((isStronger && !NEGATION.test(sentence.slice(0, isStronger.index))) ||
        /\bnot\s+(always\s+)?(recogni[sz]e|accept)\s+(exactly\s+)?the\s+same/i.test(sentence))
    ) {
      claimSamePower()
    }

    // "q0 is not a final state", "q0, which is the start state", "the final state q2"
    const FILL = '((?:(?!is|are)[\\p{L}’\']+\\s+){0,3}?)(non-?\\s*)?'
    each(`${S}[)”"]?,?\\s+(?:(?:which|that|and\\s+(?:this|that|it))\\s+)?is(n[’']t)?\\s+${FILL}${ROLE}(?!s|\\p{L})`, sentence, (m) =>
      claimRole(m[1]!, m[5]!, !m[2] && !m[4] && !NEGATION.test(m[3]!)),
    )
    each(`${S}[)”"]?,\\s+(an?|the|not\\s+an?)\\s+(non-?\\s*)?${ROLE}(?!s|\\p{L})`, sentence, (m) =>
      claimRole(m[1]!, m[4]!, !m[3] && !/^not/i.test(m[2]!)),
    )
    each(`(non-?\\s*)?${ROLE}s?\\s+\\(?(?:(?:is|are)\\s+)?(?:only\\s+)?${S}(?!\\s+(?:is\\s+)?not(?!\\p{L}))`, sentence, (m) =>
      claimRole(m[3]!, m[2]!, !m[1]),
    )

    each('(?:automaton|DFA)\\s+is(n[’\']t)?\\s+((?:not\\s+|already\\s+|therefore\\s+|also\\s+)*)(in)?complete(?!\\p{L})', sentence, (m) =>
      claimComplete((!!m[1] || /not/i.test(m[2]!)) === !!m[3]),
    )

    each(
      '(?:automaton|DFA|NFA|machine)\\s+(?:\\p{L}+\\s+){0,2}?has\\s+(?:only\\s+|exactly\\s+)?(\\p{L}+|\\d+)\\s+(start|initial|final|accepting)?\\s*states?(?!\\p{L})',
      sentence,
      (m) => {
        const count = NUMBERS[m[1]!.toLowerCase()] ?? parseInt(m[1]!, 10)
        if (!count || /\b(an?|every|each|any)\s+(\w+\s+)?(automaton|DFA|NFA|machine)\b/i.test(sentence)) return
        claimCount(count, m[2] ?? '')
      },
    )

    const isNegated = NEGATION.test(sentence) || /\b(missing|lacks?|undefined)\b/i.test(sentence)
    const C = '(?<![\\p{L}\\p{N}])["“\'‘]?([^\\s"“”\'‘’,.]|ε)["”\'’]?(?!\\p{L})'
    const BY =
      '(?:on|with|for|by|via|upon|under|over|after|when)\\s+(?:reading\\s+)?(?:(?:the|an?|another|input)\\s+(?=["“\'‘]|\\p{L}+\\s+["“\'‘]?\\S["”\'’]?(?!\\p{L})|\\p{L}["”\'’]?(?!\\p{L})))?(?:(?:first|second|next|last|input|symbol|letter|character)\\s+){0,3}'
    const TO = '(?:back\\s+|again\\s+)?(?:to|into)\\s+(?:the\\s+)?(?:(?:start|initial|final|accepting)\\s+)?(?:state\\s+)?'
    const GO =
      '(?:(?:it|the\\s+(?:automaton|machine|DFA|NFA)|there\\s+is\\s+a\\s+transition|you|we)\\s+)?(?:(?:goes|moves|leads|transitions|switches|changes|returns|go|move)\\s+)?(?:directly\\s+)?'
    if (!isNegated) {
      each(`(?:from|in|at)\\s+(?:state\\s+)?${S},?\\s+(?:there\\s+is\\s+a\\s+transition\\s+)?${BY}${C},?\\s+${GO}${TO}${S}`, sentence, (m) =>
        claimMove(m[1]!, m[2]!, m[3]!),
      )
      each(`from\\s+(?:state\\s+)?${S},?\\s+(?:the\\s+)?(?:(?:symbol|letter|input|character)\\s+)?${C}\\s+(?:leads|goes|moves)\\s+${TO}${S}`, sentence, (m) =>
        claimMove(m[1]!, m[2]!, m[3]!),
      )
      each(`from\\s+(?:state\\s+)?${S}\\s+${TO}${S}\\s+${BY}${C}`, sentence, (m) => claimMove(m[1]!, m[3]!, m[2]!))
      each(`${S}\\s+(?:goes|moves|leads|transitions)\\s+${TO}${S}\\s+${BY}${C}`, sentence, (m) => claimMove(m[1]!, m[3]!, m[2]!))
      each(`${S}\\s+(?:goes|moves|leads|transitions|has\\s+a\\s+transition)\\s+${BY}${C}\\s+${TO}${S}`, sentence, (m) =>
        claimMove(m[1]!, m[2]!, m[3]!),
      )
      each(`${C},?\\s+(?:(?:leads|goes|moves|takes)\\s+)?(?:(?:it|the\\s+(?:automaton|machine|DFA|NFA))\\s+)?(?:(?:goes|moves|transitions|switches|changes)\\s+)?from\\s+(?:state\\s+)?${S}\\s+${TO}${S}`, sentence, (m) =>
        claimMove(m[2]!, m[1]!, m[3]!),
      )
      each(`${S}\\s*-+\\s*([^\\s-])\\s*-*(?:>|→)\\s*${S}`, sentence, (m) => claimMove(m[1]!, m[2]!, m[3]!))
      each(`${S}\\s*(?:→|-+>)\\s*${S}\\s*\\(${C}\\)`, sentence, (m) => claimMove(m[1]!, m[3]!, m[2]!))
    }

    // "q2 has no transition for b", "there is no transition from q2 to q0"
    each(`${S}\\s+(?:has\\s+no|lacks\\s+an?|is\\s+missing\\s+an?|does\\s+not\\s+have\\s+an?)\\s+(?:outgoing\\s+)?transition\\s+${BY}${C}`, sentence, (m) =>
      claimNoSymbol(m[1]!, m[2]!),
    )
    each(`(?:in|from)\\s+(?:state\\s+)?${S},?\\s+there\\s+is\\s+no\\s+(?:outgoing\\s+)?transition\\s+${BY}${C}(?!\\s+${TO})`, sentence, (m) =>
      claimNoSymbol(m[1]!, m[2]!),
    )
    each(`no\\s+(?:outgoing\\s+)?transition\\s+(?:from|in|out\\s+of)\\s+(?:state\\s+)?${S}\\s+${BY}${C}(?!\\s+${TO})`, sentence, (m) =>
      claimNoSymbol(m[1]!, m[2]!),
    )
    each(`no\\s+(?:outgoing\\s+)?transition\\s+${BY}${C}\\s+(?:from|in|out\\s+of)\\s+(?:state\\s+)?${S}(?!\\s+${TO})`, sentence, (m) =>
      claimNoSymbol(m[2]!, m[1]!),
    )
    each(`no\\s+(?:direct\\s+)?transition\\s+from\\s+(?:state\\s+)?${S}\\s+${TO}${S}(?:\\s+${BY}${C})?`, sentence, (m) =>
      claimNoMove(m[1]!, m[2]!, m[3]),
    )

    // Which word is the sentence about?
    const quoted = [...sentence.matchAll(/["“‘'`]([^"“”‘’'`\s]+)["”’'`]/g)].map((m) => m[1]!)
    const mentioned = [
      ...new Set(quoted.filter((w) => w.length > 1 && (known.has(w) || wordsInQuestion(`“${w}”`, automaton).length))),
    ]
    const run =
      mentioned.length === 1
        ? runOf(mentioned[0]!)
        : !mentioned.length && /\b(the|this|your) (word|input|string)\b|\bthe automaton\b|^\s*it\b/i.test(sentence)
          ? only
          : null
    if (!run) continue

    const verdicts = new Set<boolean>()
    // "The automaton only accepts words that …" is about the language, not about this word.
    const isGeneral = /\b(words|strings|all|every|any|each|only|language)\b/i.test(sentence)
    const isActive =
      /\b(automaton|it)\s(?:\w+\s)?accepts\b/i.test(sentence) &&
      !mentioned.length &&
      !/\b(the|this|your) (word|input|string)\b/i.test(sentence)
    for (const clause of isGeneral || isActive ? [] : sentence.split(/[,;:()]|\s(?:because|since|as|and|but|so|although|though)\s/i)) {
      const accepts = /\baccept(?:ed|s)?\b(?!\s+state)/i.test(clause)
      const rejects = /\breject(?:ed|s)?\b/i.test(clause)
      if (accepts !== rejects) verdicts.add(accepts !== NEGATION.test(clause))
    }
    if (verdicts.size === 1) claimVerdict(run, [...verdicts][0]!)

    each(
      `(?:never|not|n[’']t)\\s+(?:reach(?:es|ed)?|enters?|gets?\\s+to|arrives?\\s+(?:at|in))\\s+(?:the\\s+)?(?:\\p{L}+\\s+state\\s+|state\\s+)?${S}|${S}\\s+is\\s+(?:never|not)\\s+reached`,
      sentence,
      (m) => claimNotVisited(run, (m[1] ?? m[2])!),
    )

    if (!isNegated && /\b(ends|ended|ending|finish(?:es|ed)|halts|at the end|entire|whole|completely)\b/i.test(sentence)) {
      each(
        `(?:ends(?:\\s+up)?|ended(?:\\s+up)?|finishes|halts|stops|is)\\s+(?:in|at)\\s+(?:the\\s+)?(?:(?:non-?)?\\p{L}+\\s+)?(?:state\\s+)?\\(?${S}`,
        sentence,
        (m) => byLabel.has(m[1]!) && claimEnd(run, m[1]!),
      )
    }
  }
}
