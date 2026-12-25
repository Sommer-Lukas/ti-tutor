import { describe, expect, it } from 'vitest'
import { SCHEMA, describePrompt, findMistake, readAnswer, toLanguage } from '../lib/ai/describe'
import { acceptsWord, machineFor, wordsOver } from '../lib/language'
import { guessAlphabet, isNotRegular, readSentence } from '../lib/phrases'

const count = (w: string, c: string) => w.split(c).length - 1

/** Sentence, alphabet and an independent description; null if no finite automaton can do it. */
const SENTENCES: [string, string, ((w: string) => boolean) | null][] = [
  ['endet auf ab','ab',(w) => w.endsWith('ab')],
  ['Alle Wörter, die mit a beginnen und mit b enden','ab',(w) => w.startsWith('a')&&w.endsWith('b')],
  ['endet auf ab und enthält mindestens zwei b','ab',(w) => w.endsWith('ab')&&count(w,'b')>=2],
  ['enthält aba nicht','ab',(w) => !w.includes('aba')],
  ['Wörter ohne zwei aufeinanderfolgende a','ab',(w) => !w.includes('aa')],
  ['gerade Anzahl von a','ab',(w) => count(w,'a')%2===0],
  ['ungerade viele b und beginnt mit a','ab',(w) => count(w,'b')%2===1&&w.startsWith('a')],
  ['genau drei Einsen','01',(w) => count(w,'1')===3],
  ['höchstens zwei Nullen','01',(w) => count(w,'0')<=2],
  ['mehr als zwei a','ab',(w) => count(w,'a')>2],
  ['Die Länge ist durch 3 teilbar','ab',(w) => w.length%3===0],
  ['Wörter mit mindestens 4 Zeichen','ab',(w) => w.length>=4],
  ['das vorletzte Zeichen ist eine 1','01',(w) => w[w.length-2]==='1'],
  ['das dritte Zeichen ist a','ab',(w) => w[2]==='a'],
  ['Binärzahlen, die durch 3 teilbar sind','01',(w) => parseInt(w||'0',2)%3===0],
  ['beginnt mit 01 oder endet mit 10','01',(w) => w.startsWith('01')||w.endsWith('10')],
  ['erst beliebig viele a, dann beliebig viele b','ab',(w) => /^a*b*$/.test(w)],
  ['ein a gefolgt von mindestens einem b','ab',(w) => /^ab+$/.test(w)],
  ['die Anzahl der a ist durch 3 teilbar und das Wort endet auf b','ab',(w) => count(w,'a')%3===0&&w.endsWith('b')],
  ['enthält sowohl aa als auch bb','ab',(w) => w.includes('aa')&&w.includes('bb')],
  ['enthält weder aa noch bb','ab',(w) => !w.includes('aa')&&!w.includes('bb')],
  ['nur das Wort abba','ab',(w) => w==='abba'],
  ['beliebig viele Wiederholungen von ab','ab',(w) => /^(ab)*$/.test(w)],
  ['words that end in ab','ab',(w) => w.endsWith('ab')],
  ['contains 101 but does not start with 0','01',(w) => w.includes('101')&&!w.startsWith('0')],
  ['even number of zeros and odd number of ones','01',(w) => count(w,'0')%2===0&&count(w,'1')%2===1],
  ['at most one b','ab',(w) => count(w,'b')<=1],
  ['the second to last symbol is a','ab',(w) => w[w.length-2]==='a'],
  ['strings of length exactly 5 that start with b','ab',(w) => w.length===5&&w.startsWith('b')],
  ['gleich viele a wie b','ab',null],
  ['alle Palindrome','ab',null],
  ['a^n b^n mit n größer gleich 1','ab',null],
  ['Wörter, die auf bb enden','ab',(w) => w.endsWith('bb')],
  ['beginnt nicht mit b','ab',(w) => !w.startsWith('b')],
  ['fängt mit ab an und hört mit ba auf','ab',(w) => w.startsWith('ab')&&w.endsWith('ba')],
  ['höchstens drei Zeichen lang','ab',(w) => w.length<=3],
  ['enthält 00 oder 11','01',(w) => w.includes('00')||w.includes('11')],
  ['keine zwei Einsen direkt hintereinander','01',(w) => !w.includes('11')],
  ['Anzahl der Nullen ist gerade','01',(w) => count(w,'0')%2===0],
  ['mindestens ein a und höchstens zwei b','ab',(w) => count(w,'a')>=1&&count(w,'b')<=2],
  ['das letzte Zeichen ist b','ab',(w) => w.endsWith('b')],
  ['Wörter ungerader Länge','ab',(w) => w.length%2===1],
  ['weniger als drei a','ab',(w) => count(w,'a')<3],
  ['beliebig viele a und danach genau ein b','ab',(w) => /^a*b$/.test(w)],
  ['durch 4 teilbare Binärzahlen','01',(w) => parseInt(w||'0',2)%4===0],
  ['enthält kein c','abc',(w) => !w.includes('c')],
  ['genau zwei a und endet auf b','ab',(w) => count(w,'a')===2&&w.endsWith('b')],
  ['Das zweite Zeichen ist eine 0 und das Wort endet mit 1','01',(w) => w[1]==='0'&&w.endsWith('1')],
  ['starts with 1 and ends with 0','01',(w) => w.startsWith('1')&&w.endsWith('0')],
  ['does not contain the substring bab','ab',(w) => !w.includes('bab')],
  ['strings with at least three ones','01',(w) => count(w,'1')>=3],
  ['length divisible by 4','ab',(w) => w.length%4===0],
  ['any number of 0s followed by any number of 1s','01',(w) => /^0*1*$/.test(w)],
  ['binary numbers divisible by 5','01',(w) => parseInt(w||'0',2)%5===0],
  ['every word that contains exactly one a','ab',(w) => count(w,'a')===1],
  ['starts with a or has length at most 2','ab',(w) => w.startsWith('a')||w.length<=2],
  ['mehr a als b','ab',null],
  ['the same number of a and b','ab',null],
]

describe('reading sentences without the model', () => {
  it.each(SENTENCES)('%s', (sentence, alphabet, isIn) => {
    expect(isNotRegular(sentence)).toBe(isIn === null)
    const description = isIn && readSentence(sentence)
    const machine = description && machineFor(toLanguage(description))
    const words = isIn ? [...wordsOver([...alphabet], 1000)] : []
    expect(words.filter((w) => !machine || acceptsWord(machine, w) !== isIn!(w))).toEqual([])
    expect(description ? guessAlphabet(description, sentence).join('') : alphabet).toBe(alphabet)
  })

  it('leaves everything it does not fully understand to the model', () => {
    const unclear = ['am Schluss steht immer ein b', 'aa is forbidden', 'beginnt mit a und irgendwas', 'enthält viele a', 'a und b wechseln sich ab', 'hallo', 'beginnt mit a und endet auf b oder enthält aa']
    expect(unclear.filter((s) => readSentence(s))).toEqual([])
  })

  it('takes the alphabet from the sentence', () => {
    const sentence = 'Alle Wörter über {x, y}, die auf x enden'
    expect(guessAlphabet(readSentence(sentence)!, sentence)).toEqual(['x', 'y'])
  })
})

describe('answers of the model', () => {
  const answer = (...bedingungen: object[]) => JSON.stringify({ verbindung: 'und', bedingungen })

  it('are read, also after a thinking block', () => {
    const text = `<think>\n\n</think>\n${answer({ art: 'anzahl', nicht: false, text: 'a', vergleich: 'weniger als', zahl: 3 })}`
    const machine = machineFor(toLanguage(readAnswer(text, 'es gibt weniger als 3 a')!))
    expect(['', 'aab', 'aaa', 'aaaa'].map((w) => acceptsWord(machine, w))).toEqual([true, true, false, false])
    expect(readAnswer('{"verbindung":"und","bedin', 'x')).toBeNull()
  })

  it('cannot contradict clear words of the sentence', () => {
    const read = readAnswer(answer({ art: 'enthält', nicht: true, text: 'a' }, { art: 'endet mit', nicht: false, text: 'b' }), 'mit a oder am Schluss b')!
    expect(read.combine).toBe('any')
    expect(read.clauses[0]!.negated).toBe(false)
  })

  it('are rejected if they contain something the sentence does not', () => {
    const check = (sentence: string, clause: object) => findMistake(readAnswer(answer(clause), sentence)!, sentence)
    expect(check('am Schluss ein b', { art: 'endet mit', nicht: false, text: 'ab' })).toContain('ab')
    expect(check('lauter a', { art: 'anzahl', nicht: false, text: 'a', vergleich: 'genau', zahl: 10 })).toContain('10')
    expect(check('aa is forbidden', { art: 'enthält', nicht: false, text: 'aa' })).toContain('Verneinung')
    expect(check('zwei a nie nebeneinander', { art: 'enthält', nicht: true, text: 'aa' })).toBe('')
    expect(check('am Schluss ein b', { art: 'endet mit', nicht: false, text: 'b' })).toBe('')
  })

  it('follow a schema that covers the examples given to the model', () => {
    const kinds = SCHEMA.properties.bedingungen.items.anyOf.flatMap((o) => (o.properties.art as { enum: string[] }).enum)
    const examples = describePrompt('x').filter((m) => m.role === 'assistant')
    const used = examples.flatMap((m) => (JSON.parse(m.content) as { bedingungen: { art: string }[] }).bedingungen.map((b) => b.art))
    expect(used.filter((art) => !kinds.includes(art))).toEqual([])
  })
})
