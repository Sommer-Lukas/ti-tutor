/** topics.ts — Texts of the overview page and of one page per automaton type. */

import type { AutomatonType } from '../lib/automatonTypes'
import type { Lang, Text } from './examples'

export interface Topic {
  slug: string
  /** Short name in links and exercise titles. */
  short: string
  title: string
  description: string
  heading: string
  intro: string[]
  /** Explains the drawn example. */
  example: string[]
  sections: { heading: string; paragraphs?: string[]; list?: string[] }[]
}

export const TOPICS: Record<AutomatonType, Record<Lang, Topic>> = {
  DFA: {
    de: {
      slug: 'dea-simulator',
      short: 'DEA',
      title: 'DEA-Simulator online: endliche Automaten zeichnen',
      description:
        'Deterministische endliche Automaten (DEA/DFA) im Browser zeichnen, Wörter Schritt für Schritt simulieren und mit Aufgaben üben. Kostenlos und ohne Anmeldung.',
      heading: 'DEA-Simulator: deterministische endliche Automaten',
      intro: [
        'Ein deterministischer endlicher Automat (DEA, englisch DFA) liest ein Wort Zeichen für Zeichen und steht dabei immer in genau einem Zustand. Steht er nach dem letzten Zeichen in einem Endzustand, wird das Wort akzeptiert, sonst abgelehnt.',
        'DEAs erkennen genau die regulären Sprachen. Ihr einziger Speicher ist der aktuelle Zustand, deshalb können sie nicht beliebig weit zählen.',
      ],
      example: [
        'Dieser DEA akzeptiert genau die Binärzahlen, die durch 3 teilbar sind. Jeder Zustand steht für einen Rest: q0 für Rest 0, q1 für Rest 1 und q2 für Rest 2.',
        'Wird an eine Zahl eine Ziffer angehängt, verdoppelt sich ihr Wert und die Ziffer kommt dazu. Aus Rest 2 wird mit einer 1 also 2 · 2 + 1 = 5 und damit wieder Rest 2. Das leere Wort wird ebenfalls akzeptiert, weil q0 zugleich Start- und Endzustand ist.',
      ],
      sections: [
        {
          heading: 'Formale Definition',
          paragraphs: ['Ein DEA ist ein Fünftupel A = (Q, Σ, δ, q₀, F) mit'],
          list: [
            'Q: endliche Menge der Zustände',
            'Σ: endliches Eingabealphabet',
            'δ: Q × Σ → Q, die Übergangsfunktion',
            'q₀ ∈ Q: der Startzustand',
            'F ⊆ Q: die Menge der Endzustände',
          ],
        },
        {
          heading: 'So findest du die Zustände',
          paragraphs: [
            'Frage dich, was der Automat sich vom bisher gelesenen Teil merken muss, um später richtig zu entscheiden. Jede dieser Informationen wird ein Zustand, beim Beispiel oben ist es der Rest.',
            'Prüfe danach für jeden Zustand und jedes Zeichen, wohin es geht. Häufig vergessen werden die Übergänge, die aus einem Endzustand wieder herausführen.',
          ],
        },
        {
          heading: 'Vollständig oder nicht?',
          paragraphs: [
            'In manchen Vorlesungen muss δ für jedes Paar aus Zustand und Zeichen definiert sein. Stateflow erlaubt auch fehlende Übergänge: Das Wort wird dann abgelehnt. Für einen vollständigen DEA leitest du alle fehlenden Übergänge in einen Fangzustand, der kein Endzustand ist.',
          ],
        },
      ],
    },
    en: {
      slug: 'dfa-simulator',
      short: 'DFA',
      title: 'DFA Simulator Online: Draw Finite Automata',
      description:
        'Draw deterministic finite automata (DFA) in your browser, simulate words step by step and practise with exercises. Free, no sign-up.',
      heading: 'DFA simulator: deterministic finite automata',
      intro: [
        'A deterministic finite automaton (DFA) reads a word one symbol at a time and is always in exactly one state. If it is in a final state after the last symbol, the word is accepted. Otherwise it is rejected.',
        'DFAs recognise exactly the regular languages. Their only memory is the current state, so they cannot count without a limit.',
      ],
      example: [
        'This DFA accepts exactly the binary numbers that are divisible by 3. Each state stands for a remainder: q0 for 0, q1 for 1 and q2 for 2.',
        'Appending a digit doubles the number and adds that digit. From remainder 2, reading a 1 gives 2 · 2 + 1 = 5, which is remainder 2 again. The empty word is accepted too, because q0 is both the start state and a final state.',
      ],
      sections: [
        {
          heading: 'Formal definition',
          paragraphs: ['A DFA is a 5-tuple A = (Q, Σ, δ, q₀, F) with'],
          list: [
            'Q: a finite set of states',
            'Σ: a finite input alphabet',
            'δ: Q × Σ → Q, the transition function',
            'q₀ ∈ Q: the start state',
            'F ⊆ Q: the set of final states',
          ],
        },
        {
          heading: 'How to find the states',
          paragraphs: [
            'Ask what the automaton has to remember about the part it has already read in order to decide correctly later. Each such piece of information becomes a state. In the example above, it is the remainder.',
            'Then check where every symbol leads from every state. The transitions that leave a final state again are the ones most often forgotten.',
          ],
        },
        {
          heading: 'Complete or not?',
          paragraphs: [
            'Some courses require δ to be defined for every pair of state and symbol. Stateflow also allows missing transitions, in which case the word is rejected. To get a complete DFA, send all missing transitions to a trap state that is not final.',
          ],
        },
      ],
    },
  },

  NFA: {
    de: {
      slug: 'nea-simulator',
      short: 'NEA',
      title: 'NEA-Simulator online: alle Pfade gleichzeitig sehen',
      description:
        'Nichtdeterministische endliche Automaten (NEA/NFA) im Browser zeichnen und simulieren. Alle möglichen Pfade eines Wortes sind gleichzeitig sichtbar.',
      heading: 'NEA-Simulator: nichtdeterministische endliche Automaten',
      intro: [
        'Ein nichtdeterministischer endlicher Automat (NEA, englisch NFA) darf für ein Zeichen mehrere Übergänge haben. Ein Wort wird akzeptiert, wenn mindestens einer der möglichen Abläufe es ganz liest und in einem Endzustand endet.',
        'NEAs erkennen dieselben Sprachen wie DEAs, nämlich die regulären. Sie sind oft deutlich kleiner, weil sie den richtigen Moment „raten“ dürfen.',
      ],
      example: [
        'Dieser NEA akzeptiert alle Wörter über {0, 1}, die auf 01 enden. In q0 liest er beliebig viele Zeichen. Bei jeder 0 kann er bleiben oder raten, dass jetzt die letzten beiden Zeichen beginnen, und nach q1 wechseln.',
        'Rät er zu früh, bleibt dieser Pfad stecken. Das schadet nicht, denn ein erfolgreicher Pfad genügt. In der Simulation siehst du alle Pfade nebeneinander.',
      ],
      sections: [
        {
          heading: 'Formale Definition',
          paragraphs: [
            'Ein NEA ist ein Fünftupel A = (Q, Σ, δ, I, F). Anders als beim DEA liefert die Übergangsfunktion eine Menge von Zuständen:',
          ],
          list: [
            'δ: Q × Σ → 𝒫(Q), auch die leere Menge ist erlaubt',
            'I ⊆ Q: die Startzustände. Viele Lehrbücher erlauben nur einen, Stateflow mehrere',
          ],
        },
        {
          heading: 'Vom NEA zum DEA',
          paragraphs: [
            'Mit der Potenzmengenkonstruktion wird aus jedem NEA ein DEA: Jede Menge von Zuständen, in denen der NEA gleichzeitig sein kann, wird ein Zustand des DEA. Aus n Zuständen können dabei bis zu 2ⁿ werden.',
            'Im Beispiel sind nur drei Mengen erreichbar: {q0}, {q0, q1} und {q0, q2}. Der passende DEA hat also ebenfalls drei Zustände.',
          ],
        },
        {
          heading: 'ε-Übergänge',
          paragraphs: [
            'Manche Definitionen erlauben ε-Übergänge, die kein Zeichen lesen. An der Ausdrucksstärke ändert das nichts. In Stateflow haben NEAs keine ε-Übergänge, dafür sind mehrere Startzustände möglich.',
          ],
        },
      ],
    },
    en: {
      slug: 'nfa-simulator',
      short: 'NFA',
      title: 'NFA Simulator Online: See Every Path at Once',
      description:
        'Draw and simulate nondeterministic finite automata (NFA) in your browser. All possible paths of a word are visible at the same time. Free, no sign-up.',
      heading: 'NFA simulator: nondeterministic finite automata',
      intro: [
        'A nondeterministic finite automaton (NFA) may have several transitions for the same symbol. A word is accepted if at least one of the possible runs reads all of it and ends in a final state.',
        'NFAs recognise the same languages as DFAs, namely the regular ones. They are often much smaller because they are allowed to “guess” the right moment.',
      ],
      example: [
        'This NFA accepts all words over {0, 1} that end in 01. In q0 it reads any number of symbols. At every 0 it can stay, or guess that the last two symbols start now and move to q1.',
        'If it guesses too early, that path gets stuck. This does no harm, because one successful path is enough. The simulation shows all paths side by side.',
      ],
      sections: [
        {
          heading: 'Formal definition',
          paragraphs: [
            'An NFA is a 5-tuple A = (Q, Σ, δ, I, F). Unlike in a DFA, the transition function returns a set of states:',
          ],
          list: [
            'δ: Q × Σ → 𝒫(Q), where the empty set is allowed',
            'I ⊆ Q: the start states. Many textbooks allow only one, Stateflow allows several',
          ],
        },
        {
          heading: 'From NFA to DFA',
          paragraphs: [
            'The subset construction turns every NFA into a DFA: each set of states the NFA can be in at the same time becomes one state of the DFA. This can turn n states into as many as 2ⁿ.',
            'In the example, only three sets can be reached: {q0}, {q0, q1} and {q0, q2}. The resulting DFA therefore has three states as well.',
          ],
        },
        {
          heading: 'ε-transitions',
          paragraphs: [
            'Some definitions allow ε-transitions, which read no symbol. They do not make NFAs more powerful. NFAs in Stateflow have no ε-transitions, but they can have several start states.',
          ],
        },
      ],
    },
  },

  PDA: {
    de: {
      slug: 'kellerautomat-simulator',
      short: 'Kellerautomat',
      title: 'Kellerautomat-Simulator online mit sichtbarem Stack',
      description:
        'Kellerautomaten (PDA) im Browser zeichnen und simulieren. Der Keller wird bei jedem Schritt als Stapel angezeigt. Mit Aufgaben, kostenlos und ohne Anmeldung.',
      heading: 'Kellerautomat-Simulator mit sichtbarem Stack',
      intro: [
        'Ein Kellerautomat (PDA, vom englischen „pushdown automaton“) ist ein endlicher Automat mit einem zusätzlichen Speicher, dem Keller oder Stack. Er kann nur das oberste Symbol lesen und entfernen und neue Symbole oben ablegen.',
        'Damit kann er zählen und vergleichen. Nichtdeterministische Kellerautomaten erkennen genau die kontextfreien Sprachen, zum Beispiel aⁿbⁿ, an der jeder endliche Automat scheitert.',
      ],
      example: [
        'Dieser Kellerautomat akzeptiert aⁿb²ⁿ mit n ≥ 1, also genau doppelt so viele b wie a. Für jedes a legt er zwei A auf den Keller, für jedes b nimmt er eines weg.',
        'Der Wechsel nach q1 beim ersten b sorgt dafür, dass danach kein a mehr kommen darf. Liegt am Ende nur noch das Startsymbol $ auf dem Keller, führt ein ε-Übergang in den Endzustand q2.',
      ],
      sections: [
        {
          heading: 'Schreibweise der Übergänge',
          paragraphs: ['Ein Übergang (a,A)/AAA bedeutet:'],
          list: [
            'a: dieses Zeichen wird von der Eingabe gelesen, bei ε keines',
            'A: dieses Symbol muss oben auf dem Keller liegen und wird entfernt',
            'AAA: diese Symbole kommen auf den Keller, das letzte liegt danach oben. Bei ε kommt nichts dazu',
          ],
        },
        {
          heading: 'Wann wird akzeptiert?',
          paragraphs: [
            'Es gibt zwei übliche Varianten: Akzeptieren durch Endzustand und Akzeptieren durch leeren Keller. Für nichtdeterministische Kellerautomaten sind beide gleich stark. Stateflow akzeptiert ein vollständig gelesenes Wort in beiden Fällen.',
          ],
        },
        {
          heading: 'Was die Simulation nicht macht',
          paragraphs: [
            'Passen mehrere Übergänge gleichzeitig, probiert Stateflow bei Kellerautomaten nicht alle durch, sondern folgt dem ersten passenden. Zeichne deshalb möglichst deterministische Kellerautomaten. Für alle Aufgaben hier reicht das aus.',
          ],
        },
      ],
    },
    en: {
      slug: 'pda-simulator',
      short: 'PDA',
      title: 'PDA Simulator Online with a Visible Stack',
      description:
        'Draw and simulate pushdown automata (PDA) in your browser. The stack is shown as a pile at every step. With exercises, free and without sign-up.',
      heading: 'Pushdown automaton (PDA) simulator with a visible stack',
      intro: [
        'A pushdown automaton (PDA) is a finite automaton with extra memory, the stack. It can only read and remove the top symbol, and place new symbols on top.',
        'This lets it count and compare. Nondeterministic pushdown automata recognise exactly the context-free languages, for example aⁿbⁿ, which no finite automaton can handle.',
      ],
      example: [
        'This PDA accepts aⁿb²ⁿ with n ≥ 1, which means exactly twice as many b as a. For every a it pushes two A onto the stack, and for every b it removes one.',
        'Moving to q1 at the first b makes sure that no a can follow. When only the start symbol $ is left on the stack, an ε-transition leads to the final state q2.',
      ],
      sections: [
        {
          heading: 'How transitions are written',
          paragraphs: ['A transition (a,A)/AAA means:'],
          list: [
            'a: this symbol is read from the input, or none for ε',
            'A: this symbol must be on top of the stack and is removed',
            'AAA: these symbols are pushed, and the last one ends up on top. With ε nothing is pushed',
          ],
        },
        {
          heading: 'When is a word accepted?',
          paragraphs: [
            'There are two common variants: acceptance by final state and acceptance by empty stack. For nondeterministic PDAs both are equally powerful. Stateflow accepts a word that has been read completely in either case.',
          ],
        },
        {
          heading: 'What the simulation does not do',
          paragraphs: [
            'If several transitions fit at the same time, Stateflow does not try all of them for PDAs. It follows the first one that fits. Try to draw deterministic PDAs, which is enough for all exercises here.',
          ],
        },
      ],
    },
  },

  TM: {
    de: {
      slug: 'turingmaschine-simulator',
      short: 'Turingmaschine',
      title: 'Turingmaschine-Simulator online mit Bandverlauf',
      description:
        'Turingmaschinen im Browser zeichnen und Schritt für Schritt ausführen. Band, Kopfposition und alle bisherigen Schritte sind sichtbar. Kostenlos, mit Aufgaben.',
      heading: 'Turingmaschine-Simulator mit Bandverlauf',
      intro: [
        'Eine Turingmaschine liest und beschreibt ein unbegrenztes Band. Ihr Kopf steht immer auf einem Feld. Das gelesene Zeichen und der aktuelle Zustand bestimmen, was als Nächstes passiert.',
        'Nach der Church-Turing-These kann sie alles berechnen, was sich überhaupt mit einem Algorithmus berechnen lässt. Deshalb ist sie das Standardmodell für Fragen der Berechenbarkeit und Komplexität.',
      ],
      example: [
        'Diese Turingmaschine vertauscht auf dem Band jede 0 mit einer 1 und umgekehrt. In q0 liest sie ein Zeichen und überschreibt es. In q1 oder q2 geht sie ein Feld nach rechts und kehrt nach q0 zurück.',
        'Trifft sie auf ein leeres Feld (□), ist das Wort zu Ende. Sie geht einen Schritt zurück und hält im Endzustand q3.',
      ],
      sections: [
        {
          heading: 'Schreibweise der Übergänge',
          paragraphs: ['In Stateflow schreibt ein Übergang entweder ein Zeichen oder er bewegt den Kopf:'],
          list: [
            '0/1: liest 0 und schreibt 1, der Kopf bleibt stehen',
            '1/R: liest 1 und geht ein Feld nach rechts',
            '□/L: liest ein leeres Feld und geht ein Feld nach links',
          ],
        },
        {
          heading: 'Unterschied zur Vorlesung',
          paragraphs: [
            'Oft schreibt und bewegt eine Turingmaschine in einem einzigen Schritt, etwa mit δ(q0, 0) = (q0, 1, R). Beide Varianten können dasselbe berechnen. Für das Umrechnen brauchst du nur einen Zwischenzustand: erst schreiben, dann bewegen.',
          ],
        },
        {
          heading: 'Tipps für den Entwurf',
          list: [
            'Gib jedem Zustand genau eine Aufgabe, zum Beispiel „nach rechts bis zum Ende laufen“.',
            'Markiere erledigte Zeichen mit einem Hilfszeichen wie X, statt sie dir in Zuständen zu merken.',
            'Teste zuerst das kürzeste mögliche Wort. Dort zeigen sich Fehler am Rand des Wortes.',
          ],
        },
      ],
    },
    en: {
      slug: 'turing-machine-simulator',
      short: 'Turing machine',
      title: 'Turing Machine Simulator Online with Tape History',
      description:
        'Draw Turing machines in your browser and run them step by step. Tape, head position and all previous steps stay visible. Free, with exercises.',
      heading: 'Turing machine simulator with tape history',
      intro: [
        'A Turing machine reads and writes an unlimited tape. Its head is always on one cell. The symbol it reads and the current state decide what happens next.',
        'According to the Church-Turing thesis, it can compute everything that can be computed by an algorithm at all. This makes it the standard model for questions of computability and complexity.',
      ],
      example: [
        'This Turing machine swaps every 0 on the tape for a 1 and the other way round. In q0 it reads a symbol and overwrites it. In q1 or q2 it moves one cell to the right and returns to q0.',
        'When it reaches a blank cell (□), the word is finished. It takes one step back and halts in the final state q3.',
      ],
      sections: [
        {
          heading: 'How transitions are written',
          paragraphs: ['In Stateflow a transition either writes a symbol or moves the head:'],
          list: [
            '0/1: reads 0 and writes 1, the head stays where it is',
            '1/R: reads 1 and moves one cell to the right',
            '□/L: reads a blank cell and moves one cell to the left',
          ],
        },
        {
          heading: 'Difference from most courses',
          paragraphs: [
            'Turing machines often write and move in a single step, for example δ(q0, 0) = (q0, 1, R). Both variants can compute the same things. To convert one, you only need an extra state in between: write first, then move.',
          ],
        },
        {
          heading: 'Design tips',
          list: [
            'Give every state exactly one job, such as “move right until the end”.',
            'Mark finished symbols with a helper symbol like X instead of remembering them in states.',
            'Test the shortest possible word first. That is where mistakes at the edge of the word show up.',
          ],
        },
      ],
    },
  },
}

export const HUB: Record<Lang, { slug: string; title: string; description: string; heading: string; intro: string[] }> = {
  de: {
    slug: 'automaten',
    title: 'Automatentheorie online üben: DEA, NEA, PDA und TM',
    description:
      'Automaten zeichnen, simulieren und testen: endliche Automaten, Kellerautomaten und Turingmaschinen im Browser. Mit Erklärungen und 37 Aufgaben, kostenlos.',
    heading: 'Automatentheorie im Browser üben',
    intro: [
      'Stateflow ist ein kostenloser Editor für endliche Automaten, Kellerautomaten und Turingmaschinen. Du zeichnest einen Automaten, legst Testwörter fest und siehst jeden Schritt der Berechnung. Eine Anmeldung ist nicht nötig, und deine Automaten bleiben in deinem Browser.',
    ],
  },
  en: {
    slug: 'en',
    title: 'Automata Simulator Online: DFA, NFA, PDA and TM',
    description:
      'Draw, simulate and test finite automata, pushdown automata and Turing machines in your browser. With explanations and 37 exercises, free and without sign-up.',
    heading: 'Automata simulator for DFA, NFA, PDA and Turing machines',
    intro: [
      'Stateflow is a free editor for finite automata, pushdown automata and Turing machines. You draw an automaton, choose test words and see every step of the computation. There is no sign-up, and your automata stay in your browser.',
      'The explanations and exercises here are in English. The editor itself is currently in German, so these pages name the buttons you need.',
    ],
  },
}

export const EXERCISE_LIST: Record<Lang, { slug: string; title: string; description: string; heading: string; intro: Text[Lang] }> = {
  de: {
    slug: 'aufgaben',
    title: 'Automatentheorie: 37 Aufgaben mit automatischer Prüfung',
    description:
      'Übungsaufgaben zu DEA, NEA, Kellerautomaten und Turingmaschinen. Automat im Browser zeichnen und mit Testwörtern sofort prüfen lassen.',
    heading: 'Aufgaben zur Automatentheorie',
    intro:
      'Zeichne den gesuchten Automaten im Editor und lass ihn mit vorbereiteten Testwörtern prüfen. Zu jeder Aufgabe gibt es einen Ansatz, aber nicht die fertige Lösung.',
  },
  en: {
    slug: 'en/exercises',
    title: 'Automata Theory: 37 Exercises with Automatic Checks',
    description:
      'Practice exercises for DFA, NFA, pushdown automata and Turing machines. Draw the automaton in your browser and check it with test words right away.',
    heading: 'Automata theory exercises',
    intro:
      'Draw the automaton in the editor and check it with prepared test words. Every exercise comes with an approach, but not with the finished solution.',
  },
}
