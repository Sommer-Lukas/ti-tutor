/**
 * describe.ts — Turns a sentence such as "ends in ab and contains two b" into
 * conditions the program can build an automaton from.
 *
 * The language model only translates. Its answer is limited to the known
 * conditions, checked against the sentence and shown to the user in words.
 */

import type { Compare, Language } from '../language'
import { hasNegation, simplify } from '../phrases'
import type { Clause, Description } from '../phrases'
import { cleanAnswer } from './prompt'
import type { PromptMessage } from './prompt'

export const toLanguage = ({ clauses, combine }: Description): Language => {
  const parts = clauses.map<Language>((c) => (c.negated ? { not: c.condition } : c.condition))
  return combine === 'all' ? { all: parts } : { any: parts }
}

// ---------------------------------------------------------------------------
// What the model is asked
// ---------------------------------------------------------------------------

const COMPARE = ['mindestens', 'höchstens', 'genau', 'mehr als', 'weniger als', 'gerade', 'ungerade', 'teilbar durch'] as const
type ModelCompare = (typeof COMPARE)[number]

type Raw = { nicht: boolean; text?: string; vergleich?: ModelCompare; zahl?: number } & {
  art:
    | 'beginnt mit' | 'endet mit' | 'enthält' | 'ist genau' | 'anzahl' | 'länge'
    | 'stelle von vorne' | 'stelle von hinten' | 'form' | 'binärzahl teilbar'
}

const TEXT = { type: 'string', maxLength: 40 }
const NUMBER = { type: 'integer', minimum: 0, maximum: 99 }
const clause = (art: Raw['art'][], fields: Record<string, object>) => ({
  type: 'object',
  properties: { art: { enum: art }, nicht: { type: 'boolean' }, ...fields },
  required: ['art', 'nicht', ...Object.keys(fields)],
  additionalProperties: false,
})

export const SCHEMA = {
  type: 'object',
  properties: {
    verbindung: { enum: ['und', 'oder'] },
    bedingungen: {
      type: 'array',
      minItems: 1,
      maxItems: 5,
      items: {
        anyOf: [
          clause(['beginnt mit', 'endet mit', 'enthält', 'ist genau', 'form'], { text: TEXT }),
          clause(['anzahl'], { text: TEXT, vergleich: { enum: [...COMPARE] }, zahl: NUMBER }),
          clause(['länge'], { vergleich: { enum: [...COMPARE] }, zahl: NUMBER }),
          clause(['stelle von vorne', 'stelle von hinten'], { zahl: NUMBER, text: TEXT }),
          clause(['binärzahl teilbar'], { zahl: NUMBER }),
        ],
      },
    },
  },
  required: ['verbindung', 'bedingungen'],
  additionalProperties: false,
}

const SYSTEM = `Du übersetzt die Beschreibung einer Sprache (Deutsch oder Englisch) in JSON. Jede Bedingung im Satz wird genau ein Eintrag. Erfinde nichts dazu.

art:
- "beginnt mit", "endet mit", "enthält": text steht am Anfang, am Ende, irgendwo
- "ist genau": das ganze Wort ist text
- "anzahl": wie oft text im Wort vorkommt, mit vergleich und zahl
- "länge": wie viele Zeichen das Wort insgesamt hat, mit vergleich und zahl
- "stelle von vorne": das zahl-te Zeichen ist text
- "stelle von hinten": letztes Zeichen = 1, vorletztes = 2, drittletztes = 3
- "form": das ganze Wort als regulärer Ausdruck, wenn der Satz eine Reihenfolge oder Wiederholung beschreibt. a* = beliebig viele a, a+ = mindestens ein a, a = genau ein a, (ab)* = ab beliebig oft
- "binärzahl teilbar": das Wort ist eine Binärzahl und durch zahl teilbar
nicht: true nur, wenn die Bedingung verneint ist ("kein", "nicht", "ohne", "weder", "not").
verbindung: "oder" nur, wenn "oder" bzw. "or" zwischen Bedingungen steht.`

const one = (raw: Omit<Raw, 'nicht'> & { nicht?: boolean }): { verbindung: 'und'; bedingungen: Raw[] } => ({
  verbindung: 'und',
  bedingungen: [{ nicht: false, ...raw }],
})

const EXAMPLES: [string, { verbindung: 'und' | 'oder'; bedingungen: Raw[] }][] = [
  [
    'beginnt mit ba und enthält mindestens 2 a',
    {
      verbindung: 'und',
      bedingungen: [
        { art: 'beginnt mit', nicht: false, text: 'ba' },
        { art: 'anzahl', nicht: false, text: 'a', vergleich: 'mindestens', zahl: 2 },
      ],
    },
  ],
  [
    'words that do not contain 11 or have even length',
    {
      verbindung: 'oder',
      bedingungen: [
        { art: 'enthält', nicht: true, text: '11' },
        { art: 'länge', nicht: false, vergleich: 'gerade', zahl: 2 },
      ],
    },
  ],
  ['ohne drei b hintereinander', one({ art: 'enthält', nicht: true, text: 'bbb' })],
  ['erst mindestens ein b, dann beliebig viele a', one({ art: 'form', text: 'b+a*' })],
  ['ba wird mindestens einmal wiederholt', one({ art: 'form', text: '(ba)+' })],
  ['das drittletzte Zeichen ist kein b', one({ art: 'stelle von hinten', nicht: true, zahl: 3, text: 'b' })],
  ['die Wortlänge ist ein Vielfaches von 4', one({ art: 'länge', vergleich: 'teilbar durch', zahl: 4 })],
  ['Binärzahlen, die durch 5 teilbar sind', one({ art: 'binärzahl teilbar', zahl: 5 })],
  ['only the word bab', one({ art: 'ist genau', text: 'bab' })],
  [
    'weder ba noch bb kommt vor',
    {
      verbindung: 'und',
      bedingungen: [
        { art: 'enthält', nicht: true, text: 'ba' },
        { art: 'enthält', nicht: true, text: 'bb' },
      ],
    },
  ],
  ['no more than 3 a', one({ art: 'anzahl', text: 'a', vergleich: 'höchstens', zahl: 3 })],
]

/** Says what in the answer does not come from the sentence, or returns an empty string. */
export function findMistake({ clauses }: Description, sentence: string): string {
  const source = simplify(sentence)
  if (hasNegation(source) && !clauses.some((c) => c.negated)) return 'Der Satz enthält eine Verneinung, also muss nicht true sein.'
  for (const { condition } of clauses) {
    const isGiven = (n: number) => source.includes(String(n)) || (n === 2 && /twice|zweimal|gerade|even|odd/i.test(source))
    // "More than 2" has already become "at least 3".
    if ('n' in condition && condition.n > 1 && condition.kind !== 'position' && !isGiven(condition.n) && !isGiven(condition.n - 1)) {
      return `Die Zahl ${condition.n} kommt im Satz nicht vor.`
    }
    if ('text' in condition) {
      const { kind, text } = condition
      if (!text && kind !== 'equals') return 'Jede Bedingung braucht einen text.'
      const symbols = kind === 'pattern' ? text.replace(/[|*+?().ε]/g, '') : text
      // "three b in a row" is written as bbb.
      const isRepeated = /^(.)\1+$/u.test(symbols) && source.includes(symbols[0]!)
      const parts = kind === 'pattern' ? [...symbols] : [symbols]
      const wrong = isRepeated ? undefined : parts.find((part) => !source.includes(part))
      if (wrong) return `„${wrong}“ kommt im Satz nicht vor.`
      if (kind !== 'pattern' && kind !== 'equals' && text.length > 12) return 'text enthält nur die Zeichen des Wortes, keine Erklärung.'
    }
  }
  return ''
}

export const MAX_SENTENCE = 300

export const describePrompt = (sentence: string, problem = ''): PromptMessage[] => [
  { role: 'system', content: problem ? `${SYSTEM}\n\nWICHTIG: ${problem}` : SYSTEM },
  ...EXAMPLES.flatMap<PromptMessage>(([question, answer]) => [
    { role: 'user', content: question },
    { role: 'assistant', content: JSON.stringify(answer) },
  ]),
  { role: 'user', content: simplify(sentence) },
]

// ---------------------------------------------------------------------------
// Reading the answer
// ---------------------------------------------------------------------------

/** "more than two" and "odd" are expressed with the few comparisons the program knows. */
function readCompare(compare: ModelCompare, n: number): { compare: Compare; n: number; flip?: boolean } {
  switch (compare) {
    case 'mindestens':
      return { compare: 'min', n }
    case 'höchstens':
      return { compare: 'max', n }
    case 'genau':
      return { compare: 'exact', n }
    case 'mehr als':
      return { compare: 'min', n: n + 1 }
    case 'weniger als':
      return n > 0 ? { compare: 'max', n: n - 1 } : { compare: 'min', n: 0, flip: true }
    case 'gerade':
      return { compare: 'multiple', n: 2 }
    case 'ungerade':
      return { compare: 'multiple', n: 2, flip: true }
    case 'teilbar durch':
      return { compare: 'multiple', n: Math.max(n, 1) }
  }
}

const clean = (text = '') => text.replace(/[\s"„“”'`]/g, '')

function readClause(raw: Raw): Clause {
  const text = clean(raw.text)
  const n = raw.zahl ?? 0
  const negated = raw.nicht
  switch (raw.art) {
    case 'beginnt mit':
      return { negated, condition: { kind: 'starts', text } }
    case 'endet mit':
      return { negated, condition: { kind: 'ends', text } }
    case 'enthält':
      return { negated, condition: { kind: 'contains', text } }
    case 'ist genau':
      return { negated, condition: { kind: 'equals', text: text === 'ε' ? '' : text } }
    case 'form':
      return { negated, condition: { kind: 'pattern', text } }
    case 'anzahl': {
      const { flip, ...rest } = readCompare(raw.vergleich!, n)
      return { negated: negated !== !!flip, condition: { kind: 'count', text, ...rest } }
    }
    case 'länge': {
      const { flip, ...rest } = readCompare(raw.vergleich!, n)
      return { negated: negated !== !!flip, condition: { kind: 'length', ...rest } }
    }
    case 'stelle von vorne':
    case 'stelle von hinten':
      return { negated, condition: { kind: 'position', text, n: Math.max(n, 1), fromEnd: raw.art === 'stelle von hinten' } }
    case 'binärzahl teilbar':
      return { negated, condition: { kind: 'divisible', n: Math.max(n, 1), base: 2 } }
  }
}

/** Returns null if the answer is incomplete. What the sentence says clearly overrules the model. */
export function readAnswer(answer: string, sentence: string): Description | null {
  try {
    const raw = JSON.parse(cleanAnswer(answer)) as { verbindung: string; bedingungen: Raw[] }
    const isNegated = hasNegation(simplify(sentence))
    const clauses = raw.bedingungen.map((b) => readClause({ ...b, nicht: b.nicht && isNegated }))
    return { clauses, combine: /(?<!\p{L})(oder|or)(?!\p{L})/iu.test(sentence) ? 'any' : 'all' }
  } catch {
    return null
  }
}
