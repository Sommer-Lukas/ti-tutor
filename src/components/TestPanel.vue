<!--
  TestPanel.vue — Collapsible right panel for managing test cases.

  Words are grouped by what should happen to them, so a row only needs the word
  and its result. Everything else appears for the selected word. In exercise
  mode (`readonly`) the test cases come from the exercise and cannot be changed.
-->

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { ArrowDownUp, Check, PanelRightClose, PanelRightOpen, Plus, Trash2, X } from 'lucide-vue-next'
import {
  addTestCase,
  currentProject,
  currentTestCases,
  getPDAStartStackSymbol,
  removeTestCase,
  updateTestCase,
} from '@/lib/automatonStore'
import type { TestCase } from '@/lib/automatonStore'
import type { SimulationResult } from '@/lib/automatonSimulator'
import type { AutomatonType, TMHeadEnd } from '@/lib/automatonTypes'
import { collectFacts } from '@/lib/ai/facts'
import { tr } from '@/lib/i18n'

type DisplayedTest = Omit<TestCase, 'projectId'>

const props = defineProps<{
  selected: string | null
  visible: boolean
  simulationResults?: Array<SimulationResult & { expected: boolean; passed: boolean }>
  readonly?: boolean
  exerciseTestCases?: DisplayedTest[]
  exerciseAutomatonType?: AutomatonType
  /** Offers an explanation for every test that has been run. */
  explainable?: boolean
}>()

const emit = defineEmits<{
  'update:selected': [value: string | null]
  'update:visible': [value: boolean]
  'update:pdaStartStackSymbol': [value: string]
  explain: [test: DisplayedTest]
}>()

const panel = ref<HTMLElement | null>(null)

const tests = computed<DisplayedTest[]>(() => props.exerciseTestCases ?? currentTestCases.value)
const type = computed(() => props.exerciseAutomatonType ?? currentProject.value.type)

const groups = computed(() =>
  [
    { accepted: true, title: tr('Soll akzeptiert werden', 'Should be accepted'), tests: tests.value.filter((t) => t.expectedAccepted) },
    { accepted: false, title: tr('Soll abgelehnt werden', 'Should be rejected'), tests: tests.value.filter((t) => !t.expectedAccepted) },
  ].filter((group) => !props.readonly || group.tests.length),
)

const resultOf = (tc: DisplayedTest) =>
  props.simulationResults?.find((r) => r.input === tc.input && r.expected === tc.expectedAccepted)
const reasonOf = (tc: DisplayedTest) => collectFacts(currentProject.value, tc).reason

const nameOf = (tc: DisplayedTest) => (tc.input ? tr(`„${tc.input}“`, `“${tc.input}”`) : tr('leeres Wort', 'empty word'))
const hasDetails = (tc: DisplayedTest) =>
  props.selected === tc.id && (!props.readonly || type.value === 'TM' || !!resultOf(tc))

const headEnds = computed<Record<TMHeadEnd, string>>(() => ({ start: tr('erstes Symbol', 'first symbol'), end: tr('letztes Symbol', 'last symbol'), any: tr('beliebig', 'anywhere') }))

const focusTest = async (id: string) => {
  await nextTick()
  panel.value?.querySelector<HTMLInputElement>(`input[data-test-id="${id}"]`)?.focus()
}

const handleAdd = async (expectedAccepted: boolean) => {
  addTestCase('', expectedAccepted)
  const added = currentTestCases.value[currentTestCases.value.length - 1]
  if (!added) return
  emit('update:selected', added.id)
  await focusTest(added.id)
}

const handleDelete = (id: string) => {
  removeTestCase(id)
  if (props.selected === id) emit('update:selected', null)
}

const update = (tc: DisplayedTest, patch: Partial<DisplayedTest>) => {
  const next = { ...tc, ...patch }
  updateTestCase(tc.id, next.input, next.expectedAccepted, next.expectedOutput, next.tmHeadEnd)
}

const valueOf = (e: Event) => (e.target as HTMLInputElement | HTMLSelectElement).value
</script>

<template>
  <div v-if="!visible" class="flex shrink-0 flex-col items-center border-l bg-card px-2 pt-2">
    <button type="button" class="icon-btn" :title="tr('Testfälle einblenden', 'Show test cases')" :aria-label="tr('Testfälle einblenden', 'Show test cases')" @click="emit('update:visible', true)">
      <PanelRightOpen />
    </button>
  </div>

  <aside v-else ref="panel" class="flex w-72 shrink-0 flex-col border-l bg-card text-sm max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-30" :aria-label="tr('Testfälle', 'Test cases')">
    <header class="flex h-12 shrink-0 items-center border-b pl-4 pr-2">
      <h2 class="mr-auto font-semibold">{{ tr('Testfälle', 'Test cases') }}</h2>
      <button type="button" class="icon-btn" :title="tr('Testfälle ausblenden', 'Hide test cases')" :aria-label="tr('Testfälle ausblenden', 'Hide test cases')" @click="emit('update:visible', false)">
        <PanelRightClose />
      </button>
    </header>

    <div v-if="type === 'PDA' && !readonly" class="flex items-center justify-between gap-3 border-b px-4 py-3">
      <label for="start-stack-symbol">{{ tr('Startsymbol im Keller', 'Start symbol on the stack') }}</label>
      <input
        id="start-stack-symbol"
        :value="getPDAStartStackSymbol()"
        class="field h-8 w-12 text-center font-mono"
        maxlength="1"
        autocomplete="off"
        @focus="($event.target as HTMLInputElement).select()"
        @change="emit('update:pdaStartStackSymbol', valueOf($event).trim() || '$')"
      />
    </div>

    <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-2 py-3">
      <section v-for="group in groups" :key="group.title" :aria-label="group.title">
        <div class="flex h-8 items-center justify-between pl-2">
          <h3 class="text-muted-foreground">{{ group.title }}</h3>
          <button
            v-if="!readonly"
            type="button"
            class="icon-btn"
            :title="tr(`Wort hinzufügen, das ${group.accepted ? 'akzeptiert' : 'abgelehnt'} werden soll`, `Add a word that should be ${group.accepted ? 'accepted' : 'rejected'}`)"
            :aria-label="tr(`Wort hinzufügen, das ${group.accepted ? 'akzeptiert' : 'abgelehnt'} werden soll`, `Add a word that should be ${group.accepted ? 'accepted' : 'rejected'}`)"
            @click="handleAdd(group.accepted)"
          >
            <Plus />
          </button>
        </div>

        <ul>
          <li
            v-for="tc in group.tests"
            :key="tc.id"
            class="cursor-pointer rounded-md px-2 transition-colors"
            :class="selected === tc.id ? 'bg-accent' : 'hover:bg-muted'"
            @click="emit('update:selected', tc.id)"
            @focusin="emit('update:selected', tc.id)"
          >
            <div class="flex h-9 items-center gap-2">
              <input
                :value="tc.input"
                :data-test-id="tc.id"
                class="h-7 min-w-0 flex-1 cursor-[inherit] rounded bg-transparent font-mono placeholder:text-muted-foreground focus:cursor-text"
                placeholder="ε"
                :aria-label="tr(`Testwort ${nameOf(tc)}`, `Test word ${nameOf(tc)}`)"
                autocomplete="off"
                spellcheck="false"
                :readonly="readonly"
                @input="update(tc, { input: valueOf($event) })"
                @keydown.enter.prevent="!readonly && handleAdd(group.accepted)"
              />
              <span v-if="type === 'TM' && selected !== tc.id && tc.expectedOutput" class="max-w-[45%] shrink-0 truncate font-mono text-muted-foreground">→ {{ tc.expectedOutput }}</span>
              <template v-if="resultOf(tc)">
                <Check v-if="resultOf(tc)!.passed" class="h-4 w-4 shrink-0 text-success" role="img" :aria-label="tr('Bestanden', 'Passed')" />
                <X v-else class="h-4 w-4 shrink-0 text-destructive" role="img" :aria-label="tr('Nicht bestanden', 'Failed')" />
              </template>
            </div>

            <div v-if="hasDetails(tc)" class="space-y-2.5 pb-2.5">
              <div v-if="type === 'TM'" class="space-y-1.5">
                <label class="flex items-center justify-between gap-3">
                  {{ tr('Band am Ende', 'Tape at the end') }}
                  <input
                    :value="tc.expectedOutput ?? ''"
                    class="field h-8 w-32 font-mono"
                    :placeholder="tr('leer', 'empty')"
                    autocomplete="off"
                    :readonly="readonly"
                    @input="update(tc, { expectedOutput: valueOf($event) })"
                  />
                </label>
                <label class="flex items-center justify-between gap-3">
                  {{ tr('Kopf am Ende', 'Head at the end') }}
                  <span v-if="readonly" class="w-32">{{ headEnds[tc.tmHeadEnd ?? 'start'] }}</span>
                  <select
                    v-else
                    :value="tc.tmHeadEnd ?? 'start'"
                    class="field h-8 w-32 px-1.5"
                    @change="update(tc, { tmHeadEnd: valueOf($event) as TMHeadEnd })"
                  >
                    <option v-for="(label, value) in headEnds" :key="value" :value="value">{{ label }}</option>
                  </select>
                </label>
              </div>

              <p v-if="resultOf(tc) && !resultOf(tc)!.passed" class="break-words leading-relaxed">{{ reasonOf(tc) }}</p>

              <div class="flex items-center">
                <button
                  v-if="explainable && resultOf(tc)"
                  type="button"
                  class="btn btn-outline mr-auto !h-8 !px-2.5"
                  :aria-label="tr(`${nameOf(tc)} erklären`, `Explain ${nameOf(tc)}`)"
                  @click="emit('explain', tc)"
                >
                  {{ tr('Erklären', 'Explain') }}
                </button>
                <template v-if="!readonly">
                  <button
                    type="button"
                    class="icon-btn ml-auto"
                    :title="tr(`Soll ${group.accepted ? 'abgelehnt' : 'akzeptiert'} werden`, `Should be ${group.accepted ? 'rejected' : 'accepted'}`)"
                    :aria-label="tr(`${nameOf(tc)} soll ${group.accepted ? 'abgelehnt' : 'akzeptiert'} werden`, `${nameOf(tc)} should be ${group.accepted ? 'rejected' : 'accepted'}`)"
                    @click="update(tc, { expectedAccepted: !group.accepted })"
                  >
                    <ArrowDownUp />
                  </button>
                  <button
                    type="button"
                    class="icon-btn hover:!text-destructive"
                    :title="tr('Testfall löschen', 'Delete test case')"
                    :aria-label="tr(`${nameOf(tc)} löschen`, `Delete ${nameOf(tc)}`)"
                    @click.stop="handleDelete(tc.id)"
                  >
                    <Trash2 />
                  </button>
                </template>
              </div>
            </div>
          </li>
        </ul>
        <button v-if="!group.tests.length" type="button" class="h-9 w-full rounded-md px-2 text-left hover:bg-muted" @click="handleAdd(group.accepted)">
          {{ tr('Wort hinzufügen', 'Add a word') }}
        </button>
      </section>
    </div>
  </aside>
</template>
