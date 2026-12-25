<!--
  PDATransitionEditor.vue — Dialog for a pushdown automaton transition.

  The compact notation `input,stackTop/stackPush` and the three separate
  fields describe the same transition and stay in sync.
-->

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import type { Transition } from '@/lib/automaton'
import { formatPDA, parsePDA } from '@/lib/transitionNotation'
import type { PDAFields } from '@/lib/transitionNotation'
import { tr } from '@/lib/i18n'

const props = defineProps<{ visible: boolean; transition: Transition | null }>()
const emit = defineEmits<{ close: []; save: [transition: PDAFields] }>()

const EMPTY: PDAFields = { pdaInput: '', pdaStackTop: '', pdaStackPush: '' }
const TEMPLATES = ['a,$/aa', 'ε,a/ε', 'b,$/ba$']
const inputs = computed(() => [
  { key: 'pdaInput', label: tr('Eingabe', 'Input'), maxlength: 1 },
  { key: 'pdaStackTop', label: tr('Kellerspitze', 'Stack top'), maxlength: 1 },
  { key: 'pdaStackPush', label: 'Push', maxlength: undefined },
] as const)

const fields = ref<PDAFields>({ ...EMPTY })
const notation = ref('')

watch(
  () => props.transition,
  (t) => {
    fields.value = {
      pdaInput: t?.pdaInput ?? '',
      pdaStackTop: t?.pdaStackTop ?? '',
      pdaStackPush: t?.pdaStackPush ?? '',
    }
    notation.value = Object.values(fields.value).some(Boolean) ? formatPDA(fields.value) : ''
  },
  { immediate: true },
)

const setNotation = (value: string) => {
  notation.value = value
  fields.value = parsePDA(value)
}

const setField = (key: keyof PDAFields, event: Event) => {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/[\sε]/g, '')
  fields.value = { ...fields.value, [key]: input.value }
  notation.value = formatPDA(fields.value)
}

const notationError = computed(() => {
  const parts = notation.value.split('/')
  const left = (parts[0] ?? '').split(',')
  if (/\s/.test(notation.value)) return tr('Leerzeichen sind nicht erlaubt.', 'Spaces are not allowed.')
  if (parts.length > 2) return tr('Es darf nur ein „/“ vorkommen.', 'Only one “/” is allowed.')
  if (left.length > 2) return tr('Vor dem „/“ darf nur ein Komma stehen.', 'Only one comma is allowed before the “/”.')
  if ((left[0]?.length ?? 0) > 1) return tr('Die Eingabe darf nur ein Zeichen haben.', 'The input can only be one symbol.')
  if ((left[1]?.length ?? 0) > 1) return tr('Die Kellerspitze darf nur ein Zeichen haben.', 'The stack top can only be one symbol.')
  return ''
})

const canSave = computed(() => !notationError.value && Object.values(fields.value).some(Boolean))

const handleSave = () => {
  if (!canSave.value) return
  emit('save', { ...fields.value })
  emit('close')
}
</script>

<template>
  <AppDialog :open="visible" :title="tr('Übergang bearbeiten', 'Edit transition')" @close="emit('close')">
    <form id="pda-transition" class="space-y-5" @submit.prevent="handleSave">
      <div>
        <label for="pda-notation" class="mb-1.5 block text-sm font-medium">{{ tr('Kurzschreibweise', 'Short notation') }}</label>
        <input
          id="pda-notation"
          :value="notation"
          class="field h-10 w-full font-mono text-base"
          :class="{ '!border-destructive': notationError }"
          :placeholder="tr('Eingabe,Kellerspitze/Push', 'input,stack top/push')"
          autocomplete="off"
          spellcheck="false"
          autofocus
          :aria-invalid="!!notationError"
          @input="setNotation(($event.target as HTMLInputElement).value)"
        />
        <p v-if="notationError" class="mt-1.5 text-sm text-destructive" role="alert">{{ notationError }}</p>
        <div class="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
          <span class="text-muted-foreground">{{ tr('Beispiele', 'Examples') }}</span>
          <button v-for="t in TEMPLATES" :key="t" type="button" class="symbol transition-colors hover:bg-accent hover:text-accent-foreground" @click="setNotation(t)">
            {{ t }}
          </button>
          <button v-if="notation" type="button" class="ml-auto text-muted-foreground underline-offset-4 hover:underline" @click="setNotation('')">
            {{ tr('Leeren', 'Clear') }}
          </button>
        </div>
      </div>

      <div>
        <div class="grid grid-cols-3 gap-3">
          <label v-for="f in inputs" :key="f.key" class="text-sm font-medium">
            {{ f.label }}
            <input
              :value="fields[f.key]"
              :maxlength="f.maxlength"
              class="field mt-1.5 h-10 w-full font-mono text-base"
              placeholder="ε"
              autocomplete="off"
              spellcheck="false"
              @input="setField(f.key, $event)"
            />
          </label>
        </div>
        <p class="mt-2 text-sm text-muted-foreground">
          {{ tr('Leere Felder bedeuten ε. Push nimmt mehrere Zeichen auf. Mindestens ein Feld muss ausgefüllt sein.', 'Empty fields mean ε. Push can hold several symbols. At least one field must be filled in.') }}
        </p>
      </div>
    </form>
    <template #footer>
      <button type="button" class="btn btn-ghost" @click="emit('close')">{{ tr('Abbrechen', 'Cancel') }}</button>
      <button type="submit" form="pda-transition" class="btn btn-primary" :disabled="!canSave">{{ tr('Speichern', 'Save') }}</button>
    </template>
  </AppDialog>
</template>
