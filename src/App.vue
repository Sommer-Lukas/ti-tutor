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
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'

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
  Share2,
  X,
} from 'lucide-vue-next'

// -- Child components ------------------------------------------------------
import AppDialog from '@/components/AppDialog.vue'
import ExplainPanel from '@/components/ExplainPanel.vue'
import HelpDialog from '@/components/HelpDialog.vue'
import ShareDialog from '@/components/ShareDialog.vue'
import AppSidebar from '@/components/AppSidebar.vue'
import EditorCanvas from '@/components/EditorCanvas.vue'
import TestPanel from '@/components/TestPanel.vue'
import SimulationControls from '@/components/SimulationControls.vue'
import SimulationStepBar from '@/components/SimulationStepBar.vue'
import SimulationTreePanel from '@/components/SimulationTreePanel.vue'
import ExerciseListView from '@/components/ExerciseListView.vue'
import DarkModeToggle from '@/components/DarkModeToggle.vue'
import LanguageToggle from '@/components/LanguageToggle.vue'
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
import { openFromAddress, openSharedAutomaton } from '@/lib/deepLink'
import { aiSettings, aiState, detectSupport, isReady, support } from '@/lib/ai/engine'
import type { TestInput } from '@/lib/ai/facts'
import { checkExercise, sizeOf } from '@/lib/ai/tutor'
import { tr } from '@/lib/i18n'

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

/** Shown once an exercise is solved: whether it works with fewer states. */
const sizeNote = computed(() => {
  const size = exerciseCompleteToast.value && activeExerciseId.value ? sizeOf(activeExerciseId.value, currentProject.value) : null
  if (!size) return ''
  if (size.used <= size.smallest) return tr(`Mit weniger als ${size.smallest} Zuständen geht es nicht.`, `It cannot be done with fewer than ${size.smallest} states.`)
  return tr(`Er braucht ${size.used} Zustände, es geht auch mit ${size.smallest}. Ein Fangzustand zählt nicht mit.`, `It uses ${size.used} states, but ${size.smallest} are enough. A trap state is not counted.`)
})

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
  if (count > 0) {
    return count === 1
      ? tr('Ein Fehler verhindert den Start.', 'An error prevents the start.')
      : tr(`${count} Fehler verhindern den Start.`, `${count} errors prevent the start.`)
  }
  const tests = isExerciseWorking.value ? exerciseTestCasesWithIds.value : currentTestCases.value
  if (tests.length === 0) return tr('Lege zuerst einen Testfall an.', 'Add a test case first.')
  if (!selectedTestCase.value) return tr('Wähle einen Testfall, um ihn Schritt für Schritt zu simulieren.', 'Select a test case to simulate it step by step.')
  return ''
})

const validationLabel = computed(() => {
  const { errors, warnings } = validationResult.value
  if (errors.length) return tr(`${errors.length} Fehler`, `${errors.length} ${errors.length === 1 ? 'error' : 'errors'}`)
  if (warnings.length) return tr(`${warnings.length} ${warnings.length === 1 ? 'Hinweis' : 'Hinweise'}`, `${warnings.length} ${warnings.length === 1 ? 'warning' : 'warnings'}`)
  return tr('Gültig', 'Valid')
})

const leaveExercise = () => {
  backToExerciseList()
  allTestResults.value = []
  selectedTestCase.value = null
}

// Pages outside the editor link to exercises and example automata.
const showShare = ref(false)
const linkError = ref('')
const openShare = () => (showShare.value = true)
/** Also runs when a link is pasted into the address of the open page. */
const openLink = async () => {
  try {
    await openSharedAutomaton()
  } catch (error) {
    linkError.value = error instanceof Error ? error.message : String(error)
  }
}
onMounted(async () => {
  window.addEventListener('open-share-dialog', openShare)
  window.addEventListener('hashchange', openLink)
  await openFromAddress()
  await openLink()
})
onUnmounted(() => {
  window.removeEventListener('open-share-dialog', openShare)
  window.removeEventListener('hashchange', openLink)
})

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
        class="flex h-14 shrink-0 items-center gap-2 border-b bg-card px-4 max-md:gap-1 max-md:px-2"
      >
        <template v-if="showEditor">
          <button v-if="isExerciseWorking" type="button" class="btn btn-ghost -ml-1 !px-2.5" @click="leaveExercise">
            <ArrowLeft /><span class="max-md:sr-only">{{ tr('Aufgaben', 'Exercises') }}</span>
          </button>
          <h1 class="min-w-0 truncate font-semibold">{{ isExerciseWorking ? activeExercise?.title : currentProject.name }}</h1>
          <span class="shrink-0 text-sm text-muted-foreground" :class="{ 'max-md:hidden': isExerciseWorking }" :title="AUTOMATON_TYPES[currentProject.type].name">
            {{ AUTOMATON_TYPES[currentProject.type].shortName }}
          </span>
          <span
            v-if="activeExerciseId && isExerciseWorking && isExerciseCompleted(activeExerciseId)"
            class="flex shrink-0 items-center gap-1 pl-2 text-sm font-medium text-success max-md:hidden"
          >
            <Check class="h-4 w-4" />{{ tr('Bestanden', 'Passed') }}
          </span>

          <button
            type="button"
            class="tool ml-auto font-medium"
            :class="{
              'text-success': validationStatus === 'valid',
              'text-destructive': validationStatus === 'error',
              'text-warning': validationStatus === 'warning',
            }"
            :title="tr('Validierung anzeigen', 'Show validation')"
            @click="toggleValidationModal"
          >
            <Check v-if="validationStatus === 'valid'" />
            <X v-else-if="validationStatus === 'error'" />
            <AlertTriangle v-else />
            <span class="max-md:sr-only">{{ validationLabel }}</span>
          </button>
          <button
            v-if="isExerciseWorking"
            type="button"
            class="tool"
            :class="{ 'is-on': showExerciseDescription }"
            :aria-expanded="showExerciseDescription"
            @click="showExerciseDescription = !showExerciseDescription"
          >
            <FileText /><span class="max-md:sr-only">{{ tr('Aufgabe', 'Task') }}</span>
          </button>
          <button v-if="isExerciseWorking && aiSettings.enabled" type="button" class="tool" :title="tr('Nächster Tipp zu dieser Aufgabe', 'Next hint for this exercise')" @click="showTip">
            <Lightbulb /><span class="max-md:sr-only">{{ tr('Tipp', 'Hint') }}</span>
          </button>
          <button v-if="aiSettings.enabled" type="button" class="tool" :class="{ 'is-on': showsChat }" :aria-pressed="showsChat" @click="toggleChat">
            <MessageCircle /><span class="max-md:sr-only">Chat</span>
          </button>
          <button type="button" class="tool" :title="tr('Als Link teilen oder als Bild, PDF oder LaTeX speichern', 'Share as a link or save as an image, PDF or LaTeX')" @click="openShare">
            <Share2 /><span class="max-md:sr-only">{{ tr('Teilen', 'Share') }}</span>
          </button>
          <button type="button" class="icon-btn" :title="tr('Bedienung', 'How to use the editor')" :aria-label="tr('Bedienung', 'How to use the editor')" @click="toggleGuideModal"><CircleHelp /></button>
        </template>
        <h1 v-else class="mr-auto text-muted-foreground">{{ tr('Kein Projekt geöffnet', 'No project open') }}</h1>
        <button type="button" class="icon-btn" :title="tr('Einstellungen', 'Settings')" :aria-label="tr('Einstellungen', 'Settings')" @click="showSettings = true"><Settings /></button>
        <LanguageToggle class="max-md:hidden" />
        <DarkModeToggle />
      </header>

      <ExerciseListView v-if="exerciseModeActive && exerciseBrowsing" />

      <!-- No project yet -->
      <div v-else-if="!showEditor" class="flex flex-1 items-center justify-center px-6">
        <div class="max-w-md">
          <h2 class="text-xl font-semibold">{{ tr('Willkommen bei Stateflow', 'Welcome to Stateflow') }}</h2>
          <p class="mt-2 leading-relaxed text-muted-foreground">
            {{ tr('Zeichne endliche Automaten, Kellerautomaten und Turingmaschinen, simuliere sie Schritt für Schritt und prüfe sie mit eigenen Testfällen.', 'Draw finite automata, pushdown automata and Turing machines, simulate them step by step and check them with your own test cases.') }}
          </p>
          <div class="mt-5 flex flex-wrap gap-2">
            <button type="button" class="btn btn-primary" @click="triggerNewProject"><Plus />{{ tr('Neuen Automaten erstellen', 'Create a new automaton') }}</button>
            <button type="button" class="btn btn-outline" @click="enterExerciseMode()">{{ tr('Aufgaben ansehen', 'See the exercises') }}</button>
          </div>
          <p class="mt-5 text-sm text-muted-foreground">
            {{ tr('Neu in der Automatentheorie?', 'New to automata theory?') }} <a class="link" :href="tr('/automaten', '/en')">{{ tr('Grundlagen lesen', 'Read the basics') }}</a>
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
            :aria-label="tr('Aufgabenstellung', 'Task')"
          >
            <div class="flex items-start justify-between gap-2">
              <h2 class="font-semibold">{{ tr('Aufgabenstellung', 'Task') }}</h2>
              <button type="button" class="icon-btn -mr-1.5 -mt-1.5" :aria-label="tr('Schließen', 'Close')" @click="showExerciseDescription = false"><X /></button>
            </div>
            <p class="whitespace-pre-line text-sm leading-relaxed">{{ activeExercise?.description }}</p>
            <details v-if="activeExercise?.hint" class="mt-3 text-sm" open>
              <summary class="cursor-pointer font-medium">{{ tr('Hinweis', 'Hint') }}</summary>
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
              <button type="button" class="btn btn-primary" :disabled="!canRunTests" @click="runAllTests">{{ tr('Alle testen', 'Test all') }}</button>
              <button type="button" class="btn btn-outline" title="Start (F5)" :disabled="!canStartSimulation" @click="startSimulation">
                <Play />{{ tr('Simulieren', 'Simulate') }}
              </button>
            </div>
            <p v-if="testSummary" class="font-medium" :class="testSummary.failed ? 'text-destructive' : 'text-success'" role="status">
              {{ tr(`${testSummary.passed} von ${testSummary.total} bestanden`, `${testSummary.passed} of ${testSummary.total} passed`) }}
            </p>
            <p v-if="hasHiddenError">{{ tr('Die vorgegebenen Wörter stimmen, aber ein weiteres noch nicht. Es steht jetzt bei den Testfällen.', 'The given words are right, but another one is not yet. It is now listed with the test cases.') }}</p>
            <p v-if="blockedReason && (hasValidationErrors || !testSummary)" class="text-muted-foreground">
              {{ blockedReason }}
              <button v-if="hasValidationErrors" type="button" class="font-medium text-foreground underline underline-offset-4" @click="toggleValidationModal">
                {{ tr('Anzeigen', 'Show') }}
              </button>
            </p>
          </template>

          <SimulationControls v-else-if="currentRun" :run="currentRun" :playback="playback" @stop="stopSimulation" />
        </footer>
      </template>
    </main>

    <AppDialog :open="exerciseCompleteToast" :title="tr('Geschafft!', 'Solved!')" width="24rem" @close="exerciseCompleteToast = false">
      <p class="text-sm">{{ tr('Dein Automat besteht alle Tests.', 'Your automaton passes all tests.') }}</p>
      <p v-if="sizeNote" class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ sizeNote }}</p>
      <template #footer>
        <button type="button" class="btn btn-ghost" @click="exerciseCompleteToast = false">{{ tr('Weiter ansehen', 'Keep looking') }}</button>
        <button type="button" class="btn btn-primary" autofocus @click="exerciseCompleteToast = false; leaveExercise()">{{ tr('Zurück zu den Aufgaben', 'Back to the exercises') }}</button>
      </template>
    </AppDialog>

    <AppDialog :open="showValidationModal && showEditor" :title="tr('Validierung', 'Validation')" width="34rem" @close="closeValidationModal">
      <p v-if="validationStatus === 'valid'" class="flex items-center gap-2 text-sm">
        <Check class="h-4 w-4 text-success" />{{ tr('Keine Fehler oder Hinweise gefunden.', 'No errors or warnings found.') }}
      </p>
      <ul v-else class="divide-y text-sm leading-relaxed">
        <li v-for="(error, i) in validationResult.errors" :key="`e${i}`" class="flex gap-2.5 py-2.5 first:pt-0">
          <X class="mt-1 h-4 w-4 shrink-0 text-destructive" :aria-label="tr('Fehler', 'Error')" />
          {{ error.message }}
        </li>
        <li v-for="(warning, i) in validationResult.warnings" :key="`w${i}`" class="flex gap-2.5 py-2.5 first:pt-0">
          <AlertTriangle class="mt-1 h-4 w-4 shrink-0 text-warning" :aria-label="tr('Hinweis', 'Warning')" />
          {{ warning.message }}
        </li>
      </ul>
    </AppDialog>

    <SettingsDialog :open="showSettings" @close="showSettings = false" />

    <HelpDialog :open="showGuideModal && showEditor" :type="currentProject.type" @close="closeGuideModal" />

    <ShareDialog
      v-if="showEditor"
      :open="showShare"
      :tests="isExerciseWorking ? exerciseTestCasesWithIds : currentTestCases"
      @close="showShare = false"
    />
    <AppDialog :open="linkError !== ''" :title="tr('Link nicht lesbar', 'Link not readable')" @close="linkError = ''">
      <p class="text-sm leading-relaxed">{{ linkError }}</p>
      <template #footer>
        <button type="button" class="btn btn-primary" autofocus @click="linkError = ''">{{ tr('Schließen', 'Close') }}</button>
      </template>
    </AppDialog>
  </div>
</template>
