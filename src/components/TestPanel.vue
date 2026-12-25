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
    { accepted: true, title: 'Soll akzeptiert werden', tests: tests.value.filter((t) => t.expectedAccepted) },
    { accepted: false, title: 'Soll abgelehnt werden', tests: tests.value.filter((t) => !t.expectedAccepted) },
  ].filter((group) => !props.readonly || group.tests.length),
)

const resultOf = (tc: DisplayedTest) =>
  props.simulationResults?.find((r) => r.input === tc.input && r.expected === tc.expectedAccepted)
const reasonOf = (tc: DisplayedTest) => collectFacts(currentProject.value, tc).reason

const nameOf = (tc: DisplayedTest) => (tc.input ? `„${tc.input}“` : 'leeres Wort')
const hasDetails = (tc: DisplayedTest) =>
  props.selected === tc.id && (!props.readonly || type.value === 'TM' || !!resultOf(tc))

const HEAD_ENDS: Record<TMHeadEnd, string> = { start: 'erstes Symbol', end: 'letztes Symbol', any: 'beliebig' }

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
    <button type="button" class="icon-btn" title="Testfälle einblenden" aria-label="Testfälle einblenden" @click="emit('update:visible', true)">
      <PanelRightOpen />
    </button>
  </div>

  <aside v-else ref="panel" class="flex w-72 shrink-0 flex-col border-l bg-card text-sm max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-30" aria-label="Testfälle">
    <header class="flex h-12 shrink-0 items-center border-b pl-4 pr-2">
      <h2 class="mr-auto font-semibold">Testfälle</h2>
      <button type="button" class="icon-btn" title="Testfälle ausblenden" aria-label="Testfälle ausblenden" @click="emit('update:visible', false)">
        <PanelRightClose />
      </button>
    </header>

    <div v-if="type === 'PDA' && !readonly" class="flex items-center justify-between gap-3 border-b px-4 py-3">
      <label for="start-stack-symbol">Startsymbol im Keller</label>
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
            :title="`Wort hinzufügen, das ${group.accepted ? 'akzeptiert' : 'abgelehnt'} werden soll`"
            :aria-label="`Wort hinzufügen, das ${group.accepted ? 'akzeptiert' : 'abgelehnt'} werden soll`"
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
                :aria-label="`Testwort ${nameOf(tc)}`"
                autocomplete="off"
                spellcheck="false"
                :readonly="readonly"
                @input="update(tc, { input: valueOf($event) })"
                @keydown.enter.prevent="!readonly && handleAdd(group.accepted)"
              />
              <span v-if="type === 'TM' && selected !== tc.id && tc.expectedOutput" class="max-w-[45%] shrink-0 truncate font-mono text-muted-foreground">→ {{ tc.expectedOutput }}</span>
              <template v-if="resultOf(tc)">
                <Check v-if="resultOf(tc)!.passed" class="h-4 w-4 shrink-0 text-success" role="img" aria-label="Bestanden" />
                <X v-else class="h-4 w-4 shrink-0 text-destructive" role="img" aria-label="Nicht bestanden" />
              </template>
            </div>

            <div v-if="hasDetails(tc)" class="space-y-2.5 pb-2.5">
              <div v-if="type === 'TM'" class="space-y-1.5">
                <label class="flex items-center justify-between gap-3">
                  Band am Ende
                  <input
                    :value="tc.expectedOutput ?? ''"
                    class="field h-8 w-32 font-mono"
                    placeholder="leer"
                    autocomplete="off"
                    :readonly="readonly"
                    @input="update(tc, { expectedOutput: valueOf($event) })"
                  />
                </label>
                <label class="flex items-center justify-between gap-3">
                  Kopf am Ende
                  <span v-if="readonly" class="w-32">{{ HEAD_ENDS[tc.tmHeadEnd ?? 'start'] }}</span>
                  <select
                    v-else
                    :value="tc.tmHeadEnd ?? 'start'"
                    class="field h-8 w-32 px-1.5"
                    @change="update(tc, { tmHeadEnd: valueOf($event) as TMHeadEnd })"
                  >
                    <option v-for="(label, value) in HEAD_ENDS" :key="value" :value="value">{{ label }}</option>
                  </select>
                </label>
              </div>

              <p v-if="resultOf(tc) && !resultOf(tc)!.passed" class="break-words leading-relaxed">{{ reasonOf(tc) }}</p>

              <div class="flex items-center">
                <button
                  v-if="explainable && resultOf(tc)"
                  type="button"
                  class="btn btn-outline mr-auto !h-8 !px-2.5"
                  :aria-label="`${nameOf(tc)} erklären`"
                  @click="emit('explain', tc)"
                >
                  Erklären
                </button>
                <template v-if="!readonly">
                  <button
                    type="button"
                    class="icon-btn ml-auto"
                    :title="`Soll ${group.accepted ? 'abgelehnt' : 'akzeptiert'} werden`"
                    :aria-label="`${nameOf(tc)} soll ${group.accepted ? 'abgelehnt' : 'akzeptiert'} werden`"
                    @click="update(tc, { expectedAccepted: !group.accepted })"
                  >
                    <ArrowDownUp />
                  </button>
                  <button
                    type="button"
                    class="icon-btn hover:!text-destructive"
                    title="Testfall löschen"
                    :aria-label="`${nameOf(tc)} löschen`"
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
          Wort hinzufügen
        </button>
      </section>
    </div>
  </aside>
</template>
