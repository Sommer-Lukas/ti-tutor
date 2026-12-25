<!--
  AppSidebar.vue — Collapsible project navigation.

  Contains the entry to the exercises, the buttons to create or import an automaton
  and the project list with a menu per project. Hidden while exercise mode is active.
-->

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { BookOpen, GraduationCap, PanelLeftClose, PanelLeftOpen, Plus, Upload } from 'lucide-vue-next'
import AppDialog from '@/components/AppDialog.vue'
import NewAutomatonDialog from '@/components/NewAutomatonDialog.vue'
import ProjectActionsMenu from '@/components/ProjectActionsMenu.vue'
import { currentProject, importProject, projects, setCurrentProject } from '@/lib/automatonStore'
import { AUTOMATON_TYPES } from '@/lib/automatonTypes'
import { enterExerciseMode, getCompletionStats } from '@/lib/exerciseStore'
import { tr } from '@/lib/i18n'

const isOpen = defineModel<boolean>('isOpen', { default: true })
const showNewDialog = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const importError = ref('')
const stats = computed(getCompletionStats)

const importFile = async () => {
  const input = fileInput.value!
  const file = input.files?.[0]
  if (!file) return
  try {
    setCurrentProject(importProject(await file.text()).id)
  } catch (error) {
    importError.value = error instanceof Error ? error.message : tr('Die Datei konnte nicht gelesen werden.', 'The file could not be read.')
  }
  input.value = '' // Lets the same file be chosen again.
}

// Dispatched by the empty state in App.vue.
const openNewDialog = () => {
  showNewDialog.value = true
}
onMounted(() => window.addEventListener('open-new-automaton-dialog', openNewDialog))
onUnmounted(() => window.removeEventListener('open-new-automaton-dialog', openNewDialog))
</script>

<template>
  <aside class="flex h-full shrink-0 flex-col border-r bg-card" :class="isOpen ? 'w-60' : 'w-14 items-center'">
    <div class="flex h-14 shrink-0 items-center" :class="isOpen ? 'justify-between pl-4 pr-3' : 'justify-center'">
      <span v-if="isOpen" class="font-semibold">Stateflow</span>
      <button
        type="button"
        class="icon-btn"
        :title="isOpen ? tr('Seitenleiste einklappen', 'Collapse the sidebar') : tr('Seitenleiste ausklappen', 'Expand the sidebar')"
        :aria-label="isOpen ? tr('Seitenleiste einklappen', 'Collapse the sidebar') : tr('Seitenleiste ausklappen', 'Expand the sidebar')"
        :aria-expanded="isOpen"
        @click="isOpen = !isOpen"
      >
        <PanelLeftClose v-if="isOpen" />
        <PanelLeftOpen v-else />
      </button>
    </div>

    <nav class="flex flex-col gap-1 px-2" :aria-label="tr('Bereiche', 'Sections')">
      <button type="button" class="row" :class="{ 'is-icon': !isOpen }" :title="tr('Aufgaben', 'Exercises')" @click="enterExerciseMode()">
        <BookOpen />
        <template v-if="isOpen">
          <span>{{ tr('Aufgaben', 'Exercises') }}</span>
          <span class="ml-auto text-xs tabular-nums text-muted-foreground">{{ stats.completed }}/{{ stats.total }}</span>
        </template>
      </button>
      <a class="row" :class="{ 'is-icon': !isOpen }" :title="tr('Grundlagen', 'Basics')" :href="tr('/automaten', '/en')">
        <GraduationCap />
        <span v-if="isOpen">{{ tr('Grundlagen', 'Basics') }}</span>
      </a>
      <button type="button" class="row" :class="{ 'is-icon': !isOpen }" :title="tr('Neuer Automat', 'New automaton')" @click="showNewDialog = true">
        <Plus />
        <span v-if="isOpen">{{ tr('Neuer Automat', 'New automaton') }}</span>
      </button>
      <button type="button" class="row" :class="{ 'is-icon': !isOpen }" :title="tr('Automat importieren', 'Import automaton')" @click="fileInput?.click()">
        <Upload />
        <span v-if="isOpen">{{ tr('Automat importieren', 'Import automaton') }}</span>
      </button>
      <input ref="fileInput" type="file" accept=".json,application/json" class="hidden" @change="importFile" />
    </nav>

    <div v-if="isOpen" class="mt-5 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      <h2 class="px-2.5 pb-1.5 text-xs font-medium text-muted-foreground">{{ tr('Projekte', 'Projects') }}</h2>
      <ul v-if="projects.length" class="space-y-0.5">
        <li
          v-for="project in projects"
          :key="project.id"
          class="group relative rounded-md transition-colors"
          :class="currentProject.id === project.id ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'"
        >
          <button
            type="button"
            class="flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm [@media(hover:none)]:pr-10"
            :aria-current="currentProject.id === project.id ? 'page' : undefined"
            :title="project.name"
            @click="setCurrentProject(project.id)"
          >
            <span class="truncate">{{ project.name }}</span>
            <span class="ml-auto shrink-0 text-xs opacity-75 [@media(hover:hover)]:group-focus-within:invisible [@media(hover:hover)]:group-hover:invisible">{{ AUTOMATON_TYPES[project.type].shortName }}</span>
          </button>
          <ProjectActionsMenu class="absolute right-1 top-0.5" :project-id="project.id" :project-name="project.name" />
        </li>
      </ul>
      <p v-else class="px-2.5 text-sm text-muted-foreground">{{ tr('Noch keine Projekte', 'No projects yet') }}</p>
    </div>

    <NewAutomatonDialog v-model:open="showNewDialog" />
    <AppDialog :open="importError !== ''" :title="tr('Import nicht möglich', 'Import not possible')" @close="importError = ''">
      <p class="text-sm leading-relaxed">{{ importError }}</p>
      <template #footer>
        <button type="button" class="btn btn-primary" autofocus @click="importError = ''">{{ tr('Schließen', 'Close') }}</button>
      </template>
    </AppDialog>
  </aside>
</template>

<style scoped>
.row {
  @apply flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors hover:bg-muted;
}
.row.is-icon {
  @apply w-9 justify-center px-0;
}
.row svg {
  @apply h-4 w-4 shrink-0 text-muted-foreground;
}
</style>
