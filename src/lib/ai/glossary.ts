/**
 * glossary.ts — Definitions for terms in a question.
 *
 * Small models get textbook knowledge wrong surprisingly often, so matching
 * definitions are added to the prompt.
 */

const ENTRIES: [RegExp, string][] = [
  [
    /\bde[at]|\bdfa|determinis/i,
    'DEA (deterministischer endlicher Automat): genau ein Startzustand, und für jeden Zustand und jedes Zeichen höchstens ein Übergang. Der Ablauf steht für jedes Wort eindeutig fest.',
  ],
  [
    /\bne[at]|\bnfa|determinis/i,
    'NEA (nichtdeterministischer endlicher Automat): für ein Zeichen kann es mehrere Übergänge geben. Ein Wort wird akzeptiert, wenn mindestens ein möglicher Ablauf in einem Endzustand endet.',
  ],
  [
    /\bde[at].*\bne[at]|\bne[at].*\bde[at]|\bdfa.*\bnfa|\bnfa.*\bdfa|potenzmenge|umwandel/i,
    'DEA und NEA erkennen dieselben Sprachen, nämlich genau die regulären. Mit der Potenzmengenkonstruktion wird aus jedem NEA ein DEA, der bis zu 2^n Zustände haben kann.',
  ],
  [
    /keller|\bpda|stack|stapel/i,
    'Kellerautomat: endlicher Automat mit einem Stapelspeicher, von dem nur das oberste Zeichen sichtbar ist. Er erkennt genau die kontextfreien Sprachen, zum Beispiel a^n b^n.',
  ],
  [
    /turing|\btm\b/i,
    'Turingmaschine: hat ein unbegrenztes Band, das sie lesen und beschreiben kann, und einen Kopf, der sich nach links oder rechts bewegt. In dieser App schreibt ein Übergang entweder ein Zeichen oder bewegt den Kopf.',
  ],
  [
    /endzust|akzept|final/i,
    'Endzustand (akzeptierender Zustand): Ein Wort wird akzeptiert, wenn es ganz gelesen ist und der Automat dann in einem Endzustand steht. Ein Automat darf Endzustände auch wieder verlassen. Man erkennt sie am doppelten Kreis.',
  ],
  [/startzust|anfangszust/i, 'Startzustand: Hier beginnt der Automat mit dem ersten Zeichen. Er ist mit einem Pfeil ohne Herkunft markiert.'],
  [/ε|epsilon|leere[sn]? wort/i, 'ε ist das leere Wort, also ein Wort ohne Zeichen. Ein ε-Übergang wird genommen, ohne ein Zeichen zu lesen.'],
  [
    /vollständig|falle|fangzust|senke/i,
    'Vollständig ist ein DEA, wenn jeder Zustand für jedes Zeichen einen Übergang hat. Fehlende Übergänge führt man in einen Fangzustand, der kein Endzustand ist und den man nicht mehr verlassen kann.',
  ],
  [
    /regulär|regex/i,
    'Regulär ist eine Sprache, wenn ein endlicher Automat sie erkennt. Gleichwertig sind reguläre Ausdrücke. a^n b^n ist nicht regulär, weil ein endlicher Automat nicht beliebig weit zählen kann.',
  ],
  [
    /pump/i,
    'Pumping-Lemma: In einer regulären Sprache lässt sich jedes genügend lange Wort in xyz zerlegen, mit nicht leerem y, sodass auch x y^i z für jedes i in der Sprache liegt. Damit zeigt man, dass eine Sprache nicht regulär ist.',
  ],
  [
    /minimier|minimal/i,
    'Minimieren: Zwei Zustände eines DEA darf man zusammenlegen, wenn von beiden aus genau dieselben Restwörter akzeptiert werden. Zu jeder regulären Sprache gibt es bis auf Umbenennung genau einen minimalen DEA.',
  ],
  [/alphabet/i, 'Alphabet: die endliche Menge der Zeichen, aus denen die Wörter bestehen.'],
]

export const definitionsFor = (question: string): string[] =>
  ENTRIES.filter(([pattern]) => pattern.test(question))
    .map(([, text]) => text)
    .slice(0, 3)
