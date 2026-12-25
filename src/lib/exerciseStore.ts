/**
 * exerciseStore.ts — Reactive store for the “Exercises” (Aufgaben) mode.
 *
 * Manages exercise-mode navigation state, an isolated workspace (states +
 * transitions) for the exercise being solved, completion tracking, and
 * progress persistence.
 *
 * Key design decisions:
 *  - Exercise workspace is completely isolated from user projects so that
 *    starting/resuming an exercise never mutates the project list.
 *  - A virtual `AutomatonProject` (`exerciseProject`) is exposed as a
 *    computed so that `EditorCanvas` can work with exercises the same way
 *    it works with normal projects.
 *  - Progress (states & transitions) is auto-saved to `localStorage` via
 *    a deep watcher so users can resume where they left off.
 */

import { ref, computed, watch } from 'vue'
import type { AutomatonType } from './automatonTypes'
import type { State, Transition, AutomatonProject } from './automaton'
import { EXERCISES } from './exercises'
import { localized } from './exerciseText'
import type { Exercise } from './exercises'

// ---------------------------------------------------------------------------
// Reactive state
// ---------------------------------------------------------------------------

/** `true` when the user has entered exercise mode (browsing or solving). */
export const exerciseModeActive = ref(false)

/** ID of the exercise currently being solved (null when browsing). */
export const activeExerciseId = ref<string | null>(null)

/** `true` when the exercise list is shown; `false` when solving an exercise. */
export const exerciseBrowsing = ref(false)

// -- Isolated exercise workspace (not shared with user projects) -----------

/** States of the automaton the user is building for the current exercise. */
export const exerciseStates = ref<State[]>([])

/** Transitions of the automaton the user is building for the current exercise. */
export const exerciseTransitions = ref<Transition[]>([])

/**
 * Virtual `AutomatonProject` derived from the current exercise workspace.
 * Returned by `automatonStore.currentProject` when exercise mode is active
 * so that `EditorCanvas` can mutate `exerciseStates` / `exerciseTransitions`
 * directly through the project reference.
 */
export const exerciseProject = computed((): AutomatonProject | null => {
  const exercise = activeExercise.value
  if (!exercise) return null
  return {
    id: `exercise-${exercise.id}`,
    name: exercise.title,
    type: exercise.type,
    states: exerciseStates.value,
    transitions: exerciseTransitions.value,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...(exercise.pdaConfig && { pdaConfig: exercise.pdaConfig }),
  }
})
// ---------------------------------------------------------------------------
// Completion tracking (persisted to localStorage)
// ---------------------------------------------------------------------------

const STORAGE_KEY_COMPLETED = 'exercise-completed'
const STORAGE_KEY_PROGRESS_PREFIX = 'exercise-progress-'

/** Set of exercise IDs that the user has successfully completed. */
export const completedExercises = ref<Set<string>>(new Set())

// -- Resume dialog state ---------------------------------------------------

/** Controls visibility of the "Resume or restart?" dialog. */
export const showResumeDialog = ref(false)

/** Exercise ID pending the user’s resume/restart decision. */
export const pendingExerciseId = ref<string | null>(null)

// ---------------------------------------------------------------------------
// Persistence helpers
// ---------------------------------------------------------------------------

/** Loads the set of completed exercise IDs from localStorage. */
function loadCompletedExercises() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_COMPLETED)
    if (stored) {
      completedExercises.value = new Set(JSON.parse(stored))
    }
  } catch (e) {
    console.error('Failed to load exercise completions:', e)
  }
}

/** Persists the current set of completed exercise IDs. */
function saveCompletedExercises() {
  try {
    localStorage.setItem(
      STORAGE_KEY_COMPLETED,
      JSON.stringify([...completedExercises.value]),
    )
  } catch (e) {
    console.error('Failed to save exercise completions:', e)
  }
}

// -- Exercise progress (states + transitions) persistence -----------------

/** Saves the current exercise workspace to localStorage. */
function saveExerciseProgress(exerciseId: string) {
  try {
    const data = {
      states: exerciseStates.value,
      transitions: exerciseTransitions.value,
    }
    localStorage.setItem(STORAGE_KEY_PROGRESS_PREFIX + exerciseId, JSON.stringify(data))
  } catch (e) {
    console.error('Failed to save exercise progress:', e)
  }
}

/** Loads previously saved states and transitions for an exercise. */
function loadExerciseProgress(exerciseId: string): { states: State[]; transitions: Transition[] } | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_PROGRESS_PREFIX + exerciseId)
    if (stored) {
      const data = JSON.parse(stored)
      if (data.states && data.transitions) return data
    }
  } catch (e) {
    console.error('Failed to load exercise progress:', e)
  }
  return null
}

/** Returns `true` if there is saved progress for the given exercise. */
export function hasExerciseProgress(exerciseId: string): boolean {
  return localStorage.getItem(STORAGE_KEY_PROGRESS_PREFIX + exerciseId) !== null
}

// Bootstrap: load completion data on module initialisation.
loadCompletedExercises()

/**
 * Deep watcher that auto-saves exercise progress whenever the user
 * modifies states or transitions in the exercise workspace.
 */
watch(
  [exerciseStates, exerciseTransitions],
  () => {
    if (activeExerciseId.value && !exerciseBrowsing.value) {
      saveExerciseProgress(activeExerciseId.value)
    }
  },
  { deep: true },
)

// ---------------------------------------------------------------------------
// Computed
// ---------------------------------------------------------------------------

/** The currently active exercise definition (from the catalogue). */
export const activeExercise = computed((): Exercise | null => {
  if (!activeExerciseId.value) return null
  const exercise = EXERCISES.find((e) => e.id === activeExerciseId.value)
  return exercise ? localized(exercise) : null
})

/** Returns `true` if the user has completed the given exercise. */
export const isExerciseCompleted = (id: string): boolean => {
  return completedExercises.value.has(id)
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** Enters exercise mode and shows the exercise list. */
export function enterExerciseMode() {
  exerciseModeActive.value = true
  exerciseBrowsing.value = true
  activeExerciseId.value = null
  exerciseStates.value = []
  exerciseTransitions.value = []
}

/** Leaves exercise mode and returns to the normal project editor. */
export function exitExerciseMode() {
  exerciseModeActive.value = false
  exerciseBrowsing.value = false
  activeExerciseId.value = null
  exerciseStates.value = []
  exerciseTransitions.value = []
}

/**
 * Initiates an exercise.  If saved progress exists a resume dialog is shown;
 * otherwise the exercise starts fresh with a single start state.
 */
export function startExercise(exerciseId: string) {
  const exercise = EXERCISES.find((e) => e.id === exerciseId)
  if (!exercise) return

  // Check if saved progress exists – if so, show resume dialog
  if (hasExerciseProgress(exerciseId)) {
    pendingExerciseId.value = exerciseId
    showResumeDialog.value = true
    return
  }

  // No saved progress – start fresh
  beginExerciseFresh(exerciseId)
}

/** Starts an exercise from scratch, discarding any saved progress. */
export function beginExerciseFresh(exerciseId: string) {
  const exercise = EXERCISES.find((e) => e.id === exerciseId)
  if (!exercise) return

  activeExerciseId.value = exerciseId
  exerciseBrowsing.value = false
  showResumeDialog.value = false
  pendingExerciseId.value = null

  // Start with a single start state
  exerciseStates.value = [
    { id: 'q0', label: 'q0', isStart: true, isFinal: false, position: { x: 250, y: 250 } },
  ]
  exerciseTransitions.value = []

  // Clear old saved progress
  localStorage.removeItem(STORAGE_KEY_PROGRESS_PREFIX + exerciseId)
}

/** Resumes an exercise from previously saved progress. */
export function resumeExercise(exerciseId: string) {
  const exercise = EXERCISES.find((e) => e.id === exerciseId)
  if (!exercise) return

  const progress = loadExerciseProgress(exerciseId)
  if (!progress) {
    // Fallback to fresh start if progress is corrupted
    beginExerciseFresh(exerciseId)
    return
  }

  activeExerciseId.value = exerciseId
  exerciseBrowsing.value = false
  showResumeDialog.value = false
  pendingExerciseId.value = null

  exerciseStates.value = progress.states
  exerciseTransitions.value = progress.transitions
}

/** Closes the resume/restart dialog without starting the exercise. */
export function cancelResumeDialog() {
  showResumeDialog.value = false
  pendingExerciseId.value = null
}

/** Returns to the exercise list, clearing the current workspace. */
export function backToExerciseList() {
  exerciseBrowsing.value = true
  activeExerciseId.value = null
  exerciseStates.value = []
  exerciseTransitions.value = []
}

/** Marks an exercise as completed and persists the change. */
export function markExerciseCompleted(exerciseId: string) {
  completedExercises.value.add(exerciseId)
  // Trigger reactivity by replacing the set
  completedExercises.value = new Set(completedExercises.value)
  saveCompletedExercises()
}

// ---------------------------------------------------------------------------
// Filter & statistics helpers
// ---------------------------------------------------------------------------

/** Returns exercises filtered by automaton type (or all if 'ALL'). */
export function getExercisesByType(type: AutomatonType | 'ALL'): Exercise[] {
  return EXERCISES.filter((e) => type === 'ALL' || e.type === type).map(localized)
}

/** Returns overall completion statistics (total, completed, percentage). */
export function getCompletionStats() {
  const total = EXERCISES.length
  const completed = EXERCISES.filter((e) => completedExercises.value.has(e.id)).length
  return { total, completed, percentage: total > 0 ? Math.round((completed / total) * 100) : 0 }
}

/** Returns completion statistics scoped to a single automaton type. */
export function getCompletionStatsByType(type: AutomatonType) {
  const exercises = EXERCISES.filter((e) => e.type === type)
  const total = exercises.length
  const completed = exercises.filter((e) => completedExercises.value.has(e.id)).length
  return { total, completed, percentage: total > 0 ? Math.round((completed / total) * 100) : 0 }
}
