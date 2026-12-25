<!--
  NewAutomatonDialog.vue — Dialog for creating a new automaton project.

  The user enters a name and picks one of the four automaton types. The new
  project becomes the current one.
-->

<script setup lang="ts">
import { ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import { createProject, setCurrentProject } from '@/lib/automatonStore'
import { AUTOMATON_TYPES } from '@/lib/automatonTypes'
import type { AutomatonType } from '@/lib/automatonTypes'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const name = ref('')
const selectedType = ref<AutomatonType>('DFA')
const error = ref('')

watch(
  () => props.open,
  () => {
    name.value = ''
    selectedType.value = 'DFA'
    error.value = ''
  },
)

const handleCreate = () => {
  if (!name.value.trim()) {
    error.value = 'Bitte gib einen Namen ein.'
    return
  }
  const project = createProject(name.value.trim(), selectedType.value)
  setCurrentProject(project.id)
  emit('update:open', false)
}
</script>

<template>
  <AppDialog :open="open" title="Neuer Automat" @close="emit('update:open', false)">
    <form id="new-automaton" class="space-y-5" novalidate @submit.prevent="handleCreate">
      <div>
        <label for="automaton-name" class="mb-1.5 block text-sm font-medium">Name</label>
        <input
          id="automaton-name"
          v-model="name"
          class="field h-10 w-full"
          :class="{ '!border-destructive': error }"
          placeholder="z. B. Wörter, die auf ab enden"
          autocomplete="off"
          autofocus
          :aria-invalid="!!error"
          aria-describedby="automaton-name-error"
          @input="error = ''"
        />
        <p v-if="error" id="automaton-name-error" class="mt-1.5 text-sm text-destructive">{{ error }}</p>
      </div>

      <fieldset>
        <legend class="mb-1.5 text-sm font-medium">Typ</legend>
        <div class="divide-y overflow-hidden rounded-md border">
          <label
            v-for="config in AUTOMATON_TYPES"
            :key="config.id"
            class="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm transition-colors has-[:focus-visible]:outline has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-ring"
            :class="selectedType === config.id ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'"
          >
            <input v-model="selectedType" type="radio" name="automaton-type" :value="config.id" class="accent-primary" />
            <span class="w-10 font-semibold">{{ config.shortName }}</span>
            <span>{{ config.name }}</span>
          </label>
        </div>
      </fieldset>
    </form>

    <template #footer>
      <button type="button" class="btn btn-ghost" @click="emit('update:open', false)">Abbrechen</button>
      <button type="submit" form="new-automaton" class="btn btn-primary">Erstellen</button>
    </template>
  </AppDialog>
</template>
