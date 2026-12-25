<!--
  GpuNotice.vue — How to let Chrome on Linux use the graphics card.

  Web pages can neither change nor open chrome:// addresses, so the address is
  offered for copying.
-->

<script setup lang="ts">
import { ref } from 'vue'
import { Check, Copy, Info } from 'lucide-vue-next'
import { tr } from '@/lib/i18n'

const ADDRESS = 'chrome://flags/#enable-vulkan'

const address = ref<HTMLElement | null>(null)
const copied = ref(false)

const copy = async () => {
  try {
    await navigator.clipboard.writeText(ADDRESS)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch {
    // Without permission the address is at least selected for Ctrl+C.
    if (address.value) window.getSelection()?.selectAllChildren(address.value)
  }
}
</script>

<template>
  <section class="rounded-md border border-primary/40 bg-accent/60 px-3.5 py-3 leading-relaxed" aria-labelledby="gpu-notice">
    <h4 id="gpu-notice" class="flex items-center gap-2 font-medium"><Info class="h-4 w-4 shrink-0 text-primary" />{{ tr('Chrome nutzt deine Grafikkarte nicht', 'Chrome is not using your graphics card') }}</h4>
    <p class="mt-1">
      {{ tr('Die KI läuft trotzdem, aber langsamer auf dem Prozessor. Mit einem Chrome-Flag schaltest du die Grafikkarte frei, am besten vor dem Herunterladen:', 'The AI still works, but more slowly on the processor. A Chrome flag unlocks the graphics card, ideally before you download a model:') }}
    </p>
    <ol class="mt-2 list-decimal space-y-1.5 pl-5">
      <li>
        {{ tr('Diese Adresse in einem neuen Tab öffnen:', 'Open this address in a new tab:') }}
        <span class="mt-1 flex items-center gap-1.5">
          <code ref="address" class="min-w-0 select-all break-all rounded border bg-card px-2 py-1 font-mono text-[0.8125rem]">{{ ADDRESS }}</code>
          <button type="button" class="btn btn-outline !h-8 !px-2.5" @click="copy">
            <Check v-if="copied" /><Copy v-else />{{ copied ? tr('Kopiert', 'Copied') : tr('Kopieren', 'Copy') }}
          </button>
        </span>
      </li>
      <li>{{ tr('„Vulkan“ auf „Enabled“ stellen.', 'Set “Vulkan” to “Enabled”.') }}</li>
      <li>{{ tr('Chrome neu starten und das Modell herunterladen, auch wenn es schon geladen war.', 'Restart Chrome and download the model, even if you had already downloaded it.') }}</li>
    </ol>
    <p class="mt-2 text-muted-foreground">
      {{ tr('Flags sind Testfunktionen von Chrome. Dieses gilt für alle Webseiten und kann zu Anzeigefehlern führen. Mit „Default“ machst du es rückgängig.', 'Flags are experimental Chrome features. This one applies to all websites and can cause display errors. Set it to “Default” to undo it.') }}
    </p>
  </section>
</template>
