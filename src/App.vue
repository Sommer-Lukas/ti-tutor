<!--
  App.vue — Root application component and main orchestrator.

  Responsibilities:
   - Renders the top bar, sidebar, editor canvas, test panel, and simulation
     controls depending on the current mode (normal editing vs. exercise).
   - Owns all simulation lifecycle state (start / step / stop / run-all-tests).
   - Shows modals (validation, guide, exercise completion popup).
   - Registers global keyboard shortcuts (F5, F10, Shift+F5, space, arrows).
-->

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'

// -- Icon imports (lucide-vue-next) ----------------------------------------
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CircleHelp,
  FileText,
  Lightbulb,
  MessageCircle,
  Play,
  Plus,
  Settings,
  X,
} from 'lucide-vue-next'

// -- Child components ------------------------------------------------------
import AppDialog from '@/components/AppDialog.vue'
import ExplainPanel from '@/components/ExplainPanel.vue'
import HelpDialog from '@/components/HelpDialog.vue'
import AppSidebar from '@/components/AppSidebar.vue'
import EditorCanvas from '@/components/EditorCanvas.vue'
import TestPanel from '@/components/TestPanel.vue'
import SimulationControls from '@/components/SimulationControls.vue'
import SimulationStepBar from '@/components/SimulationStepBar.vue'
import SimulationTreePanel from '@/components/SimulationTreePanel.vue'
import ExerciseListView from '@/components/ExerciseListView.vue'
import DarkModeToggle from '@/components/DarkModeToggle.vue'
import SettingsDialog from '@/components/SettingsDialog.vue'

// -- Store / library imports -----------------------------------------------
import {
  currentProject,
  validationResult,
  currentTestCases,
  projects,
  getPDAStartStackSymbol,
  updatePDAStartStackSymbol,
} from '@/lib/automatonStore'
import {
  exerciseModeActive,
  exerciseBrowsing,
  activeExercise,
  activeExerciseId,
  backToExerciseList,
  markExerciseCompleted,
  isExerciseCompleted,
  exerciseStates,
  exerciseTransitions,
  enterExerciseMode,
} from '@/lib/exerciseStore'
import { AUTOMATON_TYPES } from '@/lib/automatonTypes'
import { AutomatonSimulator } from '@/lib/automatonSimulator'
import type { SimulationResult } from '@/lib/automatonSimulator'
import { usePlayback } from '@/lib/playback'
import { buildRun, decidingStates } from '@/lib/run'
import type { Run } from '@/lib/run'
import { openFromAddress } from '@/lib/deepLink'
import { aiSettings, aiState, detectSupport, isReady, support } from '@/lib/ai/engine'
import type { TestInput } from '@/lib/ai/facts'
import { checkExercise } from '@/lib/ai/tutor'

// ---------------------------------------------------------------------------
// UI state
// ---------------------------------------------------------------------------

// Small screens start with the canvas in full view.
const isWide = typeof window === 'undefined' || window.innerWidth >= 1024
const isSidebarOpen = ref(isWide)
const rightPanelOpen = ref(isWide)
const showValidationModal = ref(false)
const showGuideModal = ref(false)
const showSettings = ref(false)
/** Toggles the floating exercise-description overlay on the canvas. */
const showExerciseDescription = ref(false)
/** Controls the "Geschafft!" (completed) celebration popup. */
const exerciseCompleteToast = ref(false)

// ---------------------------------------------------------------------------
// Simulation state
// ---------------------------------------------------------------------------

const isSimulating = ref(false)
const currentRun = shallowRef<Run | null>(null)
const playback = usePlayback(() => (currentRun.value?.frames.length ?? 1) - 1)
/** Aggregated results from the last "Run All Tests" invocation. */
const allTestResults = ref<Array<SimulationResult & { expected: boolean; passed: boolean }>>([])
/** ID of the test case selected for single-step simulation. */
const selectedTestCase = ref<string | null>(null)

// ---------------------------------------------------------------------------
// Explanations
// ---------------------------------------------------------------------------

const explainedTest = ref<TestInput | null>(null)
/** The chat stays mounted once opened, so closing it keeps the conversation. */
const chatUsed = ref(false)
const chatOpen = ref(false)
const showsChat = computed(() => chatOpen.value && !explainedTest.value && !isSimulating.value)

const toggleChat = () => {
  if (showsChat.value) {
    chatOpen.value = false
    return
  }
  if (isSimulating.value) stopSimulation()
  explainedTest.value = null
  chatUsed.value = true
  chatOpen.value = true
}

const chat = ref<InstanceType<typeof ExplainPanel> | null>(null)
/** Shows the next hint for the exercise in the chat. */
const showTip = async () => {
  if (!showsChat.value) toggleChat()
  await nextTick()
  chat.value?.showTutorStep()
}

const highlightedStates = ref<string[]>([])

const testInputs = computed<TestInput[]>(() =>
  isExerciseWorking.value ? exerciseTestCasesWithIds.value : currentTestCases.value,
)

const explain = async ({ input, expectedAccepted, expectedOutput, tmHeadEnd }: TestInput) => {
  explainedTest.value = { input, expectedAccepted, expectedOutput, tmHeadEnd }
  await detectSupport()
  // Without a model the panel shows the simulator's facts; offer the download once more.
  if (support.value === 'yes' && !isReady.value && !aiState.target) showSettings.value = true
}

watch(
  () => aiSettings.enabled,
  (enabled) => {
    if (enabled) return
    explainedTest.value = null
    chatUsed.value = false
    chatOpen.value = false
  },
)

// ---------------------------------------------------------------------------
// Computed properties
// ---------------------------------------------------------------------------

const hasProjects = computed(() => projects.value.length > 0)

/** True when the user is actively building an exercise (not just browsing). */
const isExerciseWorking = computed(
  () => exerciseModeActive.value && !exerciseBrowsing.value && activeExercise.value !== null,
)

/** True when the editor canvas should be rendered (project exists or exercising). */
const showEditor = computed(() => hasProjects.value || isExerciseWorking.value)

/** Words outside the exercise's own list that went wrong with an earlier version of the automaton. */
const foundTests = ref<TestInput[]>([])
const addFoundTest = (test: TestInput) => {
  const known = [...(activeExercise.value?.testCases ?? []), ...foundTests.value]
  if (!known.some((t) => t.input === test.input)) foundTests.value.push(test)
}
/** The listed words pass, but another one does not. */
const hasHiddenError = ref(false)

/**
 * Maps exercise test cases to the same shape expected by `TestPanel`,
 * generating stable synthetic IDs.
 */
const exerciseTestCasesWithIds = computed(() => {
  if (!activeExercise.value) return []
  return [...activeExercise.value.testCases, ...foundTests.value].map((tc, idx) => ({
    id: `ex-tc-${idx}`,
    input: tc.input,
    expectedAccepted: tc.expectedAccepted,
    expectedOutput: tc.expectedOutput,
    tmHeadEnd: tc.tmHeadEnd,
  }))
})

// ---------------------------------------------------------------------------
// Watchers
// ---------------------------------------------------------------------------

/** Reset simulation state whenever the active project changes. */
watch(
  () => currentProject.value?.id,
  (newId, oldId) => {
    if (newId !== oldId) {
      console.log('Project switched, resetting simulation state')
      stopSimulation()
      allTestResults.value = []
      selectedTestCase.value = null
      explainedTest.value = null
    }
  },
)

/**
 * Results describe the automaton that was tested, so they disappear once it
 * changes. Moving states or bending lines makes no difference. Synchronous,
 * because a test run can directly follow a change.
 */
watch(
  () => {
    const project = currentProject.value
    return JSON.stringify([
      project?.pdaConfig,
      project?.states.map((s) => [s.id, s.isStart, s.isFinal]),
      project?.transitions.map((t) => ({ ...t, curve: undefined, loop: undefined })),
    ])
  },
  () => {
    if (allTestResults.value.length) allTestResults.value = []
    hasHiddenError.value = false
  },
  { flush: 'sync' },
)

/** Open the exercise description panel when an exercise starts. */
watch(
  () => activeExerciseId.value,
  async (newId) => {
    foundTests.value = []
    if (newId) {
      // Loading the exercise also triggers the auto-close watcher below.
      await nextTick()
      showExerciseDescription.value = true
    }
  },
)

/**
 * Auto-close the exercise description overlay whenever the user modifies
 * states or transitions (i.e. starts interacting with the canvas).
 */
watch(
  [exerciseStates, exerciseTransitions],
  () => {
    if (showExerciseDescription.value) {
      showExerciseDescription.value = false
    }
  },
  { deep: true },
)

/** Also close the description when a simulation begins. */
watch(isSimulating, (val) => {
  if (val && showExerciseDescription.value) {
    showExerciseDescription.value = false
  }
})

/** Summarised validation status for the badge in the top bar. */
const validationStatus = computed(() => {
  if (!hasProjects.value) return 'valid'
  if (validationResult.value.errors.length > 0) return 'error'
  if (validationResult.value.warnings.length > 0) return 'warning'
  return 'valid'
})

const hasValidationErrors = computed(() => {
  return validationResult.value.errors.length > 0
})

/** Determines whether the "Run All Tests" button should be enabled. */
const canRunTests = computed(() => {
  if (isExerciseWorking.value) {
    return !hasValidationErrors.value && !isSimulating.value && exerciseTestCasesWithIds.value.length > 0
  }
  return (
    hasProjects.value &&
    !hasValidationErrors.value &&
    !isSimulating.value &&
    currentTestCases.value.length > 0
  )
})

/** Determines whether a single-step simulation can be started. */
const canStartSimulation = computed(() => {
  if (isExerciseWorking.value) {
    return !hasValidationErrors.value && selectedTestCase.value !== null && !isSimulating.value
  }
  return (
    hasProjects.value &&
    !hasValidationErrors.value &&
    selectedTestCase.value !== null &&
    !isSimulating.value
  )
})

/** What the canvas shows: the states of the current step and the transitions leading there. */
const currentFrame = computed(() => currentRun.value?.frames[playback.index.value] ?? null)
const shownMoves = computed(() => {
  const from = playback.movingFrom.value
  return (from === null ? currentFrame.value : currentRun.value?.frames[from + 1])?.moves
})
const outcome = computed(() => {
  if (!currentRun.value || !playback.isAtEnd.value) return null
  return currentRun.value.accepted ? 'accepted' : 'rejected'
})
const shownStates = computed(() =>
  currentRun.value && outcome.value === 'accepted'
    ? decidingStates(currentRun.value, currentProject.value.states)
    : currentFrame.value?.states,
)

/** Aggregated pass/fail statistics from the last test run. */
const testSummary = computed(() => {
  if (allTestResults.value.length === 0) return null

  const passed = allTestResults.value.filter((r) => r.passed).length
  const failed = allTestResults.value.filter((r) => !r.passed).length
  const total = allTestResults.value.length

  return { passed, failed, total }
})

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/**
 * Begin a step-by-step simulation for the currently selected test case.
 */
const startSimulation = () => {
  if (!showEditor.value) return

  if (hasValidationErrors.value) return

  if (!selectedTestCase.value) return

  // Find test case in exercise mode or normal mode
  const testCaseSource = isExerciseWorking.value ? exerciseTestCasesWithIds.value : currentTestCases.value
  const testCase = testCaseSource.find((tc) => tc.id === selectedTestCase.value)
  if (!testCase) return

  // Pass PDA config to simulator
  const pdaConfig =
    currentProject.value.type === 'PDA' ? { startStackSymbol: getPDAStartStackSymbol() } : undefined

  const simulator = new AutomatonSimulator(
    currentProject.value.states,
    currentProject.value.transitions,
    currentProject.value.type,
    pdaConfig,
  )

  const result = simulator.simulate(testCase.input, {
    // Without an expected output the simulator would refuse to run the machine.
    expectedOutput: testCase.expectedOutput ?? '',
    tmHeadEnd: testCase.tmHeadEnd,
  })
  if (!result.steps.length) return
  currentRun.value = buildRun(currentProject.value, result)
  playback.reset()
  isSimulating.value = true
  // With reduced motion nothing starts to move by itself.
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) playback.play()
}

/** Advance one step or close the simulation if already at the end. */
const stepSimulation = () => {
  if (playback.position.value >= (currentRun.value?.frames.length ?? 1) - 1) stopSimulation()
  else playback.next()
}

/** Ends the current simulation. */
const stopSimulation = () => {
  isSimulating.value = false
  currentRun.value = null
  playback.reset()
}

/**
 * Execute all test cases at once and display aggregated results.
 * In exercise mode, a full pass triggers the completion popup.
 */
const runAllTests = () => {
  if (!showEditor.value) return

  if (hasValidationErrors.value) return

  // Get test cases from exercise or normal mode
  const testSource = isExerciseWorking.value ? exerciseTestCasesWithIds.value : currentTestCases.value

  if (testSource.length === 0) {
    console.warn('No test cases available')
    return
  }

  // Pass PDA config to simulator
  const pdaConfig =
    currentProject.value.type === 'PDA' ? { startStackSymbol: getPDAStartStackSymbol() } : undefined

  const simulator = new AutomatonSimulator(
    currentProject.value.states,
    currentProject.value.transitions,
    currentProject.value.type,
    pdaConfig,
  )

  const testsWithExpectations = testSource.map((tc) => ({
    input: tc.input,
    expected: tc.expectedAccepted,
    expectedOutput: tc.expectedOutput,
    tmHeadEnd: tc.tmHeadEnd,
  }))

  allTestResults.value = simulator.runTests(testsWithExpectations)

  // The first failed test opens, so its reason is visible right away.
  const failed = testSource.filter((_, i) => !allTestResults.value[i]!.passed)
  // The panel lists the words to be accepted first.
  const first = failed.find((tc) => tc.expectedAccepted) ?? failed[0]
  if (first) selectedTestCase.value = first.id

  // The listed words are only samples: another word may still go wrong.
  hasHiddenError.value = false
  if (isExerciseWorking.value && activeExerciseId.value && !failed.length) {
    const { test } = checkExercise(activeExerciseId.value, currentProject.value)
    if (test) {
      addFoundTest(test)
      runAllTests()
      hasHiddenError.value = true
      return
    }
  }

  // If every test passes in exercise mode, mark the exercise as completed.
  if (isExerciseWorking.value && activeExerciseId.value) {
    const allPassed = allTestResults.value.every((r) => r.passed)
    if (allPassed && allTestResults.value.length > 0) {
      markExerciseCompleted(activeExerciseId.value)
      exerciseCompleteToast.value = true
    }
  }

  console.log('All test results:', allTestResults.value)
  console.log(`Passed: ${testSummary.value?.passed}/${testSummary.value?.total}`)
  console.log(`Failed: ${testSummary.value?.failed}/${testSummary.value?.total}`)
}

const toggleValidationModal = () => {
  if (!showEditor.value) return
  showValidationModal.value = !showValidationModal.value
}

const closeValidationModal = () => {
  showValidationModal.value = false
}

const toggleGuideModal = () => {
  if (!showEditor.value) return
  showGuideModal.value = !showGuideModal.value
}

const closeGuideModal = () => {
  showGuideModal.value = false
}

// ---------------------------------------------------------------------------
// Keyboard shortcuts
// ---------------------------------------------------------------------------

const handleKeyDown = (e: KeyboardEvent) => {
  if (!showEditor.value) return

  // Shift+F5 - Stop Simulation
  if (e.shiftKey && e.key === 'F5') {
    e.preventDefault()
    if (isSimulating.value) {
      stopSimulation()
    }
    return
  }

  // F5 - Start Simulation
  if (e.key === 'F5') {
    e.preventDefault()
    if (canStartSimulation.value) {
      startSimulation()
    }
    return
  }

  // Space and arrow keys - Playback
  const target = e.target as HTMLElement | null
  const isTyping = target?.closest?.('dialog, textarea, select, input:not([type="range"])')
  if (isSimulating.value && !isTyping && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const action = {
      ' ': target?.closest?.('button') ? undefined : playback.isPlaying.value ? playback.pause : playback.play,
      ArrowLeft: playback.previous,
      ArrowRight: playback.next,
    }[e.key]
    if (action) {
      e.preventDefault()
      action()
      return
    }
  }

  // F10 - Step Simulation
  if (e.key === 'F10') {
    e.preventDefault()
    if (isSimulating.value) {
      stepSimulation()
    }
    return
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', handleKeyDown)
}

/** Explains why testing is not possible yet; empty when everything is ready. */
const blockedReason = computed(() => {
  const count = validationResult.value.errors.length
  if (count > 0) return `${count === 1 ? 'Ein Fehler verhindert' : `${count} Fehler verhindern`} den Start.`
  const tests = isExerciseWorking.value ? exerciseTestCasesWithIds.value : currentTestCases.value
  if (tests.length === 0) return 'Lege zuerst einen Testfall an.'
  if (!selectedTestCase.value) return 'Wähle einen Testfall, um ihn Schritt für Schritt zu simulieren.'
  return ''
})

const validationLabel = computed(() => {
  const { errors, warnings } = validationResult.value
  if (errors.length) return `${errors.length} Fehler`
  if (warnings.length) return `${warnings.length} ${warnings.length === 1 ? 'Hinweis' : 'Hinweise'}`
  return 'Gültig'
})

const leaveExercise = () => {
  backToExerciseList()
  allTestResults.value = []
  selectedTestCase.value = null
}

// Pages outside the editor link to exercises and example automata.
onMounted(openFromAddress)

/** Programmatically opens the sidebar and dispatches a custom event to show the new-project dialog. */
const triggerNewProject = () => {
  isSidebarOpen.value = true
  setTimeout(() => {
    const event = new CustomEvent('open-new-automaton-dialog')
    window.dispatchEvent(event)
  }, 100)
}
</script>

<template>
  <div class="flex h-screen w-full overflow-hidden">
    <AppSidebar v-if="!exerciseModeActive" v-model:is-open="isSidebarOpen" />

    <main class="flex h-full min-w-0 flex-1 flex-col">
      <!-- The exercise list brings its own header -->
      <header
        v-if="!(exerciseModeActive && exerciseBrowsing)"
        class="flex h-14 shrink-0 items-center gap-2 border-b bg-card px-4"
      >
        <template v-if="showEditor">
          <button v-if="isExerciseWorking" type="button" class="btn btn-ghost -ml-1 !px-2.5" @click="leaveExercise">
            <ArrowLeft />Aufgaben
          </button>
          <h1 class="min-w-0 truncate font-semibold">{{ isExerciseWorking ? activeExercise?.title : currentProject.name }}</h1>
          <span class="shrink-0 text-sm text-muted-foreground" :title="AUTOMATON_TYPES[currentProject.type].name">
            {{ AUTOMATON_TYPES[currentProject.type].shortName }}
          </span>
          <span
            v-if="activeExerciseId && isExerciseWorking && isExerciseCompleted(activeExerciseId)"
            class="flex shrink-0 items-center gap-1 pl-2 text-sm font-medium text-success max-md:hidden"
          >
            <Check class="h-4 w-4" />Bestanden
          </span>

          <button
            type="button"
            class="tool ml-auto font-medium"
            :class="{
              'text-success': validationStatus === 'valid',
              'text-destructive': validationStatus === 'error',
              'text-warning': validationStatus === 'warning',
            }"
            title="Validierung anzeigen"
            @click="toggleValidationModal"
          >
            <Check v-if="validationStatus === 'valid'" />
            <X v-else-if="validationStatus === 'error'" />
            <AlertTriangle v-else />
            {{ validationLabel }}
          </button>
          <button
            v-if="isExerciseWorking"
            type="button"
            class="tool"
            :class="{ 'is-on': showExerciseDescription }"
            :aria-expanded="showExerciseDescription"
            @click="showExerciseDescription = !showExerciseDescription"
          >
            <FileText />Aufgabe
          </button>
          <button v-if="isExerciseWorking && aiSettings.enabled" type="button" class="tool" title="Nächster Tipp zu dieser Aufgabe" @click="showTip">
            <Lightbulb />Tipp
          </button>
          <button v-if="aiSettings.enabled" type="button" class="tool" :class="{ 'is-on': showsChat }" :aria-pressed="showsChat" @click="toggleChat">
            <MessageCircle />Chat
          </button>
          <button type="button" class="icon-btn" title="Bedienung" aria-label="Bedienung" @click="toggleGuideModal"><CircleHelp /></button>
        </template>
        <h1 v-else class="mr-auto text-muted-foreground">Kein Projekt geöffnet</h1>
        <button type="button" class="icon-btn" title="Einstellungen" aria-label="Einstellungen" @click="showSettings = true"><Settings /></button>
        <DarkModeToggle />
      </header>

      <ExerciseListView v-if="exerciseModeActive && exerciseBrowsing" />

      <!-- No project yet -->
      <div v-else-if="!showEditor" class="flex flex-1 items-center justify-center px-6">
        <div class="max-w-md">
          <h2 class="text-xl font-semibold">Willkommen bei Stateflow</h2>
          <p class="mt-2 leading-relaxed text-muted-foreground">
            Zeichne endliche Automaten, Kellerautomaten und Turingmaschinen, simuliere sie Schritt für Schritt und prüfe sie
            mit eigenen Testfällen.
          </p>
          <div class="mt-5 flex flex-wrap gap-2">
            <button type="button" class="btn btn-primary" @click="triggerNewProject"><Plus />Neuen Automaten erstellen</button>
            <button type="button" class="btn btn-outline" @click="enterExerciseMode()">Aufgaben ansehen</button>
          </div>
          <p class="mt-5 text-sm text-muted-foreground">
            Neu in der Automatentheorie? <a class="link" href="/automaten">Grundlagen lesen</a>
          </p>
        </div>
      </div>

      <template v-else>
        <SimulationStepBar v-if="currentRun" :run="currentRun" :index="playback.index.value" />

        <div class="relative flex min-h-0 flex-1 overflow-hidden">
          <EditorCanvas
            class="min-w-0 flex-1"
            :current-simulation-state="shownStates"
            :outcome="outcome"
            :moves="shownMoves"
            :progress="playback.movingFrom.value === null ? null : playback.progress.value"
            :is-simulating="isSimulating"
            :highlighted-states="highlightedStates"
          />

          <section
            v-if="isExerciseWorking && showExerciseDescription"
            class="floating absolute left-3 top-16 z-30 max-h-[70%] w-[min(24rem,calc(100%-1.5rem))] flex-col !items-stretch overflow-y-auto !p-4"
            aria-label="Aufgabenstellung"
          >
            <div class="flex items-start justify-between gap-2">
              <h2 class="font-semibold">Aufgabenstellung</h2>
              <button type="button" class="icon-btn -mr-1.5 -mt-1.5" aria-label="Schließen" @click="showExerciseDescription = false"><X /></button>
            </div>
            <p class="whitespace-pre-line text-sm leading-relaxed">{{ activeExercise?.description }}</p>
            <details v-if="activeExercise?.hint" class="mt-3 text-sm" open>
              <summary class="cursor-pointer font-medium">Hinweis</summary>
              <p class="mt-1 leading-relaxed text-muted-foreground">{{ activeExercise.hint }}</p>
            </details>
          </section>

          <TestPanel
            v-show="!isSimulating && !explainedTest && !chatOpen"
            v-model:selected="selectedTestCase"
            v-model:visible="rightPanelOpen"
            :simulation-results="allTestResults"
            :readonly="isExerciseWorking"
            :exercise-test-cases="isExerciseWorking ? exerciseTestCasesWithIds : undefined"
            :exercise-automaton-type="isExerciseWorking ? activeExercise?.type : undefined"
            :explainable="aiSettings.enabled"
            @update:pda-start-stack-symbol="updatePDAStartStackSymbol(currentProject.id, $event)"
            @explain="explain"
          />
          <ExplainPanel
            v-if="explainedTest"
            v-show="!isSimulating"
            :test="explainedTest"
            :tests="testInputs"
            :exercise="isExerciseWorking && activeExercise ? activeExercise : undefined"
            @close="explainedTest = null"
            @highlight="highlightedStates = $event"
            @open-settings="showSettings = true"
            @applied="runAllTests"
          />
          <ExplainPanel
            v-if="chatUsed"
            ref="chat"
            v-show="showsChat"
            :tests="testInputs"
            :exercise="isExerciseWorking && activeExercise ? activeExercise : undefined"
            @close="chatOpen = false"
            @found="addFoundTest"
            @highlight="highlightedStates = $event"
            @open-settings="showSettings = true"
          />

          <SimulationTreePanel v-if="currentRun" :run="currentRun" :index="playback.index.value" @seek="playback.seek" />
        </div>

        <!-- Test and simulation controls -->
        <footer class="flex min-h-14 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-t bg-card px-4 py-2.5 text-sm">
          <template v-if="!isSimulating">
            <div class="flex gap-2">
              <button type="button" class="btn btn-primary" :disabled="!canRunTests" @click="runAllTests">Alle testen</button>
              <button type="button" class="btn btn-outline" title="Start (F5)" :disabled="!canStartSimulation" @click="startSimulation">
                <Play />Simulieren
              </button>
            </div>
            <p v-if="testSummary" class="font-medium" :class="testSummary.failed ? 'text-destructive' : 'text-success'" role="status">
              {{ testSummary.passed }} von {{ testSummary.total }} bestanden
            </p>
            <p v-if="hasHiddenError">Die vorgegebenen Wörter stimmen, aber ein weiteres noch nicht. Es steht jetzt bei den Testfällen.</p>
            <p v-if="blockedReason && (hasValidationErrors || !testSummary)" class="text-muted-foreground">
              {{ blockedReason }}
              <button v-if="hasValidationErrors" type="button" class="font-medium text-foreground underline underline-offset-4" @click="toggleValidationModal">
                Anzeigen
              </button>
            </p>
          </template>

          <SimulationControls v-else-if="currentRun" :run="currentRun" :playback="playback" @stop="stopSimulation" />
        </footer>
      </template>
    </main>

    <AppDialog :open="exerciseCompleteToast" title="Geschafft!" width="24rem" @close="exerciseCompleteToast = false">
      <p class="text-sm">Dein Automat besteht alle Tests.</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" @click="exerciseCompleteToast = false">Weiter ansehen</button>
        <button type="button" class="btn btn-primary" autofocus @click="exerciseCompleteToast = false; leaveExercise()">Zurück zu den Aufgaben</button>
      </template>
    </AppDialog>

    <AppDialog :open="showValidationModal && showEditor" title="Validierung" width="34rem" @close="closeValidationModal">
      <p v-if="validationStatus === 'valid'" class="flex items-center gap-2 text-sm">
        <Check class="h-4 w-4 text-success" />Keine Fehler oder Hinweise gefunden.
      </p>
      <ul v-else class="divide-y text-sm leading-relaxed">
        <li v-for="(error, i) in validationResult.errors" :key="`e${i}`" class="flex gap-2.5 py-2.5 first:pt-0">
          <X class="mt-1 h-4 w-4 shrink-0 text-destructive" aria-label="Fehler" />
          {{ error.message }}
        </li>
        <li v-for="(warning, i) in validationResult.warnings" :key="`w${i}`" class="flex gap-2.5 py-2.5 first:pt-0">
          <AlertTriangle class="mt-1 h-4 w-4 shrink-0 text-warning" aria-label="Hinweis" />
          {{ warning.message }}
        </li>
      </ul>
    </AppDialog>

    <SettingsDialog :open="showSettings" @close="showSettings = false" />

    <HelpDialog :open="showGuideModal && showEditor" :type="currentProject.type" @close="closeGuideModal" />
  </div>
</template>
