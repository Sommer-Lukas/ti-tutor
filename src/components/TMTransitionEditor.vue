<!--
  TMTransitionEditor.vue — Dialog for a Turing machine transition.

  Read symbol (one character) plus action: L or R moves the head, any other
  character is written and the head stays.
-->

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import type { Transition } from '@/lib/automaton'
import { tr } from '@/lib/i18n'

const props = defineProps<{ visible: boolean; transition: Transition | null }>()
const emit = defineEmits<{ close: []; save: [{ tmRead: string; action: string }] }>()

const tmRead = ref('')
const action = ref('')

watch(
  () => props.transition,
  (t) => {
    tmRead.value = t?.symbol ?? ''
    action.value = t?.tmWrite ?? t?.tmMove ?? ''
  },
  { immediate: true },
)

/** Both fields hold one character; the most recent one wins. */
const lastChar = (e: Event): string => {
  const field = e.target as HTMLInputElement
  field.value = field.value.trim().slice(-1)
  return field.value
}

const actionHint = computed(() => {
  if (action.value === 'L') return tr('Der Kopf bewegt sich nach links.', 'The head moves left.')
  if (action.value === 'R') return tr('Der Kopf bewegt sich nach rechts.', 'The head moves right.')
  if (action.value) return tr(`„${action.value}“ wird geschrieben, der Kopf bleibt stehen.`, `“${action.value}” is written and the head stays.`)
  return tr('L oder R bewegt den Kopf, jedes andere Zeichen wird geschrieben.', 'L or R moves the head, any other symbol is written.')
})

const canSave = computed(() => tmRead.value.length === 1 && action.value.length === 1)

const handleSave = () => {
  if (!canSave.value) return
  emit('save', { tmRead: tmRead.value, action: action.value })
  emit('close')
}
</script>

<template>
  <AppDialog :open="visible" :title="tr('Übergang bearbeiten', 'Edit transition')" width="24rem" @close="emit('close')">
    <form id="tm-transition" @submit.prevent="handleSave">
      <div class="grid grid-cols-2 gap-3">
        <label class="text-sm font-medium">
          {{ tr('Lesen', 'Read') }}
          <input :value="tmRead" class="field mt-1.5 h-10 w-full font-mono text-base" placeholder="a" autocomplete="off" autofocus @input="tmRead = lastChar($event)" />
        </label>
        <label class="text-sm font-medium">
          {{ tr('Aktion', 'Action') }}
          <input :value="action" class="field mt-1.5 h-10 w-full font-mono text-base" placeholder="R" autocomplete="off" @input="action = lastChar($event)" />
        </label>
      </div>
      <p class="mt-3 text-sm text-muted-foreground">{{ actionHint }}</p>
      <p class="mt-3 text-sm">
        {{ tr('Beschriftung', 'Label') }} <code class="symbol ml-1">{{ tmRead || '?' }}/{{ action || '?' }}</code>
      </p>
    </form>
    <template #footer>
      <button type="button" class="btn btn-ghost" @click="emit('close')">{{ tr('Abbrechen', 'Cancel') }}</button>
      <button type="submit" form="tm-transition" class="btn btn-primary" :disabled="!canSave">{{ tr('Speichern', 'Save') }}</button>
    </template>
  </AppDialog>
</template>
