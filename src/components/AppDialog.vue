<!--
  AppDialog.vue — Shared modal frame built on the native <dialog> element,
  which provides focus trapping, Esc to close and the backdrop.
-->

<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { tr } from '@/lib/i18n'

const props = withDefaults(defineProps<{ open: boolean; title: string; width?: string }>(), {
  width: '28rem',
})
const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)

const sync = async () => {
  await nextTick()
  if (props.open && !dialog.value?.open) dialog.value?.showModal?.()
}
onMounted(sync)
watch(() => props.open, sync)

/** Only a press that starts on the backdrop closes, not a text selection ending there. */
const onPress = (e: MouseEvent) => {
  if (e.target === dialog.value) emit('close')
}
</script>

<template>
  <Teleport to="body">
    <dialog
      v-if="open"
      ref="dialog"
      class="app-dialog"
      :style="{ width: `min(${width}, calc(100vw - 2rem))` }"
      :aria-label="title"
      @cancel.prevent="emit('close')"
      @mousedown="onPress"
      @keydown.stop
    >
      <div class="flex max-h-[85vh] flex-col">
        <header class="flex items-center justify-between gap-4 px-5 pb-2 pt-4">
          <h2 class="text-base font-semibold">{{ title }}</h2>
          <button type="button" class="icon-btn -mr-1.5" :aria-label="tr('Schließen', 'Close')" @click="emit('close')"><X /></button>
        </header>
        <div class="min-h-0 overflow-y-auto px-5 pb-5 pt-1"><slot /></div>
        <footer v-if="$slots.footer" class="flex justify-end gap-2 border-t px-5 py-3"><slot name="footer" /></footer>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.app-dialog {
  @apply m-auto rounded-xl border bg-card p-0 text-foreground;
  box-shadow: 0 20px 50px -12px hsl(224 30% 8% / 0.35);
  animation: appear 0.16s cubic-bezier(0.16, 1, 0.3, 1);
}
.app-dialog::backdrop {
  background: hsl(224 25% 8% / 0.45);
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
</style>
