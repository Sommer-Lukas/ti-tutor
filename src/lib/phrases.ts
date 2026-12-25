/**
 * phrases.ts — Reads the common ways to describe a language, in German and
 * English, such as "endet auf ab und enthält mindestens zwei b".
 *
 * These words have a fixed meaning, which small language models often get wrong.
 * Only sentences not understood here are left to the model.
 */

import type { Compare, Condition } from './language'

export interface Clause {
  condition: Condition
  negated: boolean
}

export interface Description {
  clauses: Clause[]
  combine: 'all' | 'any'
}

const NUMBERS = ['zwei|two', 'drei|three', 'vier|four', 'fünf|five', 'sechs|six', 'sieben|seven', 'acht|eight', 'neun|nine', 'zehn|ten']
const DIGITS: [string, string][] = [
  ['einsen|ones', '1'],
  ['nullen|zeros|zeroes', '0'],
  ...NUMBERS.map<[string, string]>((names, i) => [names, String(i + 2)]),
]

/** Replaces number words by digits and removes what carries no meaning. */
export const simplify = (sentence: string) =>
  DIGITS.reduce(
    (text, [names, digit]) => text.replace(new RegExp(`(?<!\\p{L})(${names})(?!\\p{L})`, 'giu'), digit),
    sentence.replace(/["„“”‚‘’'`]s(?!\p{L})/gu, '').replace(/["„“”‚‘’'`]/g, ''),
  )
    .replace(/(?<![\p{L}\p{N}])([01])s(?!\p{L})/gu, '$1')
    .replace(/\s+/g, ' ')
    .replace(/[.!\s]+$/, '')
    .trim()

/** No finite automaton can count without a limit. */
const NOT_REGULAR =
  /palindrom|spiegelw|(gleich|ebenso|genauso|doppelt|halb)\s*(so\s*)?viele|gleiche anzahl|(mehr|weniger)\s+\S+\s+als\s+(?!\d)\S+|same number|equal(ly)?\s+(number|many)|(more|fewer|less)\s+\S+\s+than\s+(?!\d)\S+|as many|twice as|\^\s*\(?[nm]|[ⁿᵐ]|primzahl|\bprime/i
export const isNotRegular = (sentence: string) => NOT_REGULAR.test(simplify(sentence))

const AND = /\s*,?\s+(?:und|and|sowie|aber|but)\s+(?:auch\s+)?|\s+(?:that|which)\s+|\s*,(?!\s*(?:die|that|which)\s)\s*/i
const OR = /\s*,?\s+(?:oder|or)\s+/i
export const mixesAndOr = (sentence: string) => OR.test(sentence) && /\s(?:und|and|sowie|aber|but)\s/i.test(sentence)

const NEGATION = /(?<!\p{L})(?:nicht|kein\p{L}*|ohne|not|no|without|never|nie|niemals)(?!\p{L})\s*/iu
export const hasNegation = (sentence: string) => NEGATION.test(sentence) || /(?<!\p{L})(?:weder|neither|nor|verboten|forbidden|tabu)(?!\p{L})/iu.test(sentence)

const W = '([^\\s,]+)'
const N = '(\\d+|ein\\p{L}*|one)'
const MANY = '(mindestens|wenigstens|höchstens|maximal|genau|mehr als|weniger als|at least|at most|exactly|more than|less than|fewer than)'
const HAS = '(?:(?:enthält|enthalten|hat|haben|mit|kommt|contains?|containing|has|have|having|with|es gibt|there (?:is|are))\\s+)?'
const SYMBOLS = '(?:zeichen|buchstaben?|symbole?|characters?|symbols?|letters?)'
const SUBWORD = '(?:(?:das |die |the )?(?:teilwort|teilkette|zeichenkette|zeichenfolge|folge|substring|sequence|string|wort|word|zeichen)\\s+)?'
const PARITY = '(gerade|ungerade|even|odd)'
const DIVISIBLE = '(?:durch (\\d+) teilbar|(?:ein )?vielfaches von (\\d+)|divisible by (\\d+)|a multiple of (\\d+))'

const POSITIONS: [string, number, boolean][] = [
  ['vorletzte|second[- ]to[- ]last|second[- ]last|penultimate', 2, true],
  ['drittletzte|third[- ]to[- ]last|third[- ]last|3[- ]?letzte', 3, true],
  ['viertletzte|fourth[- ]to[- ]last|fourth[- ]last|4[- ]?letzte', 4, true],
  ['letzte|last', 1, true],
  ['erste|first', 1, false],
  ['zweite|second', 2, false],
  ['dritte|third', 3, false],
  ['vierte|fourth', 4, false],
  ['fünfte|fifth', 5, false],
]

const numberOf = (text: string) => (/^\d+$/.test(text) ? Number(text) : 1)

function amount(words: string, n: number): { compare: Compare; n: number; negated: boolean } {
  const is = (pattern: RegExp) => pattern.test(words)
  if (is(/^(mehr|more)/i)) return { compare: 'min', n: n + 1, negated: false }
  // "Less than n" is the opposite of "at least n".
  if (is(/^(weniger|less|fewer)/i)) return { compare: 'min', n, negated: true }
  if (is(/^(mind|wenig|at least)/i)) return { compare: 'min', n, negated: false }
  if (is(/^(höch|max|at most)/i)) return { compare: 'max', n, negated: false }
  return { compare: 'exact', n, negated: false }
}

type Rule = [pattern: string, read: (m: string[]) => Clause | null]
const plain = (condition: Condition): Clause => ({ condition, negated: false })
const counted = (text: string, words: string, n: string): Clause => {
  const { negated, ...rest } = amount(words, numberOf(n))
  return { negated, condition: { kind: 'count', text, ...rest } }
}
const measured = (words: string, n: string): Clause => {
  const { negated, ...rest } = amount(words, numberOf(n))
  return { negated, condition: { kind: 'length', ...rest } }
}
const isOdd = (word: string) => /^(un|odd)/i.test(word)
const divisor = (groups: string[]) => Number(groups.find(Boolean))

const RULES: Rule[] = [
  // Length
  [`(?:of )?${HAS}(?:(?:die |eine |the |a )?(?:wort)?länge (?:von )?|(?:the |a )?length (?:of )?)(?:ist |is |hat )?(?:${MANY} )?${N}`, (m) => measured(m[1] ?? '', m[2]!)],
  [`${HAS}(?:sind |ist |are |is )?(?:${MANY} )?${N} ${SYMBOLS}(?: lang| long| haben| hat)?`, (m) => (m[1] || /^\d/.test(m[2]!) ? measured(m[1] ?? '', m[2]!) : null)],
  [`(?:${HAS}(?:eine |an )?(?:von |of )?${PARITY}(?:r|n)? (?:wort)?(?:länge|length)|(?:die |the )?(?:wort)?(?:länge|length) (?:ist |is )?${PARITY})`, (m) => ({ negated: isOdd(m[1] ?? m[2]!), condition: { kind: 'length', compare: 'multiple', n: 2 } })],
  [`${HAS}(?:die |the |a )?(?:wort)?(?:länge|length) (?:ist |is )?${DIVISIBLE}`, (m) => plain({ kind: 'length', compare: 'multiple', n: divisor(m.slice(1)) })],

  // Binary numbers
  [`(?:die |als )?(?:binärzahl\\p{L}*|dualzahl\\p{L}*|binary numbers?)(?:,? (?:die|that|which))? (?:sind |ist |are |is )?${DIVISIBLE}(?: sind| ist)?`, (m) => plain({ kind: 'divisible', base: 2, n: divisor(m.slice(1)) })],
  [`(?:die )?durch (\\d+) teilbare\\p{L}* (?:binärzahl|dualzahl)\\p{L}*`, (m) => plain({ kind: 'divisible', base: 2, n: Number(m[1]) })],

  // Counting
  [`${HAS}(\\d+) (?:aufeinander ?folgende|direkt aufeinander ?folgende|consecutive|benachbarte) ${W}(?: enthalten)?`, (m) => plain({ kind: 'contains', text: m[2]!.repeat(Number(m[1])) })],
  [`${HAS}(\\d+)(?: ?mal)? ${W} (?:direkt )?(?:hintereinander|nacheinander|nebeneinander|in folge|in a row)(?: enthalten| haben| vor)?`, (m) => plain({ kind: 'contains', text: m[2]!.repeat(Number(m[1])) })],
  [`${HAS}${MANY} ${N}(?: ?mal| times)? ${W}(?: enthalten| haben| hat| vor| enthält)?`, (m) => counted(m[3]!, m[1]!, m[2]!)],
  [`${HAS}${W} ${MANY} ${N} ?(?:mal|times)(?: enthalten| vor)?`, (m) => counted(m[1]!, m[2]!, m[3]!)],
  [`${HAS}(\\d+) ${W}(?: enthalten| haben| hat)?`, (m) => counted(m[2]!, '', m[1]!)],
  [`${HAS}(?:eine |an )?${PARITY} (?:viele|anzahl|zahl|number)(?: von| an| of| der)?(?: the)? ${W}(?: enthalten| haben| hat)?`, (m) => ({ negated: isOdd(m[1]!), condition: { kind: 'count', text: m[2]!, compare: 'multiple', n: 2 } })],
  [`(?:die |the )?(?:anzahl|number)(?: der| von| an| of)?(?: the)? ${W} (?:ist |is )?${PARITY}`, (m) => ({ negated: isOdd(m[2]!), condition: { kind: 'count', text: m[1]!, compare: 'multiple', n: 2 } })],
  [`(?:die |the )?(?:anzahl|number)(?: der| von| an| of)?(?: the)? ${W} (?:ist |is )?${DIVISIBLE}`, (m) => plain({ kind: 'count', text: m[1]!, compare: 'multiple', n: divisor(m.slice(2)) })],

  // Positions
  ...POSITIONS.map<Rule>(([names, n, fromEnd]) => [
    `(?:das |an |the |der |als )?(?:${names})[srn]? ${SYMBOLS} (?:ist |is )?(?:eine? |an )?${W}(?: ist)?`,
    (m) => plain({ kind: 'position', text: m[1]!, n, fromEnd }),
  ]),

  // Texts
  [`(?:nur |only |genau |exactly |ist |is )+(?:das |the )?(?:wort |word )?${W}`, (m) => plain({ kind: 'equals', text: m[1] === 'ε' ? '' : m[1]! })],
  ['(?:nur |only |ist |is )*(?:das |the )?(?:leere wort|empty word|empty string)', () => plain({ kind: 'equals', text: '' })],
  [`(?:beginn\\p{L}*|fängt|fangen|start\\p{L}*|begin\\p{L}*) (?:mit |with )${SUBWORD}(?:eine[rm]? )?${W}(?: an| beginnen| anfangen| beginnt)?`, (m) => plain({ kind: 'starts', text: m[1]! })],
  [`mit ${SUBWORD}(?:eine[rm]? )?${W} (?:beginnen|beginnt|anfangen|anfängt|starten|startet)`, (m) => plain({ kind: 'starts', text: m[1]! })],
  [`(?:ende\\p{L}*|hört|hören|end|ends|ending) (?:auf |mit |in |with |on )${SUBWORD}(?:eine[rm]? )?${W}(?: auf| enden)?`, (m) => plain({ kind: 'ends', text: m[1]! })],
  [`(?:auf|mit) ${SUBWORD}(?:eine[rm]? )?${W} (?:enden|endet|aufhören|aufhört)`, (m) => plain({ kind: 'ends', text: m[1]! })],
  [`(?:enthält|enthalten|contains?|containing|includes?|kommt|mit|with|have|has|haben|hat|es gibt) ${SUBWORD}(?:eine?n? |an )?${W}(?: vor| enthalten| als teilwort| as a substring| vorkommt)?`, (m) => plain({ kind: 'contains', text: m[1]! })],
  [`${SUBWORD}(?:eine?n? )?${W} (?:kommt vor|enthalten|enthält|vorkommt|vor|kommt|occurs|appears)`, (m) => plain({ kind: 'contains', text: m[1]! })],
]
const COMPILED = RULES.map(([pattern, read]) => [new RegExp(`^${pattern}$`, 'iu'), read] as const)

const LEAD =
  /^(?:(?:die sprache |the language |die menge |the set )?(?:aller |alle |all |of all |every |jedes |any |die |das |the |of )*(?:wörter|wörtern|worte|wort|strings?|words?|sprache)(?:\s+über\s+\{[^}]*\}|\s+over\s+\{[^}]*\})?|es|it|der automat akzeptiert)\s*,?\s*(?:(?:die|der|das|welche|bei denen|in denen|deren|that|which|whose|where|soll|sollen)\s+)?/i

/** Words that are never part of a word of the language; finding one means a rule matched by accident. */
const STOP =
  /^(?:mindestens|höchstens|genau|mehr|weniger|maximal|zeichen|buchstabe\p{L}*|symbol\p{L}*|teilwort|anzahl|zahl|länge|length|number|viele|gerade|ungerade|even|odd|least|most|exactly|the|the|das|die|der|ein|eine|einen|mit|auf|von|dem|den|als|nur|only|any|beliebig\p{L}*|word|wort|gleich\p{L}*|same|irgend\p{L}*|abwechselnd|alternating|consecutive|character\p{L}*)$/iu

function readClause(source: string, previous?: Clause): Clause | null {
  let text = source.trim().replace(LEAD, '')
  text = text.replace(/nicht mehr als|no more than|not more than/i, 'höchstens').replace(/nicht weniger als|no less than|no fewer than/i, 'mindestens')
  const isNegated = NEGATION.test(text)
  if (isNegated) text = text.replace(NEGATION, '').replace(/^(?:do|does)\s+/i, '').trim()
  for (const [pattern, read] of COMPILED) {
    const match = pattern.exec(text)
    const clause = match && read([...match])
    if (!clause) continue
    if ('text' in clause.condition && STOP.test(clause.condition.text)) return null
    // "Ohne a" and "ohne zwei a": what follows must not occur.
    return { ...clause, negated: clause.negated !== isNegated }
  }
  // "enthält 00 oder 11", "ohne c"
  const bare = new RegExp(`^(?:eine?n? )?${W}$`, 'iu').exec(text)?.[1]
  if (!bare || STOP.test(bare)) return null
  if (previous && 'text' in previous.condition && previous.condition.kind !== 'pattern') {
    return { negated: isNegated || previous.negated, condition: { ...previous.condition, text: bare } }
  }
  return isNegated ? { negated: true, condition: { kind: 'contains', text: bare } } : null
}

const group = (text: string) => ([...text].length > 1 ? `(${text})` : text)

/** "Erst beliebig viele a, dann ein b" describes the whole word in order. */
function readOrder(sentence: string): Description | null {
  const repeated = new RegExp(
    `^(?:nur )?(?:(?:beliebig viele wiederholungen von|any number of repetitions of|beliebig oft) ${W}|${W} (?:wird )?beliebig oft(?: wiederholt)?)$`,
    'iu',
  ).exec(sentence)
  if (repeated) return { combine: 'all', clauses: [plain({ kind: 'pattern', text: `(${repeated[1] ?? repeated[2]})*` })] }

  const parts = sentence.split(/\s*,?\s*(?:und |and )?(?:(?<!\p{L})(?:dann|danach|anschließend|gefolgt von|followed by|then)(?!\p{L}))\s*/iu)
  if (parts.length < 2) return null
  let text = ''
  for (const part of parts) {
    const m = new RegExp(
      `^(?:(?:zu)?erst |zunächst |first |kommen |kommt |mit )*(?:(beliebig viele|any number of|null oder mehr|zero or more)|(?:${MANY} )?${N}|a|an)? ?${W}(?: kommen| kommt)?$`,
      'iu',
    ).exec(part.trim())
    const symbols = m?.[4]
    if (!m || !symbols || STOP.test(symbols)) return null
    if (m[1]) text += `${group(symbols)}*`
    else {
      const { compare, n, negated } = amount(m[2] ?? '', numberOf(m[3] ?? '1'))
      if (negated || n > 20) return null
      if (compare === 'max') text += `${group(symbols)}?`.repeat(n)
      else text += symbols.repeat(n) + (compare === 'min' ? `${group(symbols)}*` : '')
    }
  }
  return { combine: 'all', clauses: [plain({ kind: 'pattern', text })] }
}

/** Returns null if any part of the sentence is not understood. */
export function readSentence(sentence: string): Description | null {
  const text = simplify(sentence).replace(LEAD, '').replace(/\s*(?:über|over) (?:dem alphabet |the alphabet )?\{[^}]*\}/i, '')
  const order = readOrder(text)
  if (order) return order
  if (mixesAndOr(text)) return null
  // "weder aa noch bb", "sowohl aa als auch bb"
  const joined = text
    .replace(/(?<!\p{L})(?:weder|neither)\s+/iu, 'nicht ')
    .replace(/\s+(?:noch|nor)\s+/i, ' und nicht ')
    .replace(/(?<!\p{L})(?:sowohl|both)\s+/iu, '')
    .replace(/\s+als auch\s+/i, ' und ')
  const isAny = OR.test(joined)
  const clauses: Clause[] = []
  for (const part of joined.split(isAny ? OR : AND)) {
    const clause = readClause(part, clauses[clauses.length - 1])
    if (!clause) return null
    clauses.push(clause)
  }
  // "Enthält kein aa oder bb" can be meant in two ways; the usual one is neither.
  const isNeither = isAny && clauses.every((c) => c.negated) && (joined.match(new RegExp(NEGATION, 'giu')) ?? []).length === 1
  return { clauses, combine: isAny && !isNeither ? 'any' : 'all' }
}

/** Symbols the sentence names, e.g. "über {a, b}". */
const namedAlphabet = (sentence: string) => /\{([^}]*)\}/.exec(sentence)?.[1]?.split(/[\s,;]+/).filter((c) => [...c].length === 1) ?? []

const textsOf = ({ clauses }: Description) =>
  clauses.map(({ condition: c }) =>
    c.kind === 'pattern' ? c.text.replace(/[|*+?().ε\s]/g, '') : 'text' in c ? c.text : c.kind === 'divisible' ? '01' : '',
  )

/** The alphabet a description most likely means. The user can change it. */
export function guessAlphabet(description: Description, sentence: string): string[] {
  const symbols = new Set([...namedAlphabet(sentence), ...textsOf(description).join('')])
  const isBinary = [...symbols].every((c) => c === '0' || c === '1')
  if (symbols.size && isBinary) return ['0', '1']
  if ([...symbols].every((c) => c === 'a' || c === 'b')) return ['a', 'b']
  if (symbols.size === 1 || [...symbols].every((c) => /[abc]/.test(c))) for (const c of 'ab') symbols.add(c)
  return [...symbols].sort()
}
