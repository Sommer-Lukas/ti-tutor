<!--
  ShareDialog.vue — Link and files for the current automaton.

  The preview is the exported picture itself. Links carry the automaton in the
  address, so sharing needs no server.
-->

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { Check, Copy } from 'lucide-vue-next'
import AppDialog from '@/components/AppDialog.vue'
import { currentProject } from '@/lib/automatonStore'
import { drawingOf, svgUrl, toPng, toSvg } from '@/lib/drawing'
import { toPdf } from '@/lib/drawingPdf'
import { toTexFile, toTikzSnippet } from '@/lib/drawingTikz'
import { fileName } from '@/lib/projectFile'
import type { ProjectFile } from '@/lib/projectFile'
import { shareText, toShareLink } from '@/lib/shareLink'
import { tr } from '@/lib/i18n'

const props = defineProps<{ open: boolean; tests: ProjectFile['testCases'] }>()
const emit = defineEmits<{ close: [] }>()

const drawing = computed(() => {
  const { type, states, transitions } = currentProject.value
  return props.open && states.length ? drawingOf(type, states, transitions) : null
})
const svg = computed(() => (drawing.value ? toSvg(drawing.value) : ''))

const link = ref('')
const error = ref('')
/** What was copied last, to confirm it on the button. */
const copied = ref<'link' | 'latex' | null>(null)
let timer = 0
onUnmounted(() => clearTimeout(timer))

watch(
  () => props.open,
  async (isOpen) => {
    error.value = ''
    copied.value = null
    link.value = ''
    if (isOpen && currentProject.value.states.length) {
      link.value = await toShareLink(window.location.origin, currentProject.value, props.tests)
    }
  },
)

const copy = async (what: 'link' | 'latex', text: string) => {
  error.value = ''
  try {
    await navigator.clipboard.writeText(text)
    copied.value = what
    clearTimeout(timer)
    timer = window.setTimeout(() => (copied.value = null), 2000)
  } catch {
    error.value =
      what === 'link'
        ? tr('Der Browser erlaubt das Kopieren nicht. Markiere den Link und kopiere ihn selbst.', 'The browser does not allow copying. Select the link and copy it yourself.')
        : tr('Der Browser erlaubt das Kopieren nicht. Lade stattdessen die LaTeX-Datei herunter.', 'The browser does not allow copying. Download the LaTeX file instead.')
  }
}

const formats = computed(() => [
  { label: 'PNG', hint: tr('Bild für Word und Chats', 'Image for Word and chats'), extension: 'png', type: 'image/png' },
  { label: 'SVG', hint: tr('Bild, beliebig vergrößerbar', 'Image, sharp at any size'), extension: 'svg', type: 'image/svg+xml' },
  { label: 'PDF', hint: tr('Zum Drucken', 'For printing'), extension: 'pdf', type: 'application/pdf' },
  { label: 'LaTeX', hint: tr('TikZ, direkt übersetzbar', 'TikZ, ready to compile'), extension: 'tex', type: 'application/x-tex' },
  { label: 'JSON', hint: tr('Zum Importieren', 'For importing'), extension: 'json', type: 'application/json' },
] as const)
type Format = (typeof formats.value)[number]

const contentOf = async (extension: Format['extension']): Promise<BlobPart> => {
  switch (extension) {
    case 'png':
      return toPng(drawing.value!)
    case 'svg':
      return svg.value
    case 'pdf':
      return toPdf(drawing.value!)
    case 'tex':
      return toTexFile(drawing.value!)
    case 'json':
      return JSON.stringify(JSON.parse(shareText(currentProject.value, props.tests)), null, 2)
  }
}

const download = async ({ extension, type }: Format) => {
  error.value = ''
  try {
    const url = URL.createObjectURL(new Blob([await contentOf(extension)], { type }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = fileName(currentProject.value.name, extension)
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (e) {
    error.value = e instanceof Error ? e.message : tr('Die Datei konnte nicht erstellt werden.', 'The file could not be created.')
  }
}
</script>

<template>
  <AppDialog :open="open" :title="tr('Teilen und exportieren', 'Share and export')" width="36rem" @close="emit('close')">
    <p v-if="!drawing" class="text-sm">{{ tr('Zeichne zuerst einen Zustand.', 'Draw a state first.') }}</p>
    <div v-else class="space-y-5 text-sm">
      <img :src="svgUrl(svg)" :alt="tr(`Zeichnung von ${currentProject.name}`, `Drawing of ${currentProject.name}`)" class="h-52 w-full rounded-md border bg-white object-contain p-2" />

      <section>
        <label for="share-link" class="font-medium">Link</label>
        <p class="mt-0.5 leading-relaxed text-muted-foreground">
          {{ tr('Wer ihn öffnet, bekommt eine eigene Kopie mit Testfällen. Spätere Änderungen sind nicht enthalten.', 'Whoever opens it gets their own copy with the test cases. Later changes are not included.') }}
        </p>
        <div class="mt-2 flex gap-2">
          <input id="share-link" :value="link" readonly class="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2.5 font-mono text-xs" @focus="($event.target as HTMLInputElement).select()" />
          <button type="button" class="btn btn-primary w-36" :disabled="!link" @click="copy('link', link)">
            <Check v-if="copied === 'link'" /><Copy v-else />{{ copied === 'link' ? tr('Kopiert', 'Copied') : tr('Link kopieren', 'Copy link') }}
          </button>
        </div>
      </section>

      <section>
        <h3 class="font-medium">{{ tr('Datei', 'File') }}</h3>
        <ul class="mt-2 grid gap-2 sm:grid-cols-2">
          <li v-for="format in formats" :key="format.extension">
            <button type="button" class="option" @click="download(format)">
              <span class="w-12 font-medium">{{ format.label }}</span>
              <span class="text-muted-foreground">{{ format.hint }}</span>
            </button>
          </li>
          <li>
            <button type="button" class="option" @click="copy('latex', toTikzSnippet(drawing))">
              <Check v-if="copied === 'latex'" class="h-4 w-4" /><Copy v-else class="h-4 w-4" />
              <span class="font-medium">{{ copied === 'latex' ? tr('Kopiert', 'Copied') : tr('LaTeX-Code kopieren', 'Copy LaTeX code') }}</span>
            </button>
          </li>
        </ul>
      </section>
      <p v-if="error" class="text-destructive" role="alert">{{ error }}</p>
    </div>
  </AppDialog>
</template>

<style scoped>
.option {
  @apply flex h-10 w-full items-center gap-2 rounded-md border px-3 text-left transition-colors hover:bg-muted;
}
</style>
