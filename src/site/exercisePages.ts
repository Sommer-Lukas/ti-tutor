/**
 * exercisePages.ts — What the exercise pages add to the catalogue in
 * src/lib/exercises.ts: addresses, English versions and an approach.
 */

import type { Lang } from './examples'

interface PageText {
  slug: string
  /** Leads towards the solution without giving it away. */
  approach: string
}

export const EXERCISE_PAGES: Record<string, Record<Lang, PageText> & { en: { title: string; task: string } }> = {
  'dfa-01': {
    de: {
      slug: 'dea-endet-auf-ab',
      approach:
        'Der Automat muss sich nur merken, wie viel von „ab“ am Ende des bisher Gelesenen steht: nichts, ein a oder das ganze „ab“. Das ergibt drei Zustände. Überlege besonders, was nach „ab“ passiert, denn das Wort kann noch weitergehen.',
    },
    en: {
      slug: 'dfa-ends-in-ab',
      title: 'Words ending in "ab"',
      task: 'Create a DFA over the alphabet {a, b} that accepts exactly the words ending in "ab".',
      approach:
        'The automaton only has to remember how much of “ab” is at the end of what it has read: nothing, an a, or all of “ab”. That makes three states. Pay attention to what happens after “ab”, because the word may continue.',
    },
  },
  'dfa-02': {
    de: {
      slug: 'dea-teilwort-xxyzx',
      approach:
        'Jeder Zustand steht für die Anzahl der bereits passenden Zeichen von XXYZX, also 0 bis 5. Bei einem falschen Zeichen geht es nicht immer zurück zum Anfang: Nach „XX“ und einem weiteren X stehen immer noch zwei passende X am Ende. Ist das Teilwort gefunden, bleibt der Automat im Endzustand.',
    },
    en: {
      slug: 'dfa-contains-xxyzx',
      title: 'Contains the substring "XXYZX"',
      task: 'Given the alphabet {X, Y, Z}, construct a DFA that accepts exactly the words containing "XXYZX" as a substring.',
      approach:
        'Each state stands for the number of symbols of XXYZX matched so far, from 0 to 5. A wrong symbol does not always lead back to the beginning: after “XX”, another X still leaves two matching X at the end. Once the substring has been found, the automaton stays in the final state.',
    },
  },
  'dfa-03': {
    de: {
      slug: 'dea-dreimal-gleiches-zeichen',
      approach:
        'Merke dir das letzte Zeichen und wie oft es gerade hintereinander kam. Wechselt das Zeichen, beginnt die Zählung bei 1 und nicht bei 0. Nach drei gleichen Zeichen ist die Bedingung für immer erfüllt.',
    },
    en: {
      slug: 'dfa-three-equal-symbols-in-a-row',
      title: 'Three equal symbols in a row',
      task: 'Let L be the language of all words over {a, b} that contain the same symbol at least three times in a row, so "aaa" or "bbb" as a substring. Construct a DFA for L.',
      approach:
        'Remember the last symbol and how many times in a row it has just occurred. When the symbol changes, the count restarts at 1, not at 0. After three equal symbols the condition holds forever.',
    },
  },
  'dfa-04': {
    de: {
      slug: 'dea-anzahl-a-ungleich-3',
      approach:
        'Zähle die a: 0, 1, 2, 3 und „mehr als 3“. Weiter musst du nicht zählen, denn ab dem vierten a ändert sich nichts mehr. Jedes b lässt die Zählung unverändert. Fast alle Zustände sind hier Endzustände, auch der Startzustand.',
    },
    en: {
      slug: 'dfa-number-of-a-not-3',
      title: 'Number of a is not 3',
      task: 'Given X = {a, b}, construct a DFA for L = { w ∈ X* | |w|a ≠ 3 }, the words in which the number of a is not exactly 3.',
      approach:
        'Count the a: 0, 1, 2, 3 and “more than 3”. You do not have to count any further, because nothing changes after the fourth a. A b never changes the count. Almost all states are final here, including the start state.',
    },
  },
  'dfa-05': {
    de: {
      slug: 'dea-genau-zwei-a-und-ein-b',
      approach:
        'Hier werden zwei Dinge gleichzeitig gezählt. Ordne die Zustände als Raster an: waagerecht die Anzahl der a (0 bis 2), senkrecht die Anzahl der b (0 oder 1). Ein a geht nach rechts, ein b nach unten. Wer das Raster verlässt, kann nicht mehr akzeptiert werden.',
    },
    en: {
      slug: 'dfa-exactly-two-a-and-one-b',
      title: 'Exactly two a and one b',
      task: 'Given X = {a, b}, construct a DFA for L = { w ∈ X* | |w|a = 2 ∧ |w|b = 1 }.',
      approach:
        'Two things are counted at the same time. Arrange the states as a grid: the number of a (0 to 2) from left to right, the number of b (0 or 1) from top to bottom. An a moves right, a b moves down. A word that leaves the grid can no longer be accepted.',
    },
  },
  'dfa-06': {
    de: {
      slug: 'dea-ab-hoch-n-aabb-hoch-m',
      approach:
        'Nach dem ersten „ab“ ist beim nächsten a noch offen, ob ein weiterer ab-Block oder der erste aabb-Block beginnt. Erst das Zeichen danach entscheidet: b bedeutet „ab“, a bedeutet „aabb“. Nach dem ersten „aabb“ darf kein einzelner ab-Block mehr folgen.',
    },
    en: {
      slug: 'dfa-ab-n-aabb-m',
      title: 'Words of the form (ab)^n(aabb)^m',
      task: 'Given X = {a, b}, construct a DFA for L = { w ∈ X* | w = (ab)^n(aabb)^m with n, m ∈ ℕ }. This means at least one "ab" block followed by at least one "aabb" block.',
      approach:
        'After the first “ab”, the next a may start another ab block or the first aabb block. Only the symbol after it decides: b means “ab”, a means “aabb”. After the first “aabb”, no single ab block may follow.',
    },
  },
  'dfa-07': {
    de: {
      slug: 'dea-vereinigung-abn-bam',
      approach:
        'Das erste Zeichen entscheidet, welcher Teil der Vereinigung gemeint ist. Ab dort laufen zwei getrennte Zweige, die sich nie wieder treffen. Jeder Zweig zählt bis 2 und bleibt dann mit einer Schleife im Endzustand.',
    },
    en: {
      slug: 'dfa-union-abn-bam',
      title: 'Union: ab^n or ba^m (n, m ≥ 2)',
      task: 'Given X = {a, b}, construct a DFA for L = {ab^n | n ≥ 2} ∪ {ba^m | m ≥ 2}.',
      approach:
        'The first symbol decides which part of the union is meant. From there, two separate branches run that never meet again. Each branch counts to 2 and then stays in its final state with a loop.',
    },
  },
  'dfa-08': {
    de: {
      slug: 'dea-zwei-nullen-zwischen-einsen',
      approach:
        'Entscheidend ist, wie viele Nullen seit der letzten 1 kamen: keine, eine oder mindestens zwei. „Noch keine 1 gelesen“ verhält sich genauso wie „mindestens zwei Nullen“ und braucht keinen eigenen Zustand. Kommt eine 1 zu früh, ist das Wort verloren.',
    },
    en: {
      slug: 'dfa-two-zeros-between-ones',
      title: 'At least two zeros between ones',
      task: 'Construct a DFA over {0, 1} that accepts exactly the words with at least two zeros between any two ones.',
      approach:
        'What matters is how many zeros have come since the last 1: none, one, or at least two. “No 1 read yet” behaves exactly like “at least two zeros” and needs no state of its own. If a 1 comes too early, the word is lost.',
    },
  },
  'nfa-01': {
    de: {
      slug: 'nea-vorletztes-zeichen-1',
      approach:
        'Der NEA rät bei jeder 1, dass sie das vorletzte Zeichen ist, und muss danach genau ein Zeichen lesen. Drei Zustände genügen. Ein DEA bräuchte vier, weil er sich die letzten beiden Zeichen merken muss.',
    },
    en: {
      slug: 'nfa-second-to-last-symbol-1',
      title: 'Second-to-last symbol is 1',
      task: 'Create an NFA over the alphabet {0, 1} that accepts exactly the words of length ≥ 2 whose second-to-last symbol is a 1.',
      approach:
        'At every 1, the NFA guesses that it is the second-to-last symbol and then has to read exactly one more. Three states are enough. A DFA would need four, because it has to remember the last two symbols.',
    },
  },
  'nfa-02': {
    de: {
      slug: 'nea-teilwort-xxyzx',
      approach:
        'Der Startzustand liest beliebig viele Zeichen und rät, wann XXYZX beginnt. Danach folgt eine einfache Kette ohne Rücksprünge. Vergleiche das mit der DEA-Aufgabe zum selben Teilwort: Die schwierigen Pfeile zurück fallen hier weg.',
    },
    en: {
      slug: 'nfa-contains-xxyzx',
      title: 'Contains the substring "XXYZX"',
      task: 'Given the alphabet {X, Y, Z}, construct an NFA that accepts all words containing XXYZX as a substring.',
      approach:
        'The start state reads any number of symbols and guesses when XXYZX begins. A simple chain without any arrows back follows. Compare this with the DFA exercise for the same substring: the difficult arrows back are not needed here.',
    },
  },
  'nfa-03': {
    de: {
      slug: 'nea-beginnt-mit-ab-oder-endet-mit-ba',
      approach:
        'Baue zwei kleine Automaten nebeneinander, einen für „beginnt mit ab“ und einen für „endet mit ba“. Stateflow erlaubt mehrere Startzustände, deshalb kannst du beide unverändert in dieselbe Zeichnung setzen. Ein Wort, das beides erfüllt, wird einfach auf zwei Wegen akzeptiert.',
    },
    en: {
      slug: 'nfa-starts-with-ab-or-ends-with-ba',
      title: 'Starts with "ab" or ends with "ba"',
      task: 'Construct an NFA over {a, b} that accepts exactly the words that start with "ab" or end with "ba" (or both).',
      approach:
        'Build two small automata side by side, one for “starts with ab” and one for “ends with ba”. Stateflow allows several start states, so you can put both into the same drawing unchanged. A word that satisfies both is simply accepted in two ways.',
    },
  },
  'nfa-04': {
    de: {
      slug: 'nea-xn-ym-xk-modulo-3',
      approach:
        'Der Automat besteht aus drei Abschnitten: erst x, dann y, dann ein Kreis aus drei Zuständen für die hinteren x. Weil k = 0 erlaubt ist, muss schon der Zustand nach den y ein Endzustand sein. Achte darauf, dass aus dem Kreis kein y mehr herausführt.',
    },
    en: {
      slug: 'nfa-xn-ym-xk-modulo-3',
      title: 'Language xⁿyᵐxᵏ with k mod 3 = 0',
      task: 'Construct an NFA for L = {xⁿ yᵐ xᵏ | n, m ∈ ℕ, k ∈ ℕ₀ ∧ k mod 3 ≡ 0}. That is at least one x, then at least one y, then a number of x divisible by 3, where 0 is allowed.',
      approach:
        'The automaton has three parts: first x, then y, then a cycle of three states for the trailing x. Since k = 0 is allowed, the state after the y must already be final. Make sure that no y leads out of the cycle.',
    },
  },
  'nfa-05': {
    de: {
      slug: 'nea-drittletztes-zeichen-a',
      approach:
        'Wie beim vorletzten Zeichen rät der NEA bei einem a, dass es das gesuchte ist, und liest danach genau zwei beliebige Zeichen. Das braucht vier Zustände. Der kleinste DEA hat hier schon acht, für jedes weitere Zeichen verdoppelt sich die Zahl.',
    },
    en: {
      slug: 'nfa-third-to-last-symbol-a',
      title: 'Third-to-last symbol is "a"',
      task: 'Create an NFA over {a, b} that accepts exactly the words of length ≥ 3 whose third-to-last symbol is an "a".',
      approach:
        'At an a, the NFA guesses that it is the one in question and then reads exactly two arbitrary symbols. This takes four states. The smallest DFA already has eight, and the number doubles with every further position.',
    },
  },
  'nfa-06': {
    de: {
      slug: 'nea-aa-oder-bb-nicht-beides',
      approach:
        'Zerlege die Sprache in zwei Fälle: „enthält aa, aber kein bb“ und „enthält bb, aber kein aa“. Jeder Fall bekommt einen eigenen Teilautomaten mit eigenem Startzustand. Darin merkst du dir das letzte Zeichen und ob das erlaubte Paar schon vorkam. Für das verbotene Paar gibt es keinen Übergang.',
    },
    en: {
      slug: 'nfa-aa-or-bb-not-both',
      title: 'Contains "aa" or "bb", but not both',
      task: 'Construct an NFA over {a, b} that accepts the words containing either "aa" or "bb" as a substring, but not both.',
      approach:
        'Split the language into two cases: “contains aa but no bb” and “contains bb but no aa”. Each case gets its own part with its own start state. In it, remember the last symbol and whether the allowed pair has occurred. There is simply no transition for the forbidden pair.',
    },
  },
  'nfa-07': {
    de: {
      slug: 'nea-palindrome-bis-laenge-5',
      approach:
        'Die Menge aller Palindrome ist nicht regulär. Mit der Schranke 5 gibt es aber nur endlich viele, und jede endliche Sprache ist regulär. Merke dir höchstens die ersten zwei Zeichen, rate die Mitte und prüfe dann rückwärts. Auch das leere Wort ist ein Palindrom.',
    },
    en: {
      slug: 'nfa-palindromes-up-to-length-5',
      title: 'Palindromes of length ≤ 5',
      task: 'Create an NFA over {a, b} that accepts all palindromes (the same forwards and backwards) of length ≤ 5.',
      approach:
        'The set of all palindromes is not regular. With the limit of 5 there are only finitely many, though, and every finite language is regular. Remember at most the first two symbols, guess the middle and then check in reverse. The empty word is a palindrome too.',
    },
  },
  'nfa-08': {
    de: {
      slug: 'nea-gleicher-anfang-und-ende',
      approach:
        'Es gibt nur vier mögliche Blöcke: aa, ab, ba und bb. Lege für jeden einen Zweig an: Block lesen, beliebig viele Zeichen überspringen, denselben Block noch einmal lesen. Der Nichtdeterminismus rät, wann der letzte Block beginnt. Die Länge ≥ 4 ergibt sich dabei von selbst.',
    },
    en: {
      slug: 'nfa-same-prefix-and-suffix',
      title: 'Same prefix and suffix of length 2',
      task: 'Construct an NFA over {a, b} that accepts words that begin and end with the same block of two symbols (length ≥ 4).',
      approach:
        'There are only four possible blocks: aa, ab, ba and bb. Create one branch for each: read the block, skip any number of symbols, read the same block again. Nondeterminism guesses when the last block begins. The length ≥ 4 follows automatically.',
    },
  },
  'nfa-09': {
    de: {
      slug: 'nea-anbn-als-teilwort',
      approach:
        'Diese Aufgabe sieht schwerer aus, als sie ist. Die Sprache aⁿbⁿ selbst ist nicht regulär, hier genügt sie aber als Teilwort. Jedes aⁿbⁿ mit n ≥ 1 enthält in der Mitte „ab“, und „ab“ ist selbst schon so ein Wort. Gesucht sind also einfach alle Wörter, die „ab“ enthalten.',
    },
    en: {
      slug: 'nfa-anbn-as-substring',
      title: 'Words containing aⁿbⁿ (n ≥ 1)',
      task: 'Create an NFA over {a, b} that accepts words containing the structure aⁿbⁿ (n ≥ 1) somewhere as a substring.',
      approach:
        'This exercise looks harder than it is. The language aⁿbⁿ itself is not regular, but here it only has to occur as a substring. Every aⁿbⁿ with n ≥ 1 has “ab” in the middle, and “ab” is such a word itself. So you are simply looking for all words containing “ab”.',
    },
  },
  'pda-01': {
    de: {
      slug: 'kellerautomat-anbn',
      approach:
        'Das Standardbeispiel für eine kontextfreie Sprache, die nicht regulär ist. Lege für jedes a ein Symbol auf den Keller und nimm für jedes b eines weg. Wechsle beim ersten b den Zustand, damit danach kein a mehr gelesen werden kann. Akzeptiert wird, wenn am Ende nur noch das Startsymbol übrig ist.',
    },
    en: {
      slug: 'pda-anbn',
      title: 'Language {aⁿbⁿ | n ≥ 1}',
      task: 'Create a PDA that accepts L = {aⁿbⁿ | n ≥ 1}, a number of a followed by the same number of b.',
      approach:
        'This is the standard example of a context-free language that is not regular. Push one symbol for every a and pop one for every b. Change the state at the first b, so that no a can be read afterwards. Accept when only the start symbol is left.',
    },
  },
  'pda-02': {
    de: {
      slug: 'kellerautomat-mindestens-so-viele-b-wie-a',
      approach:
        'Beginne wie bei aⁿbⁿ. Neu ist, dass nach dem letzten passenden b noch weitere kommen dürfen: Liegt nur noch das Startsymbol auf dem Keller, liest der Automat b, ohne etwas zu entfernen. Bleiben am Ende Symbole für a übrig, waren es zu wenige b.',
    },
    en: {
      slug: 'pda-at-least-as-many-b-as-a',
      title: 'At least as many b as a',
      task: 'Create a PDA for L = {aⁿbᵐ | n, m ∈ ℕ, n ≤ m}, with at least one a, at least one b, and at least as many b as a.',
      approach:
        'Start as for aⁿbⁿ. What is new is that more b may follow after the last matching one: when only the start symbol is on the stack, the automaton reads b without removing anything. If symbols for a are left at the end, there were too few b.',
    },
  },
  'pda-03': {
    de: {
      slug: 'kellerautomat-palindrom-mit-mittelmarker',
      approach:
        'Der Keller gibt Symbole in umgekehrter Reihenfolge zurück, genau das braucht ein Spiegelwort. Lege vor dem c jedes Zeichen ab. Das c wechselt nur den Zustand. Danach muss jedes gelesene Zeichen mit dem obersten Kellersymbol übereinstimmen. Ohne den Marker müsste der Automat die Mitte raten.',
    },
    en: {
      slug: 'pda-palindrome-with-centre-marker',
      title: 'Palindrome with a centre marker',
      task: 'Create a PDA for L = {wcwᴿ | w ∈ {a,b}*}, where wᴿ is the reversal of w and c marks the centre.',
      approach:
        'The stack returns symbols in reverse order, which is exactly what a mirrored word needs. Push every symbol before the c. The c only changes the state. After that, every symbol read must match the top of the stack. Without the marker, the automaton would have to guess the centre.',
    },
  },
  'pda-04': {
    de: {
      slug: 'kellerautomat-anbn-cmdm',
      approach:
        'Zwei unabhängige Zählungen nacheinander können denselben Keller benutzen. Wichtig ist der Übergang dazwischen: Das erste c darf nur gelesen werden, wenn wieder das Startsymbol oben liegt, also alle a ihr b gefunden haben.',
    },
    en: {
      slug: 'pda-anbn-cmdm',
      title: 'Language {aⁿbⁿcᵐdᵐ | n, m ∈ ℕ}',
      task: 'Construct a PDA for L = {aⁿbⁿcᵐdᵐ | n, m ∈ ℕ}. These are two independent counts: first aⁿbⁿ, then cᵐdᵐ.',
      approach:
        'Two independent counts in a row can use the same stack. The step in between matters: the first c may only be read when the start symbol is on top again, so every a has found its b.',
    },
  },
  'pda-05': {
    de: {
      slug: 'kellerautomat-doppelt-so-viele-a',
      approach:
        'Zwei Zustände wechseln sich beim Lesen der a ab, und nur bei jedem zweiten a kommt ein Symbol auf den Keller. Damit entspricht jedes Symbol genau einem b. Bei einer ungeraden Anzahl von a gibt es keinen Übergang zu den b.',
    },
    en: {
      slug: 'pda-twice-as-many-a',
      title: 'Language {a²ⁿbⁿ | n ∈ ℕ}',
      task: 'Construct a PDA for L = {a²ⁿbⁿ | n ∈ ℕ}, with twice as many a as b and at least one b.',
      approach:
        'Two states take turns while reading the a, and only every second a pushes a symbol. Each symbol then corresponds to exactly one b. With an odd number of a, there is no transition to the b.',
    },
  },
  'pda-06': {
    de: {
      slug: 'kellerautomat-mehr-a-als-b',
      approach:
        'Lege für jedes a ein Symbol ab und nimm für jedes b eines weg. Am Ende muss noch mindestens ein Symbol über dem Startsymbol liegen. Prüfe das mit einem ε-Übergang, der genau dieses Symbol oben erwartet. Auch Wörter ganz ohne b gehören zur Sprache.',
    },
    en: {
      slug: 'pda-more-a-than-b',
      title: 'Language {aᵐbⁿ | m > n, m ∈ ℕ, n ∈ ℕ₀}',
      task: 'Construct a PDA for L = {aᵐbⁿ | m ∈ ℕ, n ∈ ℕ₀, m > n}, with more a than b. There is at least one a, and the b may be missing.',
      approach:
        'Push one symbol for every a and pop one for every b. At the end, at least one symbol must be left above the start symbol. Check this with an ε-transition that expects exactly this symbol on top. Words without any b belong to the language too.',
    },
  },
  'pda-07': {
    de: {
      slug: 'kellerautomat-anbmcmdn',
      approach:
        'Diese Verschachtelung passt genau zum Keller: Was zuletzt abgelegt wurde, kommt zuerst wieder heraus. Lege A für jedes a ab und darüber B für jedes b. Die c räumen die B weg, danach liegen die A für die d frei. Zwei verschiedene Symbole verhindern Verwechslungen.',
    },
    en: {
      slug: 'pda-anbmcmdn',
      title: 'Language {aⁿbᵐcᵐdⁿ | n, m ∈ ℕ}',
      task: 'Construct a PDA for L = {aⁿbᵐcᵐdⁿ | n, m ∈ ℕ}. The structure is nested, with n outside and m inside.',
      approach:
        'This nesting fits a stack perfectly: what was pushed last comes out first. Push A for every a, and B for every b on top of them. The c remove the B, which uncovers the A for the d. Two different symbols prevent mix-ups.',
    },
  },
  'pda-08': {
    de: {
      slug: 'kellerautomat-anbman',
      approach:
        'Die a vor und nach den b sehen gleich aus, haben aber verschiedene Aufgaben. Der Zustand unterscheidet sie: Vor dem ersten b wird abgelegt, danach entfernt. Die b selbst ändern den Keller nicht, mindestens eines muss aber kommen.',
    },
    en: {
      slug: 'pda-anbman',
      title: 'Language {aⁿbᵐaⁿ | n, m ∈ ℕ}',
      task: 'Construct a PDA for L = {aⁿbᵐaⁿ | n, m ∈ ℕ}, with the same number of a before and after any positive number of b.',
      approach:
        'The a before and after the b look the same but have different jobs. The state tells them apart: push before the first b, pop afterwards. The b do not change the stack, but there must be at least one.',
    },
  },
  'pda-09': {
    de: {
      slug: 'kellerautomat-summe-a-und-b-gleich-c',
      approach:
        'Für die Summe ist es egal, ob ein Symbol von einem a oder einem b stammt. Du kannst also für beide dasselbe Kellersymbol verwenden. Die Reihenfolge a, dann b, dann c sicherst du über Zustände. Weil m = 0 erlaubt ist, darf das Wort direkt mit b beginnen.',
    },
    en: {
      slug: 'pda-sum-of-a-and-b-equals-c',
      title: 'Language {aᵐbⁿcⁱ | m + n = i}',
      task: 'Construct a PDA for L = {aᵐbⁿcⁱ | m ∈ ℕ₀, n, i ∈ ℕ, m + n = i}. The number of c must equal the number of a and b together.',
      approach:
        'For the sum it does not matter whether a symbol came from an a or a b, so you can use the same stack symbol for both. States enforce the order a, then b, then c. Since m = 0 is allowed, the word may start with b.',
    },
  },
  'pda-10': {
    de: {
      slug: 'kellerautomat-a-gleich-summe-b-und-c',
      approach:
        'Das Gegenstück zur vorigen Aufgabe: Jetzt legen nur die a Symbole ab, während b und c beide jeweils eines entfernen. Mindestens ein b ist Pflicht, die c dürfen fehlen. Deshalb muss schon nach den b akzeptiert werden können, sobald nur noch das Startsymbol übrig ist.',
    },
    en: {
      slug: 'pda-a-equals-sum-of-b-and-c',
      title: 'Language {aⁿbⁱcʲ | n = i + j}',
      task: 'Construct a PDA for L = {aⁿbⁱcʲ | i, n ∈ ℕ, j ∈ ℕ₀, n = i + j}. The number of a must equal the number of b and c together.',
      approach:
        'The counterpart of the previous exercise: now only the a push symbols, while b and c each pop one. At least one b is required, and the c may be missing. It must therefore be possible to accept right after the b, as soon as only the start symbol is left.',
    },
  },
  'pda-11': {
    de: {
      slug: 'kellerautomat-a2mbncndm',
      approach:
        'Hier treffen sich zwei bekannte Ideen: Bei den a kommt nur für jedes zweite ein Symbol auf den Keller, und b und c bilden eine innere Zählung über den a-Symbolen. Löse am besten zuerst {a²ⁿbⁿ} und {aⁿbᵐcᵐdⁿ} und setze beide zusammen.',
    },
    en: {
      slug: 'pda-a2mbncndm',
      title: 'Language {a²ᵐbⁿcⁿdᵐ | m, n ∈ ℕ}',
      task: 'Construct a PDA for L = {a²ᵐbⁿcⁿdᵐ | m, n ∈ ℕ}. It is nested, and the a are counted in pairs.',
      approach:
        'Two familiar ideas meet here: only every second a pushes a symbol, and b and c form an inner count on top of the symbols for a. It helps to solve {a²ⁿbⁿ} and {aⁿbᵐcᵐdⁿ} first and then combine them.',
    },
  },
  'tm-01': {
    de: {
      slug: 'turingmaschine-unaeres-inkrement',
      approach:
        'Die Maschine muss nichts rechnen, sondern nur das Ende der Zahl finden. Laufe nach rechts, solange I gelesen wird, und schreibe in das erste leere Feld ein weiteres I. Der Kopf steht danach schon richtig am Ende.',
    },
    en: {
      slug: 'turing-machine-unary-increment',
      title: 'Unary increment',
      task: 'Create a Turing machine that increases a number in unary notation by 1. In this notation 0 = I, 1 = II, 2 = III and so on.',
      approach:
        'The machine does not have to calculate anything, it only has to find the end of the number. Move right as long as you read I, and write another I into the first blank cell. The head is then already at the end, where it should be.',
    },
  },
  'tm-02': {
    de: {
      slug: 'turingmaschine-a-durch-b-ersetzen',
      approach:
        'Das Ergebnis ist ein Zeichen länger als die Eingabe. Das $ kommt auf das zweite Feld und überschreibt dort eventuell ein a. Dieses a fehlt dann und muss am Ende als zusätzliches b angehängt werden. Bei der Eingabe „a“ ist das zweite Feld leer, dort wird nichts angehängt.',
    },
    en: {
      slug: 'turing-machine-replace-a-with-b',
      title: 'Transformation aⁿ → b$b^(n-1)',
      task: 'Create a Turing machine that transforms a sequence of a: aⁿ → b$b^(n-1).',
      approach:
        'The result is one symbol longer than the input. The $ goes into the second cell and may overwrite an a there. That a is then missing and has to be appended as an extra b at the end. For the input “a” the second cell is blank, so nothing is appended.',
    },
  },
  'tm-03': {
    de: {
      slug: 'turingmaschine-wortlaenge-unaer',
      approach:
        'Ersetze auf dem Weg nach rechts jedes c und jedes d durch I. Weil die 0 schon als ein I dargestellt wird, fehlt am Ende noch ein weiteres I. Danach läuft der Kopf nach links bis zum leeren Feld vor dem Wort und geht einen Schritt nach rechts.',
    },
    en: {
      slug: 'turing-machine-word-length-unary',
      title: 'Word length in unary',
      task: 'Create a Turing machine for x ∈ {c, d}* that computes the length |x| in unary notation. At the end, only the number is on the tape, written with I, and the head is at the beginning. In this notation 0 = I, 1 = II, 2 = III.',
      approach:
        'On the way to the right, replace every c and every d with I. Since 0 is already written as one I, another I is needed at the end. The head then moves left to the blank cell before the word and takes one step to the right.',
    },
  },
  'tm-04': {
    de: {
      slug: 'turingmaschine-beginnt-mit-c-endet-mit-d',
      approach:
        'Prüfe zuerst das erste Zeichen. Laufe dann bis zum ersten leeren Feld, gehe einen Schritt zurück und prüfe das letzte. Für ein falsches Zeichen legst du keinen Übergang an, dann bleibt die Maschine stehen und lehnt ab.',
    },
    en: {
      slug: 'turing-machine-starts-with-c-ends-with-d',
      title: 'Accept: starts with c, ends with d',
      task: 'Create a Turing machine for L = {x ∈ {c, d}* | x starts with c and ends with d}. It should accept if the word has this property.',
      approach:
        'Check the first symbol. Then move to the first blank cell, take one step back and check the last symbol. For a wrong symbol, do not add a transition: the machine then stops and rejects.',
    },
  },
  'tm-05': {
    de: {
      slug: 'turingmaschine-unaerzahl-verdoppeln',
      approach:
        'Vorsicht bei der Darstellung: Die Zahl k besteht aus k + 1 Strichen, das Doppelte also aus 2k + 1. Ein Strich zählt demnach nicht mit. Markiere die übrigen nacheinander mit X und hänge für jeden einen Strich an. Wandle am Ende die X zurück in I.',
    },
    en: {
      slug: 'turing-machine-double-unary-number',
      title: 'Double a unary number',
      task: 'Create a Turing machine that doubles a number in unary notation. The head should be at the end of the output. In this notation 1 = II, 2 = III, 3 = IIII.',
      approach:
        'Watch the notation: the number k has k + 1 strokes, so its double has 2k + 1. One stroke therefore does not count. Mark the others one by one with X and append one stroke for each. At the end, turn the X back into I.',
    },
  },
  'tm-06': {
    de: {
      slug: 'turingmaschine-binaer-inkrement',
      approach:
        'Gerechnet wird von rechts, also muss der Kopf zuerst ans Ende. Dort gilt: Aus 1 wird 0 und der Übertrag wandert nach links, aus 0 wird 1 und die Maschine ist fertig. Erreicht der Übertrag das leere Feld vor der Zahl, kommt dort eine 1 hin.',
    },
    en: {
      slug: 'turing-machine-binary-increment',
      title: 'Binary increment',
      task: 'Create a Turing machine that increases a binary number by 1, including the carry.',
      approach:
        'The calculation starts on the right, so the head has to go to the end first. There, a 1 becomes 0 and the carry moves left, while a 0 becomes 1 and the machine is done. If the carry reaches the blank cell before the number, write a 1 there.',
    },
  },
  'tm-07': {
    de: {
      slug: 'turingmaschine-palindrom',
      approach:
        'Markiere das erste Zeichen, etwa a als A, und merke es dir im Zustand. Laufe ans andere Ende, vergleiche dort und markiere auch dieses Zeichen. Wiederhole das, bis höchstens ein Zeichen übrig ist. Am Ende muss das Wort wieder auf dem Band stehen, wandle die Markierungen also zurück.',
    },
    en: {
      slug: 'turing-machine-palindrome',
      title: 'Palindrome check',
      task: 'Create a Turing machine over {a, b} that checks whether the input is a palindrome, the same forwards and backwards.',
      approach:
        'Mark the first symbol, for example a as A, and remember it in the state. Move to the other end, compare, and mark that symbol too. Repeat until at most one symbol is left. The word must be back on the tape at the end, so turn the marks back.',
    },
  },
  'tm-08': {
    de: {
      slug: 'turingmaschine-unaeres-dekrement',
      approach:
        'Laufe nach rechts bis zum ersten leeren Feld, gehe einen Schritt zurück und überschreibe das letzte I mit einem leeren Feld. In Stateflow sind das getrennte Übergänge, denn ein Übergang schreibt oder bewegt.',
    },
    en: {
      slug: 'turing-machine-unary-decrement',
      title: 'Unary decrement (n - 1)',
      task: 'Create a Turing machine that decreases a number in unary notation by 1. In this notation 0 = I, 1 = II, 2 = III.',
      approach:
        'Move right to the first blank cell, take one step back and overwrite the last I with a blank. In Stateflow these are separate transitions, because a transition either writes or moves.',
    },
  },
  'tm-09': {
    de: {
      slug: 'turingmaschine-wort-kopieren',
      approach:
        'Markiere das erste noch nicht kopierte Zeichen, laufe ans Ende, schreibe dort die Kopie und kehre zur Markierung zurück. Die Kopien brauchen eigene Hilfszeichen, sonst würde die Maschine sie ebenfalls kopieren und nie fertig werden. Zum Schluss wandelst du alle Hilfszeichen zurück.',
    },
    en: {
      slug: 'turing-machine-copy-word',
      title: 'Copy a word (x → xx)',
      task: 'Create a Turing machine over {a, b} that doubles the input word: x → xx.',
      approach:
        'Mark the first symbol that has not been copied, move to the end, write the copy there and return to the mark. The copies need helper symbols of their own, otherwise the machine would copy them too and never finish. At the end, turn all helper symbols back.',
    },
  },
}
