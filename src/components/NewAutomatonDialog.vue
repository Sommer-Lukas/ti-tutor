<!--
  NewAutomatonDialog.vue — Dialog for creating a new automaton project.

  The user enters a name and picks one of the four automaton types, or describes
  the language if that is switched on. The new project becomes the current one.
-->

<script setup lang="ts">
import { ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import DescribeForm from '@/components/DescribeForm.vue'
import { aiSettings } from '@/lib/ai/engine'
import { createProject, setCurrentProject } from '@/lib/automatonStore'
import { AUTOMATON_TYPES } from '@/lib/automatonTypes'
import type { AutomatonType } from '@/lib/automatonTypes'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const mode = ref<'empty' | 'text'>('empty')
const describeForm = ref<InstanceType<typeof DescribeForm> | null>(null)
const name = ref('')
const selectedType = ref<AutomatonType>('DFA')
const error = ref('')

watch(
  () => props.open,
  () => {
    mode.value = 'empty'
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
  <AppDialog :open="open" title="Neuer Automat" :width="mode === 'text' ? '48rem' : undefined" @close="emit('update:open', false)">
    <div v-if="aiSettings.create" class="mb-5 flex gap-1 rounded-md bg-muted p-1 text-sm" role="tablist" aria-label="Art">
      <button
        v-for="(label, key) in { empty: 'Leer', text: 'Aus Beschreibung' }"
        :key="key"
        type="button"
        role="tab"
        class="h-8 flex-1 rounded transition-colors"
        :class="mode === key ? 'bg-card font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'"
        :aria-selected="mode === key"
        @click="mode = key"
      >
        {{ label }}
      </button>
    </div>

    <DescribeForm v-if="mode === 'text'" ref="describeForm" @created="emit('update:open', false)" />
    <form v-else id="new-automaton" class="space-y-5" novalidate @submit.prevent="handleCreate">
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
      <button v-if="mode === 'empty'" type="submit" form="new-automaton" class="btn btn-primary">Erstellen</button>
      <button v-else type="button" class="btn btn-primary" :disabled="!describeForm?.canCreate" @click="describeForm?.create()">Auf die Fläche legen</button>
    </template>
  </AppDialog>
</template>
