<!--
  ExplainPanel.vue — Chat with the tutor.

  With a test case it explains that test first; without one it answers general
  questions and questions about the current automaton.

  The run, the reason and the hints come from the simulator and are always
  right. Only the messages marked "KI" are written by the language model.
-->

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { ArrowUp, Check as CheckIcon, Info, Square, X } from 'lucide-vue-next'
import { currentProject, validationResult } from '@/lib/automatonStore'
import {
  Cancelled,
  aiSettings,
  aiState,
  ask,
  canUnlockGpu,
  detectSupport,
  isReady,
  stopAnswer,
  support,
} from '@/lib/ai/engine'
import { asksForLanguage, collectFacts, exampleWords, listWords, wordsInQuestion } from '@/lib/ai/facts'
import type { Automaton, Examples, Facts, TestInput } from '@/lib/ai/facts'
import { definitionsFor } from '@/lib/ai/glossary'
import { cleanAnswer, splitAnswer } from '@/lib/ai/prompt'
import type { Message } from '@/lib/ai/prompt'
import { applyEdit, commonState, findRepairs } from '@/lib/ai/repair'
import type { Repair } from '@/lib/ai/repair'
import { checkExercise, guidingQuestion, locate } from '@/lib/ai/tutor'
import { answerChecked } from '@/lib/ai/verify'
import type { Check, Draft } from '@/lib/ai/verify'
import { record, replaceAll } from '@/lib/history'

const props = defineProps<{
  test?: TestInput
  tests: TestInput[]
  exercise?: { id: string; title: string; description: string }
}>()

const emit = defineEmits<{
  close: []
  /** States to mark on the canvas; empty to clear. */
  highlight: [stateIds: string[]]
  openSettings: []
  /** The automaton was changed from here. */
  applied: []
  /** The tutor named a word the exercise does not list. */
  found: [test: TestInput]
}>()

const STARTERS = [
  'Was ist der Unterschied zwischen DEA und NEA?',
  'Wann wird ein Wort akzeptiert?',
  'Was ist ein Fangzustand?',
]

type Entry =
  | { kind: 'question'; text: string }
  | ({ kind: 'answer'; failed?: boolean } & Draft)
  | { kind: 'run'; facts: Facts }
  | { kind: 'definition'; texts: string[] }
  | { kind: 'examples'; examples: Examples }
  | { kind: 'hint'; text: string; repairs: Repair[]; stateIds?: string[] }

const entries = ref<Entry[]>([])
const question = ref('')
const log = ref<HTMLElement | null>(null)

/** Copy of the automaton the conversation is about. */
const automaton = ref<Automaton>(currentProject.value)
const facts = ref<Facts | null>(null)
const repairs = ref<Repair[]>([])

const snapshot = (): Automaton => {
  const { type, states, transitions, pdaConfig } = currentProject.value
  return JSON.parse(JSON.stringify({ type, states, transitions, pdaConfig }))
}
/** Moving states or bending lines does not affect the explanation. */
const signature = (a: Automaton) =>
  JSON.stringify([
    a.type,
    a.pdaConfig,
    a.states.map(({ id, label, isStart, isFinal }) => [id, label, isStart, isFinal]),
    a.transitions.map((t) => ({ ...t, curve: undefined, loop: undefined })),
  ])
const isOutdated = computed(() => !!props.test && signature(automaton.value) !== signature(currentProject.value))

/** Also true between two attempts at the same answer. */
const isAnswering = ref(false)
const isBusy = computed(() => isAnswering.value || (aiState.status !== 'idle' && aiState.target === null))
let wasStopped = false
const stop = () => {
  wasStopped = true
  stopAnswer()
}
const isFinite = computed(() => ['DFA', 'NFA'].includes(currentProject.value.type))
const canSearchChanges = computed(() => isFinite.value && facts.value?.passed === false)
const testName = computed(() => (props.test?.input ? `„${props.test.input}“` : 'ε'))

const scrollDown = async () => {
  await nextTick()
  log.value?.scrollTo({ top: log.value.scrollHeight })
}

/** What the model sees of the conversation. */
const history = (): Message[] => {
  const messages: Message[] = []
  for (const e of entries.value) {
    // Questions without a usable answer are left out; models expect the roles to alternate.
    if (e.kind === 'question') {
      if (messages[messages.length - 1]?.role === 'user') messages.pop()
      messages.push({ role: 'user', content: e.text })
    } else if (e.kind === 'answer' && !e.failed && e.text && !e.check?.corrections.length) {
      messages.push({ role: 'assistant', content: cleanAnswer(e.text) })
    }
  }
  return messages
}

let conversation = 0

const submit = async (text: string) => {
  const content = text.trim()
  if (!content || isBusy.value || !isReady.value) return
  question.value = ''
  // The general chat always refers to the automaton as it is now.
  if (!props.test) automaton.value = snapshot()
  entries.value.push({ kind: 'question', text: content })

  // Words mentioned in the question are run through the simulator first.
  const extraFacts = wordsInQuestion(content, automaton.value)
    .filter((w) => w !== props.test?.input)
    .map((input) => collectFacts(automaton.value, { input, expectedAccepted: true }))
  entries.value.push(...extraFacts.map<Entry>((f) => ({ kind: 'run', facts: f })))

  const examples = asksForLanguage(content) ? exampleWords(automaton.value) : null
  if (examples) entries.value.push({ kind: 'examples', examples })

  // Shown word for word, because the model does not always repeat them correctly.
  const texts = extraFacts.length || examples ? [] : definitionsFor(content)
  if (texts.length && !props.test) entries.value.push({ kind: 'definition', texts })

  const input = {
    automaton: automaton.value,
    facts: facts.value ?? (tutorStep.value > 1 && !isTutorOutdated() ? tutorFacts.value : null),
    repairs: repairs.value,
    exercise: props.exercise,
    extraFacts,
    examples,
    history: history(),
    questionOnly: aiSettings.model === 'small',
  }
  entries.value.push({ kind: 'answer', text: '', round: 1 })
  const answer = entries.value[entries.value.length - 1] as Extract<Entry, { kind: 'answer' }>
  const current = conversation
  void scrollDown()
  try {
    wasStopped = false
    isAnswering.value = true
    const draft = await answerChecked(
      input,
      ask,
      (value) => {
        if (current !== conversation) return
        Object.assign(answer, value)
        void scrollDown()
      },
      () => wasStopped || current !== conversation,
    )
    if (draft) {
      Object.assign(answer, draft)
      void scrollDown()
    } else {
      answer.text = 'Der Browser hat das Sprachmodell gelöscht. Du kannst es in den Einstellungen neu laden.'
      answer.failed = true
    }
  } catch (e) {
    if (e instanceof Cancelled) {
      if (!answer.text) entries.value = entries.value.filter((entry) => entry !== answer)
    } else {
      answer.text = e instanceof Error ? e.message : String(e)
      answer.failed = true
    }
  } finally {
    isAnswering.value = false
  }
}

const checkText = ({ checked }: Check) =>
  checked === 1 ? 'Eine Aussage stimmt laut Simulator' : `${checked} Aussagen stimmen laut Simulator`

const showExamples = () => {
  if (!props.test) automaton.value = snapshot()
  const examples = exampleWords(automaton.value) ?? { accepted: [], rejected: [] }
  entries.value.push({ kind: 'examples', examples })
  void scrollDown()
}

const showHint = () => {
  const list = repairs.value
  let text: string
  if (!list.length) {
    text = 'Mit einer einzelnen Änderung ist es nicht getan. Prüfe, ob ein Zustand fehlt.'
  } else if (props.exercise) {
    const id = commonState(list)
    text = id
      ? `Sieh dir ${labelOf(id)} genauer an. Eine Änderung dort genügt für diesen Test.`
      : 'Eine einzelne Änderung genügt, es kommen aber mehrere Stellen infrage. Verfolge den Ablauf oben Schritt für Schritt.'
  } else {
    const { passed, total } = list[0]!
    const count = passed === total ? `alle ${total} Tests` : `${passed} von ${total} Tests`
    text = `${list.length === 1 ? 'Mit dieser Änderung' : 'Mit jeder dieser Änderungen'} bestehen ${count}. Ob sie zu deiner Sprache passt, musst du selbst prüfen.`
  }
  entries.value.push({ kind: 'hint', text, repairs: props.exercise ? [] : list.slice(0, 3) })
  void scrollDown()
}

// -- Tutor: a question first, then the word, then the place -----------------

const TUTOR_STEPS = ['Tipp', 'Falsches Wort zeigen', 'Stelle zeigen']
/** How many steps have been shown for the automaton as it was then. */
const tutorStep = ref(0)
const tutorFacts = ref<Facts | null>(null)
const tutorSignature = ref('')
const isTutorOutdated = () => tutorSignature.value !== signature(currentProject.value)
const tutorLabel = computed(() => TUTOR_STEPS[isTutorOutdated() ? 0 : tutorStep.value])

const showTutorStep = () => {
  if (!props.exercise) return
  const say = (text: string, stateIds?: string[]) => {
    entries.value.push({ kind: 'hint', text, repairs: [], stateIds })
    emit('highlight', stateIds ?? [])
    void scrollDown()
  }
  const { id } = props.exercise
  automaton.value = snapshot()
  if (isTutorOutdated()) {
    tutorSignature.value = signature(currentProject.value)
    tutorStep.value = 0
    tutorFacts.value = null
  }
  if (validationResult.value.errors.length) {
    return say(`Behebe zuerst diesen Fehler: ${validationResult.value.errors[0]!.message}`)
  }
  if (tutorStep.value === 0) {
    const { test, exact, tried } = checkExercise(id, automaton.value)
    if (!test) {
      return say(
        exact
          ? 'Dein Automat ist richtig. Er akzeptiert genau die Wörter aus der Aufgabe.'
          : `Ich habe ${tried} Wörter geprüft und keinen Fehler gefunden.`,
      )
    }
    tutorFacts.value = collectFacts(automaton.value, test)
    say(guidingQuestion(automaton.value, tutorFacts.value))
  } else if (tutorStep.value === 1) {
    const { test, accepted } = tutorFacts.value!
    emit('found', test)
    const name = test.input ? `„${test.input}“` : 'Das leere Wort'
    say(
      accepted === test.expectedAccepted
        ? `${name} ist das kürzeste Wort, bei dem etwas schiefgeht: Das Band oder der Kopf stimmt am Ende nicht. Es steht jetzt bei den Testfällen.`
        : `${name} ist das kürzeste Wort, bei dem etwas schiefgeht: Es wird ${accepted ? 'akzeptiert, gehört aber nicht zur Sprache' : 'abgelehnt, gehört aber zur Sprache'}. Es steht jetzt bei den Testfällen.`,
    )
  } else if (tutorStep.value === 2) {
    const { text, stateIds } = locate(id, automaton.value, tutorFacts.value!)
    say(text, stateIds)
  } else {
    return say('Mehr verrate ich nicht. Ändere etwas an deinem Automaten, dann prüfe ich ihn neu.')
  }
  tutorStep.value++
}
defineExpose({ showTutorStep })

const labelOf = (id: string) => automaton.value.states.find((s) => s.id === id)?.label ?? id

/** Explains the test for the automaton as it is now. */
const start = async () => {
  const current = ++conversation
  stopAnswer()
  automaton.value = snapshot()
  const { test } = props
  facts.value = test ? collectFacts(automaton.value, test) : null
  tutorSignature.value = ''
  repairs.value = test && !facts.value?.passed ? findRepairs(automaton.value, test, props.tests) : []
  entries.value = []
  emit('highlight', [])
  await detectSupport()
  // An answer that is still being stopped would block the first question.
  if (isBusy.value) await new Promise<void>((resolve) => {
    const unwatch = watch(isBusy, (busy) => {
      if (busy) return
      unwatch()
      resolve()
    })
  })
  // A newer start (other test, model just became ready) has taken over.
  if (!test || !facts.value || !isReady.value || current !== conversation) return
  const { accepted, passed } = facts.value
  const failsDespiteVerdict = !passed && accepted === test.expectedAccepted
  void submit(
    failsDespiteVerdict
      ? `Warum schlägt der Test ${testName.value} fehl?`
      : `Warum wird ${testName.value} ${accepted ? 'akzeptiert' : 'abgelehnt'}?`,
  )
}

const apply = (repair: Repair) => {
  const project = currentProject.value
  record(project)
  const changed = applyEdit(project, repair.edit, crypto.randomUUID())
  replaceAll(project.states, changed.states)
  replaceAll(project.transitions, changed.transitions)
  emit('applied')
  void start()
}

const onQuestionKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    void submit(question.value)
  }
}

watch(() => [props.test, currentProject.value.id], start, { immediate: true })
// Start explaining as soon as the model has been downloaded.
watch(isReady, (ready) => {
  if (ready && props.test && !entries.value.some((e) => e.kind === 'question')) void start()
})
onUnmounted(() => {
  conversation++
  stopAnswer()
  emit('highlight', [])
})
</script>

<template>
  <aside
    class="flex w-[23rem] shrink-0 flex-col border-l bg-card text-sm max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-30 max-md:w-full"
    :aria-label="test ? 'Erklärung' : 'Chat'"
  >
    <header class="flex h-12 shrink-0 items-center gap-2 border-b pl-4 pr-2">
      <h2 class="mr-auto truncate font-semibold">{{ test ? `Erklärung zu ${testName}` : 'Chat' }}</h2>
      <button v-if="!test && entries.length" type="button" class="tool text-muted-foreground" @click="start">Leeren</button>
      <button type="button" class="icon-btn" :title="test ? 'Zurück zu den Testfällen' : 'Chat schließen'" :aria-label="test ? 'Erklärung schließen' : 'Chat schließen'" @click="emit('close')"><X /></button>
    </header>

    <div v-if="isOutdated" class="flex items-center justify-between gap-3 border-b bg-muted px-4 py-2.5">
      <span>Der Automat wurde geändert.</span>
      <button type="button" class="font-medium underline underline-offset-4" @click="start">Neu prüfen</button>
    </div>

    <div v-if="canUnlockGpu && !aiSettings.gpuHintClosed" class="flex items-start gap-2 border-b bg-accent/60 py-2.5 pl-4 pr-2" role="note">
      <Info class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <p class="min-w-0 flex-1 leading-relaxed">
        Chrome nutzt deine Grafikkarte nicht, deshalb dauern Antworten länger. Ein Chrome-Flag ändert das.
        <button type="button" class="font-medium underline underline-offset-4" @click="emit('openSettings')">Anleitung</button>
      </p>
      <button type="button" class="icon-btn !h-7 !w-7" title="Hinweis ausblenden" aria-label="Hinweis ausblenden" @click="aiSettings.gpuHintClosed = true"><X /></button>
    </div>

    <div ref="log" class="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 leading-relaxed" @mouseleave="emit('highlight', [])">
      <div v-if="!test && !entries.length" class="text-muted-foreground">
        <p>Frag etwas zu deinem Automaten oder zur Automatentheorie. Wörter in deiner Frage werden simuliert.</p>
        <ul v-if="isReady" class="mt-3 space-y-1.5">
          <li v-for="text in STARTERS" :key="text">
            <button type="button" class="text-left text-foreground underline underline-offset-4" :disabled="isBusy" @click="submit(text)">{{ text }}</button>
          </li>
        </ul>
      </div>
      <section v-if="facts" aria-label="Ergebnis des Simulators">
        <p class="font-medium" :class="facts.passed ? 'text-success' : 'text-destructive'">
          {{ facts.passed ? 'Bestanden' : 'Nicht bestanden' }}, {{ facts.accepted ? 'akzeptiert' : 'abgelehnt' }}
        </p>
        <p class="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1.5" aria-label="Ablauf">
          <span v-if="facts.shortened">…</span>
          <template v-for="(step, i) in facts.trace" :key="i">
            <span v-if="step.via" class="font-mono text-xs text-muted-foreground">{{ step.via }} →</span>
            <button
              type="button"
              class="state"
              @mouseenter="emit('highlight', step.stateIds)"
              @focus="emit('highlight', step.stateIds)"
              @blur="emit('highlight', [])"
              @click="emit('highlight', step.stateIds)"
            >
              {{ step.label }}
            </button>
          </template>
          <span v-if="facts.missing" class="text-destructive"><span class="font-mono text-xs">{{ facts.missing }} →</span> kein Übergang</span>
        </p>
        <p class="mt-2">{{ facts.reason }}</p>
      </section>

      <template v-for="(entry, i) in entries" :key="i">
        <p v-if="entry.kind === 'question'" class="ml-auto w-fit max-w-[90%] break-words rounded-lg bg-accent px-3 py-2 text-accent-foreground">
          {{ entry.text }}
        </p>

        <p v-else-if="entry.kind === 'run'" class="rounded-md border px-3 py-2">
          <span class="font-medium">„{{ entry.facts.test.input }}“ wird {{ entry.facts.accepted ? 'akzeptiert' : 'abgelehnt' }}.</span>
          <span class="mt-1 block break-words font-mono text-xs text-muted-foreground">
            <template v-for="(step, k) in entry.facts.trace" :key="k">{{ step.via ? ` ${step.via} → ` : '' }}{{ step.label }}</template>
            <template v-if="entry.facts.missing"> {{ entry.facts.missing }} → kein Übergang</template>
          </span>
        </p>

        <div v-else-if="entry.kind === 'definition'" class="space-y-2 rounded-md border px-3 py-2">
          <p v-for="text in entry.texts" :key="text">{{ text }}</p>
        </div>

        <dl v-else-if="entry.kind === 'examples'" class="rounded-md border px-3 py-2">
          <dt class="font-medium text-success">Akzeptiert</dt>
          <dd class="break-words font-mono">{{ listWords(entry.examples.accepted) }}</dd>
          <dt class="mt-1.5 font-medium text-destructive">Abgelehnt</dt>
          <dd class="break-words font-mono">{{ listWords(entry.examples.rejected) }}</dd>
        </dl>

        <div v-else-if="entry.kind === 'hint'" class="rounded-md border px-3 py-2.5">
          <p>{{ entry.text }}</p>
          <button
            v-if="entry.stateIds?.length"
            type="button"
            class="mt-1.5 font-medium underline underline-offset-4"
            @click="emit('highlight', entry.stateIds)"
          >
            Im Automaten zeigen
          </button>
          <ul v-if="entry.repairs.length" class="mt-2 divide-y">
            <li v-for="repair in entry.repairs" :key="repair.text" class="flex items-center justify-between gap-3 py-2 last:pb-0">
              <span>{{ repair.text }}</span>
              <button type="button" class="btn btn-outline !h-8 !px-2.5" :disabled="isOutdated" @click="apply(repair)">Anwenden</button>
            </li>
          </ul>
        </div>

        <div v-else>
          <p class="mb-0.5 text-xs font-medium text-muted-foreground">KI</p>
          <p v-if="entry.failed" class="text-destructive">{{ entry.text }}</p>
          <p v-else-if="cleanAnswer(entry.text)" class="whitespace-pre-line break-words">
            <template v-for="(part, k) in splitAnswer(entry.text, automaton)" :key="k">
              <button
                v-if="part.stateId"
                type="button"
                class="state"
                @mouseenter="emit('highlight', [part.stateId])"
                @focus="emit('highlight', [part.stateId])"
                @blur="emit('highlight', [])"
                @click="emit('highlight', [part.stateId])"
              >{{ part.text }}</button>
              <template v-else>{{ part.text }}</template>
            </template>
          </p>
          <p v-else-if="i === entries.length - 1 && isBusy" class="text-muted-foreground" role="status">
            {{ aiState.status === 'loading' ? 'Modell wird gestartet …' : 'Denkt nach …' }}
          </p>
          <p v-else class="text-muted-foreground">Abgebrochen</p>

          <template v-if="!entry.failed && entry.text">
            <p v-if="!entry.check" class="mt-1 text-xs text-muted-foreground" role="status">
              {{ entry.round > 1 ? `Der Simulator hat einen Fehler gefunden, Versuch ${entry.round} …` : 'Schreibt …' }}
            </p>
            <div v-else-if="entry.check.corrections.length" class="mt-2 rounded-md border border-destructive/40 px-3 py-2">
              <p class="font-medium text-destructive">Die Antwort enthält Fehler. Richtig ist:</p>
              <p v-for="truth in entry.check.corrections" :key="truth">{{ truth }}</p>
            </div>
            <p v-else-if="entry.check.checked" class="mt-1 flex items-center gap-1 text-xs text-success">
              <CheckIcon class="h-3.5 w-3.5" />{{ checkText(entry.check) }}
            </p>
            <p v-else class="mt-1 text-xs text-muted-foreground">Enthält nichts, was der Simulator prüfen kann</p>
          </template>
        </div>
      </template>
    </div>

    <footer v-if="isFinite || exercise || support !== 'no'" class="shrink-0 border-t px-4 py-3">
      <div class="flex flex-wrap gap-1.5">
        <button v-if="exercise && !test && tutorLabel" type="button" class="chip" :disabled="isBusy" @click="showTutorStep">{{ tutorLabel }}</button>
        <button v-if="canSearchChanges" type="button" class="chip" @click="showHint">Gib mir einen Tipp</button>
        <button v-if="isFinite" type="button" class="chip" @click="showExamples">Beispielwörter</button>
        <button v-if="isReady && entries.some((e) => e.kind === 'answer')" type="button" class="chip" :disabled="isBusy" @click="submit('Erkläre es einfacher')">Erkläre es einfacher</button>
      </div>

      <template v-if="isReady">
        <div class="mt-2.5 flex items-end gap-1.5">
          <textarea
            v-model="question"
            rows="2"
            maxlength="500"
            class="field min-w-0 flex-1 resize-none py-2"
            placeholder="Eigene Frage, z. B. was passiert bei abba?"
            aria-label="Eigene Frage"
            @keydown="onQuestionKeydown"
          />
          <button v-if="isBusy" type="button" class="btn btn-outline !px-2.5" title="Antwort stoppen" aria-label="Antwort stoppen" @click="stop"><Square /></button>
          <button v-else type="button" class="btn btn-primary !px-2.5" title="Fragen (Eingabe)" aria-label="Fragen" :disabled="!question.trim()" @click="submit(question)"><ArrowUp /></button>
        </div>
        <p class="mt-2 text-xs text-muted-foreground">Die KI kann sich irren. Nur was in einem Kasten steht, ist sicher.</p>
      </template>
      <div v-else-if="support !== 'no'" class="mt-2.5 flex items-center justify-between gap-3 first:mt-0">
        <p class="text-muted-foreground">
          {{ aiState.target ? 'Das Sprachmodell wird geladen.' : 'Zum Fragen brauchst du ein Sprachmodell.' }}
        </p>
        <button type="button" class="btn btn-outline" @click="emit('openSettings')">{{ aiState.target ? 'Anzeigen' : 'Einrichten' }}</button>
      </div>
    </footer>
  </aside>
</template>

<style scoped>
.state {
  @apply rounded bg-muted px-1.5 font-medium transition-colors hover:bg-accent hover:text-accent-foreground;
}
.chip {
  @apply h-8 rounded-md border border-input px-2.5 transition-colors enabled:hover:bg-muted disabled:opacity-45;
}
</style>
