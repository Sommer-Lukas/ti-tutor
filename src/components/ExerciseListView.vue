<!--
  ExerciseListView.vue — Catalogue of exercises.

  Filterable by automaton type and completion. Exercises with saved progress
  ask whether to resume or to start over.
-->

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft, Check, ChevronRight } from 'lucide-vue-next'
import AppDialog from '@/components/AppDialog.vue'
import DarkModeToggle from '@/components/DarkModeToggle.vue'
import LanguageToggle from '@/components/LanguageToggle.vue'
import {
  beginExerciseFresh,
  cancelResumeDialog,
  exitExerciseMode,
  getCompletionStatsByType,
  getExercisesByType,
  isExerciseCompleted,
  pendingExerciseId,
  resumeExercise,
  showResumeDialog,
  startExercise,
} from '@/lib/exerciseStore'
import { AUTOMATON_TYPES } from '@/lib/automatonTypes'
import type { AutomatonType } from '@/lib/automatonTypes'
import { difficultyName } from '@/lib/exerciseText'
import { tr } from '@/lib/i18n'

type CompletionFilter = 'ALL' | 'INCOMPLETE' | 'COMPLETED'

const typeFilter = ref<AutomatonType | 'ALL'>('ALL')
const completionFilter = ref<CompletionFilter>('ALL')

const typeFilters = computed(() => [
  { value: 'ALL' as const, label: tr('Alle', 'All'), count: '' },
  ...Object.values(AUTOMATON_TYPES).map((config) => {
    const { completed, total } = getCompletionStatsByType(config.id)
    return { value: config.id, label: config.shortName, count: `${completed}/${total}` }
  }),
])

const exercises = computed(() =>
  getExercisesByType(typeFilter.value).filter(
    (e) =>
      completionFilter.value === 'ALL' ||
      isExerciseCompleted(e.id) === (completionFilter.value === 'COMPLETED'),
  ),
)

const resetFilters = () => {
  typeFilter.value = 'ALL'
  completionFilter.value = 'ALL'
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <header class="flex h-14 shrink-0 items-center gap-3 border-b bg-card px-4">
      <button type="button" class="btn btn-ghost -ml-1 !px-2.5" @click="exitExerciseMode"><ArrowLeft />Editor</button>
      <h1 class="mr-auto font-semibold">{{ tr('Aufgaben', 'Exercises') }}</h1>
      <LanguageToggle />
      <DarkModeToggle />
    </header>

    <div class="min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto max-w-3xl px-5 py-6">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap gap-0.5" role="group" :aria-label="tr('Nach Typ filtern', 'Filter by type')">
            <button
              v-for="f in typeFilters"
              :key="f.value"
              type="button"
              class="tool"
              :class="{ 'is-on font-medium': typeFilter === f.value }"
              :aria-pressed="typeFilter === f.value"
              @click="typeFilter = f.value"
            >
              {{ f.label }}
              <span v-if="f.count" class="text-xs tabular-nums opacity-75">{{ f.count }}</span>
            </button>
          </div>
          <select v-model="completionFilter" class="field h-8" :aria-label="tr('Nach Status filtern', 'Filter by status')">
            <option value="ALL">{{ tr('Alle Aufgaben', 'All exercises') }}</option>
            <option value="INCOMPLETE">{{ tr('Offen', 'Open') }}</option>
            <option value="COMPLETED">{{ tr('Abgeschlossen', 'Completed') }}</option>
          </select>
        </div>

        <ul v-if="exercises.length" class="divide-y overflow-hidden rounded-lg border bg-card">
          <li v-for="exercise in exercises" :key="exercise.id">
            <button
              type="button"
              class="group flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-muted focus-visible:-outline-offset-2"
              @click="startExercise(exercise.id)"
            >
              <span class="min-w-0 flex-1">
                <span class="flex items-center gap-2 text-sm font-medium">
                  <span class="truncate">{{ exercise.title }}</span>
                  <Check v-if="isExerciseCompleted(exercise.id)" class="h-4 w-4 shrink-0 text-success" :aria-label="tr('Abgeschlossen', 'Completed')" />
                </span>
                <span class="mt-0.5 block truncate text-sm text-muted-foreground">{{ exercise.description.split('\n')[0] }}</span>
              </span>
              <span class="flex shrink-0 gap-4 text-xs text-muted-foreground max-sm:hidden">
                <span class="w-8">{{ AUTOMATON_TYPES[exercise.type].shortName }}</span>
                <span class="w-11">{{ difficultyName(exercise.difficulty) }}</span>
                <span class="w-12 text-right tabular-nums">{{ exercise.testCases.length }} {{ tr('Tests', 'tests') }}</span>
              </span>
              <ChevronRight class="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        </ul>

        <div v-else class="py-14 text-center text-sm">
          <p class="text-muted-foreground">{{ tr('Keine Aufgabe passt zu diesem Filter.', 'No exercise matches this filter.') }}</p>
          <button type="button" class="btn btn-outline mt-3" @click="resetFilters">{{ tr('Filter zurücksetzen', 'Reset filter') }}</button>
        </div>
      </div>
    </div>

    <AppDialog :open="showResumeDialog && !!pendingExerciseId" :title="tr('Weitermachen?', 'Continue?')" @close="cancelResumeDialog">
      <p class="text-sm leading-relaxed">
        {{ tr('Für diese Aufgabe gibt es einen gespeicherten Stand. Wenn du neu startest, wird er gelöscht.', 'There is saved progress for this exercise. If you start over, it will be deleted.') }}
      </p>
      <template #footer>
        <button type="button" class="btn btn-ghost" @click="beginExerciseFresh(pendingExerciseId!)">{{ tr('Neu starten', 'Start over') }}</button>
        <button type="button" class="btn btn-primary" autofocus @click="resumeExercise(pendingExerciseId!)">{{ tr('Fortsetzen', 'Continue') }}</button>
      </template>
    </AppDialog>
  </div>
</template>
