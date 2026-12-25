/**
 * glossary.ts — Definitions for terms in a question.
 *
 * Small models get textbook knowledge wrong surprisingly often, so matching
 * definitions are added to the prompt.
 */

import { tr } from '../i18n'

/** Pattern, German text, English text. */
const ENTRIES: [RegExp, string, string][] = [
  [
    /\bde[at]|\bdfa|determinis/i,
    'DEA (deterministischer endlicher Automat): genau ein Startzustand, und für jeden Zustand und jedes Zeichen höchstens ein Übergang. Der Ablauf steht für jedes Wort eindeutig fest.',
    'DFA (deterministic finite automaton): exactly one start state, and at most one transition for every state and symbol. The run is fixed for every word.',
  ],
  [
    /\bne[at]|\bnfa|determinis/i,
    'NEA (nichtdeterministischer endlicher Automat): für ein Zeichen kann es mehrere Übergänge geben. Ein Wort wird akzeptiert, wenn mindestens ein möglicher Ablauf in einem Endzustand endet.',
    'NFA (nondeterministic finite automaton): there can be several transitions for one symbol. A word is accepted if at least one possible run ends in a final state.',
  ],
  [
    /\bde[at].*\bne[at]|\bne[at].*\bde[at]|\bdfa.*\bnfa|\bnfa.*\bdfa|potenzmenge|umwandel|subset construction|convert/i,
    'DEA und NEA erkennen dieselben Sprachen, nämlich genau die regulären. Mit der Potenzmengenkonstruktion wird aus jedem NEA ein DEA, der bis zu 2^n Zustände haben kann.',
    'DFAs and NFAs recognize the same languages, namely exactly the regular ones. The subset construction turns every NFA into a DFA, which can have up to 2^n states.',
  ],
  [
    /keller|\bpda|stack|stapel|pushdown/i,
    'Kellerautomat: endlicher Automat mit einem Stapelspeicher, von dem nur das oberste Zeichen sichtbar ist. Er erkennt genau die kontextfreien Sprachen, zum Beispiel a^n b^n.',
    'Pushdown automaton: a finite automaton with a stack of which only the top symbol is visible. Pushdown automata recognize exactly the context-free languages, for example a^n b^n.',
  ],
  [
    /turing|\btm\b/i,
    'Turingmaschine: hat ein unbegrenztes Band, das sie lesen und beschreiben kann, und einen Kopf, der sich nach links oder rechts bewegt. In dieser App schreibt ein Übergang entweder ein Zeichen oder bewegt den Kopf.',
    'Turing machine: has an unlimited tape that it can read and write, and a head that moves left or right. In this app a transition either writes a symbol or moves the head.',
  ],
  [
    /endzust|akzept|final|accept/i,
    'Endzustand (akzeptierender Zustand): Ein Wort wird akzeptiert, wenn es ganz gelesen ist und der Automat dann in einem Endzustand steht. Ein Automat darf Endzustände auch wieder verlassen. Man erkennt sie am doppelten Kreis.',
    'Final state (accepting state): a word is accepted if it has been read completely and the automaton is then in a final state. An automaton may leave final states again. They are drawn with a double circle.',
  ],
  [/startzust|anfangszust|(start|initial) state/i, 'Startzustand: Hier beginnt der Automat mit dem ersten Zeichen. Er ist mit einem Pfeil ohne Herkunft markiert.',
    'Start state: this is where the automaton begins with the first symbol. It is marked with an arrow that comes from nowhere.'],
  [/ε|epsilon|leere[sn]? wort|empty (word|string)/i, 'ε ist das leere Wort, also ein Wort ohne Zeichen. Ein ε-Übergang wird genommen, ohne ein Zeichen zu lesen.',
    'ε is the empty word, a word without symbols. An ε-transition is taken without reading a symbol.'],
  [
    /vollständig|falle|fangzust|senke|\bcomplete|trap|sink|dead state/i,
    'Vollständig ist ein DEA, wenn jeder Zustand für jedes Zeichen einen Übergang hat. Fehlende Übergänge führt man in einen Fangzustand, der kein Endzustand ist und den man nicht mehr verlassen kann.',
    'A DFA is complete if every state has a transition for every symbol. Missing transitions lead to a trap state, which is not final and cannot be left.',
  ],
  [
    /regulär|regular|regex/i,
    'Regulär ist eine Sprache, wenn ein endlicher Automat sie erkennt. Gleichwertig sind reguläre Ausdrücke. a^n b^n ist nicht regulär, weil ein endlicher Automat nicht beliebig weit zählen kann.',
    'A language is regular if a finite automaton recognizes it. Regular expressions are equivalent. a^n b^n is not regular, because a finite automaton cannot count without a limit.',
  ],
  [
    /pump/i,
    'Pumping-Lemma: In einer regulären Sprache lässt sich jedes genügend lange Wort in xyz zerlegen, mit nicht leerem y, sodass auch x y^i z für jedes i in der Sprache liegt. Damit zeigt man, dass eine Sprache nicht regulär ist.',
    'Pumping lemma: in a regular language, every word that is long enough can be split into xyz with a non-empty y so that x y^i z is in the language for every i. This is used to show that a language is not regular.',
  ],
  [
    /minimier|minimal|minimi[sz]/i,
    'Minimieren: Zwei Zustände eines DEA darf man zusammenlegen, wenn von beiden aus genau dieselben Restwörter akzeptiert werden. Zu jeder regulären Sprache gibt es bis auf Umbenennung genau einen minimalen DEA.',
    'Minimizing: two states of a DFA can be merged if exactly the same remaining words are accepted from both. Every regular language has exactly one minimal DFA, apart from the names of the states.',
  ],
  [/alphabet/i, 'Alphabet: die endliche Menge der Zeichen, aus denen die Wörter bestehen.',
    'Alphabet: the finite set of symbols that words are made of.'],
]

export const definitionsFor = (question: string): string[] =>
  ENTRIES.filter(([pattern]) => pattern.test(question))
    .map(([, german, english]) => tr(german, english))
    .slice(0, 3)
