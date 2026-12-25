<!--
  DescribeForm.vue — Builds a DFA from a description of its language.

  The sentence is turned into conditions, which are always shown and can be
  changed. The automaton itself is built exactly from these conditions.
-->

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { Plus, Trash2 } from 'lucide-vue-next'
import { importProject, setCurrentProject } from '@/lib/automatonStore'
import { MAX_SENTENCE, SCHEMA, describePrompt, findMistake, readAnswer, toLanguage } from '@/lib/ai/describe'
import { Cancelled, aiState, ask, detectSupport, isReady, stopAnswer } from '@/lib/ai/engine'
import { listWords } from '@/lib/ai/facts'
import { LanguageError, drawTable, machineFor, shortestWords, smallestTable } from '@/lib/language'
import type { Compare, Condition } from '@/lib/language'
import { guessAlphabet, isNotRegular, mixesAndOr, readSentence } from '@/lib/phrases'
import type { Clause, Description } from '@/lib/phrases'
import { tr } from '@/lib/i18n'

const emit = defineEmits<{ created: [] }>()

const sentence = ref('')
const message = ref('')
const isReading = ref(false)
const isFromModel = ref(false)
const combine = ref<Description['combine']>('all')
const alphabetText = ref('a, b')

/** One line of the form. All fields are kept, so changing the kind loses nothing. */
interface Row {
  kind: Condition['kind'] | 'positionFromEnd'
  negated: boolean
  text: string
  compare: Compare
  n: number
}
const rows = ref<Row[]>([])

const kinds = computed<Record<Row['kind'], string>>(() => ({
  starts: tr('beginnt mit', 'starts with'),
  ends: tr('endet mit', 'ends in'),
  contains: tr('enthält', 'contains'),
  equals: tr('ist genau', 'is exactly'),
  count: tr('Anzahl von', 'number of'),
  length: tr('Länge ist', 'length is'),
  position: tr('Zeichen von vorne', 'symbol from the start'),
  positionFromEnd: tr('Zeichen von hinten', 'symbol from the end'),
  pattern: tr('hat die Form', 'has the form'),
  divisible: tr('Binärzahl teilbar durch', 'binary number divisible by'),
}))
const compares = computed<Record<Compare, string>>(() => ({
  min: tr('mindestens', 'at least'),
  max: tr('höchstens', 'at most'),
  exact: tr('genau', 'exactly'),
  multiple: tr('teilbar durch', 'divisible by'),
}))

const toRow = ({ condition: c, negated }: Clause): Row => ({
  kind: c.kind === 'position' && c.fromEnd ? 'positionFromEnd' : c.kind,
  negated,
  text: 'text' in c ? c.text : '',
  compare: 'compare' in c ? c.compare : 'min',
  n: 'n' in c ? c.n : 1,
})

const toClause = ({ kind, negated, text, compare, n }: Row): Clause => {
  const condition: Condition =
    kind === 'count'
      ? { kind, text, compare, n }
      : kind === 'length'
        ? { kind, compare, n }
        : kind === 'position' || kind === 'positionFromEnd'
          ? { kind: 'position', text, n, fromEnd: kind === 'positionFromEnd' }
          : kind === 'divisible'
            ? { kind, n, base: 2 }
            : { kind, text }
  return { condition, negated }
}

const hasText = (row: Row) => row.kind !== 'length' && row.kind !== 'divisible'
const hasCompare = (row: Row) => row.kind === 'count' || row.kind === 'length'
const isPosition = (row: Row) => row.kind === 'position' || row.kind === 'positionFromEnd'
const needsPositive = (row: Row) => isPosition(row) || row.kind === 'divisible' || (hasCompare(row) && row.compare === 'multiple')

const addRow = () => rows.value.push({ kind: 'ends', negated: false, text: '', compare: 'min', n: 1 })

// ---------------------------------------------------------------------------
// Reading the sentence
// ---------------------------------------------------------------------------

let isClosed = false

/** Code reads the usual phrasings; the model gets two attempts at everything else. */
const readWithModel = async (text: string): Promise<Description | null> => {
  let problem = ''
  for (let round = 0; round < 2 && !isClosed; round++) {
    let answer = ''
    const isKnown = await ask(describePrompt(text, problem), (value) => (answer = value), SCHEMA)
    if (!isKnown) throw new Error(tr('Der Browser hat das Sprachmodell gelöscht. Du kannst es in den Einstellungen neu laden.', 'The browser has deleted the language model. You can download it again in the settings.'))
    const description = readAnswer(answer, text)
    problem = description ? findMistake(description, text) : 'Antworte vollständig.'
    if (description && !problem) return description
  }
  return null
}

const read = async () => {
  const text = sentence.value.trim()
  if (!text || isReading.value) return
  message.value = ''
  rows.value = []
  isFromModel.value = false
  if (isNotRegular(text)) {
    message.value = tr('Dafür müsste sich der Automat beliebig viel merken. Das kann kein endlicher Automat, du brauchst einen Kellerautomaten oder eine Turingmaschine.', 'The automaton would have to remember an unlimited amount. No finite automaton can do that, so you need a pushdown automaton or a Turing machine.')
    return
  }
  let description = readSentence(text)
  if (!description && mixesAndOr(text)) {
    message.value = tr('„und“ und „oder“ in einem Satz sind mehrdeutig. Verwende nur eines von beiden.', '“And” and “or” in one sentence are ambiguous. Use only one of them.')
    return
  }
  if (!description) {
    await detectSupport()
    if (!isReady.value) {
      message.value = tr('Diesen Satz verstehe ich nur mit Sprachmodell, das du in den Einstellungen laden kannst. Oder formuliere ihn einfacher, z. B. „endet auf ab und enthält mindestens zwei b“.', 'I can only understand this sentence with a language model, which you can download in the settings. Or put it more simply, e.g. “ends in ab and contains at least two b”.')
      return
    }
    isReading.value = true
    try {
      description = await readWithModel(text)
      isFromModel.value = true
    } catch (e) {
      if (!(e instanceof Cancelled)) message.value = e instanceof Error ? e.message : String(e)
      return
    } finally {
      isReading.value = false
    }
  }
  if (!description) {
    message.value = tr('Das habe ich nicht verstanden. Formuliere den Satz anders oder stelle die Bedingungen selbst zusammen.', 'I did not understand that. Rephrase the sentence or put the conditions together yourself.')
    return
  }
  combine.value = description.combine
  rows.value = description.clauses.map(toRow)
  alphabetText.value = guessAlphabet(description, text).join(', ')
}

const onKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    void read()
  }
}

onUnmounted(() => {
  isClosed = true
  if (isReading.value) stopAnswer()
})

// ---------------------------------------------------------------------------
// The automaton
// ---------------------------------------------------------------------------

/** More states than this cannot be laid out readably. */
const MAX_DRAWN = 30

const alphabet = computed(() => [...new Set(alphabetText.value.replace(/[\s,;{}]/g, ''))])

const result = computed(() => {
  if (!rows.value.length) return null
  const fail = (error: string) => ({ error })
  const { value: symbols } = alphabet
  if (!symbols.length) return fail(tr('Gib mindestens ein Zeichen als Alphabet an.', 'Enter at least one symbol for the alphabet.'))
  if (symbols.length > 10) return fail(tr('Das Alphabet darf höchstens 10 Zeichen haben.', 'The alphabet can have at most 10 symbols.'))
  for (const row of rows.value) {
    const used = row.kind === 'pattern' ? row.text.replace(/[|*+?().ε\s]/g, '') : row.text
    if (hasText(row) && !row.text && row.kind !== 'equals') return fail(tr('Fülle alle Bedingungen aus.', 'Fill in all conditions.'))
    if (isPosition(row) && [...row.text].length !== 1) return fail(tr('An einer Stelle steht genau ein Zeichen.', 'A position holds exactly one symbol.'))
    const foreign = hasText(row) && [...used].find((c) => !symbols.includes(c))
    if (foreign) return fail(tr(`„${foreign}“ fehlt im Alphabet.`, `“${foreign}” is missing from the alphabet.`))
    if (!hasText(row) || hasCompare(row) || isPosition(row)) {
      if (!Number.isInteger(row.n) || row.n < (needsPositive(row) ? 1 : 0) || row.n > 99) {
        return fail(tr(`Gib eine ganze Zahl von ${needsPositive(row) ? 1 : 0} bis 99 ein.`, `Enter a whole number from ${needsPositive(row) ? 1 : 0} to 99.`))
      }
    }
    if (row.kind === 'divisible' && symbols.some((c) => c !== '0' && c !== '1')) return fail(tr('Binärzahlen bestehen nur aus 0 und 1.', 'Binary numbers consist of 0 and 1 only.'))
  }
  try {
    const machine = machineFor(toLanguage({ clauses: rows.value.map(toClause), combine: combine.value }))
    const table = smallestTable(machine, symbols)
    if (table.next.length > MAX_DRAWN) return fail(tr(`Dafür wären ${table.next.length} Zustände nötig. Mehr als ${MAX_DRAWN} werden unübersichtlich.`, `This would need ${table.next.length} states. More than ${MAX_DRAWN} are hard to read.`))
    if (!table.final.includes(true)) return fail(tr('Kein Wort erfüllt diese Bedingungen.', 'No word meets these conditions.'))
    return { table, words: shortestWords(machine, symbols, 5) }
  } catch (e) {
    if (e instanceof LanguageError) return fail(e.message)
    throw e
  }
})
const built = computed(() => (result.value && 'table' in result.value ? result.value : null))
const error = computed(() => (result.value && 'error' in result.value ? result.value.error : ''))

const sizeText = (count: number) =>
  tr(
    `Kleinster DEA mit ${count} ${count === 1 ? 'Zustand' : 'Zuständen'}, ohne Fangzustand`,
    `Smallest DFA with ${count} ${count === 1 ? 'state' : 'states'}, not counting a trap state`,
  )

const create = () => {
  if (!built.value) return
  const { table, words } = built.value
  const name = sentence.value.trim() || tr('Aus Bedingungen', 'From conditions')
  const tests = [
    ...words.accepted.slice(0, 3).map((input) => ({ input, expectedAccepted: true })),
    ...words.rejected.slice(0, 3).map((input) => ({ input, expectedAccepted: false })),
  ]
  const project = importProject(
    JSON.stringify({
      project: { name: name.length > 60 ? `${name.slice(0, 59)}…` : name, type: 'DFA', ...drawTable(table, alphabet.value) },
      testCases: tests,
    }),
  )
  setCurrentProject(project.id)
  emit('created')
}

defineExpose({ create, canCreate: computed(() => built.value !== null && !isReading.value) })
</script>

<template>
  <div class="space-y-5 text-sm">
    <div>
      <label for="language-description" class="mb-1.5 block font-medium">{{ tr('Welche Wörter soll der DEA akzeptieren?', 'Which words should the DFA accept?') }}</label>
      <div class="flex items-end gap-2">
        <textarea
          id="language-description"
          v-model="sentence"
          rows="2"
          class="field min-w-0 flex-1 resize-none py-2"
          :maxlength="MAX_SENTENCE"
          :placeholder="tr('z. B. endet auf ab und enthält mindestens zwei b', 'e.g. ends in ab and contains at least two b')"
          autofocus
          @keydown="onKeydown"
        />
        <button type="button" class="btn btn-outline" :disabled="!sentence.trim() || isReading || aiState.status !== 'idle'" @click="read">{{ tr('Lesen', 'Read') }}</button>
      </div>
      <p v-if="isReading" class="mt-2 text-muted-foreground" role="status">
        {{ aiState.status === 'loading' ? tr('Modell wird gestartet …', 'Starting the model …') : tr('Die KI liest den Satz …', 'The AI is reading the sentence …') }}
      </p>
      <p v-if="message" class="mt-2 leading-relaxed text-destructive" role="alert">{{ message }}</p>
      <button v-if="!rows.length && !isReading" type="button" class="mt-2 font-medium underline underline-offset-4" @click="addRow">
        {{ tr('Bedingungen selbst zusammenstellen', 'Put the conditions together yourself') }}
      </button>
    </div>

    <template v-if="rows.length">
      <fieldset>
        <legend class="font-medium">{{ sentence.trim() && !message ? tr('So verstanden', 'Understood as') : tr('Bedingungen', 'Conditions') }}</legend>
        <p v-if="isFromModel" class="mt-0.5 text-warning">{{ tr('Von der KI gelesen. Prüfe, ob das gemeint war.', 'Read by the AI. Check that this is what you meant.') }}</p>
        <ul class="mt-2 space-y-2">
          <li v-for="(row, i) in rows" :key="i" class="flex flex-wrap items-center gap-2">
            <select v-if="i > 0" v-model="combine" class="field h-9 w-20 px-1.5" :aria-label="tr('Verbindung', 'Connection')">
              <option value="all">{{ tr('und', 'and') }}</option>
              <option value="any">{{ tr('oder', 'or') }}</option>
            </select>
            <span v-else-if="rows.length > 1" class="w-20 pl-2 text-muted-foreground">{{ tr('Das Wort', 'The word') }}</span>
            <select v-model="row.kind" class="field h-9 px-1.5" :aria-label="tr('Bedingung', 'Condition')">
              <option v-for="(label, kind) in kinds" :key="kind" :value="kind">{{ label }}</option>
            </select>
            <input v-if="isPosition(row)" v-model.number="row.n" type="number" min="1" max="99" class="field h-9 w-16" :aria-label="tr('Stelle', 'Position')" />
            <span v-if="isPosition(row)">{{ tr('ist', 'is') }}</span>
            <input v-if="hasText(row)" v-model.trim="row.text" class="field h-9 w-24 font-mono" maxlength="40" autocomplete="off" spellcheck="false" :placeholder="row.kind === 'pattern' ? 'a*b+' : row.kind === 'equals' ? 'ε' : ''" :aria-label="tr('Zeichen', 'Symbols')" />
            <select v-if="hasCompare(row)" v-model="row.compare" class="field h-9 px-1.5" :aria-label="tr('Vergleich', 'Comparison')">
              <option v-for="(label, compare) in compares" :key="compare" :value="compare">{{ label }}</option>
            </select>
            <input v-if="hasCompare(row) || row.kind === 'divisible'" v-model.number="row.n" type="number" min="0" max="99" class="field h-9 w-16" :aria-label="tr('Zahl', 'Number')" />
            <label class="flex cursor-pointer items-center gap-1.5 pl-1"><input v-model="row.negated" type="checkbox" class="accent-primary" />{{ tr('nicht', 'not') }}</label>
            <button type="button" class="icon-btn ml-auto hover:!text-destructive" :title="tr('Bedingung entfernen', 'Remove condition')" :aria-label="tr('Bedingung entfernen', 'Remove condition')" @click="rows.splice(i, 1)"><Trash2 /></button>
          </li>
        </ul>
        <button type="button" class="tool -ml-2 mt-2" @click="addRow"><Plus />{{ tr('Bedingung hinzufügen', 'Add condition') }}</button>
      </fieldset>

      <label class="flex items-center gap-3">
        <span class="font-medium">Alphabet</span>
        <input v-model="alphabetText" class="field h-9 w-40 font-mono" autocomplete="off" spellcheck="false" />
      </label>

      <p v-if="error" class="text-destructive" role="status">{{ error }}</p>
      <dl v-else-if="built" class="rounded-md border px-3 py-2.5 leading-relaxed">
        <dt class="font-medium text-success">{{ tr('Akzeptiert', 'Accepted') }}</dt>
        <dd class="break-words font-mono">{{ listWords(built.words.accepted) }}</dd>
        <dt class="mt-1.5 font-medium text-destructive">{{ tr('Abgelehnt', 'Rejected') }}</dt>
        <dd class="break-words font-mono">{{ listWords(built.words.rejected) }}</dd>
        <dt class="sr-only">{{ tr('Größe', 'Size') }}</dt>
        <dd class="mt-1.5 text-muted-foreground">{{ sizeText(built.table.next.length) }}</dd>
      </dl>
    </template>
  </div>
</template>
