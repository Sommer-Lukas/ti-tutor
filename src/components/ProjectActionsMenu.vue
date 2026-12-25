<!--
  ProjectActionsMenu.vue — Per-project menu with rename, duplicate, share / export and delete.

  Only one menu can be open at a time (coordinated via `menuState`). The menu
  is teleported so the scrolling project list cannot clip it.
-->

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { Copy, MoreHorizontal, Pencil, Share2, Trash2 } from 'lucide-vue-next'
import AppDialog from '@/components/AppDialog.vue'
import {
  deleteProject,
  duplicateProject,
  renameProject,
  setCurrentProject,
} from '@/lib/automatonStore'
import { closeMenu, isMenuOpen, openMenu } from '@/lib/menuState'
import { tr } from '@/lib/i18n'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ projectId: string; projectName: string }>()

const button = ref<HTMLElement | null>(null)
const menu = ref<HTMLElement | null>(null)
const position = ref({ top: '0px', left: '0px' })

const showDelete = ref(false)
const showRename = ref(false)
const newName = ref('')
const renameError = ref(false)

const isOpen = () => isMenuOpen(props.projectId)

const toggleMenu = async () => {
  if (isOpen()) return closeMenu()
  const rect = button.value!.getBoundingClientRect()
  const height = 168
  const top = rect.bottom + 4 + height > window.innerHeight ? rect.top - 4 - height : rect.bottom + 4
  position.value = { top: `${top}px`, left: `${rect.left}px` }
  openMenu(props.projectId)
  await nextTick()
  menu.value?.querySelector('button')?.focus()
}

const handleRename = () => {
  closeMenu()
  newName.value = props.projectName
  renameError.value = false
  showRename.value = true
}

const confirmRename = () => {
  const name = newName.value.trim()
  if (!name) {
    renameError.value = true
    return
  }
  if (name !== props.projectName) renameProject(props.projectId, name)
  showRename.value = false
}

const handleDuplicate = () => {
  closeMenu()
  const copy = duplicateProject(props.projectId)
  if (copy) setCurrentProject(copy.id)
}

const handleExport = () => {
  closeMenu()
  setCurrentProject(props.projectId)
  window.dispatchEvent(new CustomEvent('open-share-dialog'))
}

const handleDelete = () => {
  closeMenu()
  showDelete.value = true
}

const confirmDelete = () => {
  showDelete.value = false
  deleteProject(props.projectId)
}

const onWindowPress = (e: MouseEvent) => {
  const target = e.target as Node
  if (isOpen() && !button.value?.contains(target) && !menu.value?.contains(target)) closeMenu()
}

const onMenuKeydown = (e: KeyboardEvent) => {
  e.stopPropagation()
  if (e.key === 'Escape') {
    closeMenu()
    button.value?.focus()
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const items = [...menu.value!.querySelectorAll('button')]
    const step = e.key === 'ArrowDown' ? 1 : -1
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(index + step + items.length) % items.length]?.focus()
  }
}

onMounted(() => window.addEventListener('mousedown', onWindowPress))
onUnmounted(() => window.removeEventListener('mousedown', onWindowPress))
</script>

<template>
  <button
    ref="button"
    v-bind="$attrs"
    type="button"
    class="icon-btn opacity-0 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
    :class="{ '!opacity-100': isOpen() }"
    :aria-label="tr(`Aktionen für ${projectName}`, `Actions for ${projectName}`)"
    aria-haspopup="menu"
    :aria-expanded="isOpen()"
    @click="toggleMenu"
  >
    <MoreHorizontal />
  </button>

  <Teleport to="body">
    <div v-if="isOpen()" ref="menu" role="menu" class="menu" :style="position" @keydown="onMenuKeydown">
      <button type="button" role="menuitem" @click="handleRename"><Pencil />{{ tr('Umbenennen', 'Rename') }}</button>
      <button type="button" role="menuitem" @click="handleDuplicate"><Copy />{{ tr('Duplizieren', 'Duplicate') }}</button>
      <button type="button" role="menuitem" @click="handleExport"><Share2 />{{ tr('Teilen, Exportieren', 'Share, export') }}</button>
      <button type="button" role="menuitem" class="text-destructive" @click="handleDelete"><Trash2 />{{ tr('Löschen', 'Delete') }}</button>
    </div>
  </Teleport>

  <AppDialog :open="showRename" :title="tr('Projekt umbenennen', 'Rename project')" @close="showRename = false">
    <form :id="`rename-${projectId}`" novalidate @submit.prevent="confirmRename">
      <label :for="`rename-field-${projectId}`" class="mb-1.5 block text-sm font-medium">Name</label>
      <input
        :id="`rename-field-${projectId}`"
        v-model="newName"
        class="field h-10 w-full"
        :class="{ '!border-destructive': renameError }"
        autocomplete="off"
        autofocus
        :aria-invalid="renameError"
        @input="renameError = false"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <p v-if="renameError" class="mt-1.5 text-sm text-destructive">{{ tr('Bitte gib einen Namen ein.', 'Please enter a name.') }}</p>
    </form>
    <template #footer>
      <button type="button" class="btn btn-ghost" @click="showRename = false">{{ tr('Abbrechen', 'Cancel') }}</button>
      <button type="submit" :form="`rename-${projectId}`" class="btn btn-primary">{{ tr('Speichern', 'Save') }}</button>
    </template>
  </AppDialog>

  <AppDialog :open="showDelete" :title="tr('Projekt löschen?', 'Delete project?')" @close="showDelete = false">
    <p class="text-sm leading-relaxed">
      <strong class="font-semibold">{{ projectName }}</strong> {{ tr('wird mit allen Zuständen, Übergängen und Testfällen gelöscht. Das lässt sich nicht rückgängig machen.', 'will be deleted with all its states, transitions and test cases. This cannot be undone.') }}
    </p>
    <template #footer>
      <button type="button" class="btn btn-ghost" autofocus @click="showDelete = false">{{ tr('Abbrechen', 'Cancel') }}</button>
      <button type="button" class="btn btn-danger" @click="confirmDelete">{{ tr('Löschen', 'Delete') }}</button>
    </template>
  </AppDialog>
</template>

<style scoped>
.menu {
  @apply fixed z-50 w-48 rounded-lg border bg-popover p-1 text-sm;
  box-shadow: 0 10px 28px -8px hsl(224 30% 8% / 0.3);
}
.menu button {
  @apply flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left hover:bg-muted focus-visible:bg-muted;
}
.menu svg {
  @apply h-4 w-4;
}
</style>
