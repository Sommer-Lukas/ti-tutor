<!--
  GpuNotice.vue — How to let Chrome on Linux use the graphics card.

  Web pages can neither change nor open chrome:// addresses, so the address is
  offered for copying.
-->

<script setup lang="ts">
import { ref } from 'vue'
import { Check, Copy, Info } from 'lucide-vue-next'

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
    <h4 id="gpu-notice" class="flex items-center gap-2 font-medium"><Info class="h-4 w-4 shrink-0 text-primary" />Chrome nutzt deine Grafikkarte nicht</h4>
    <p class="mt-1">
      Die KI läuft trotzdem, aber langsamer auf dem Prozessor. Mit einem Chrome-Flag schaltest du die Grafikkarte frei, am
      besten vor dem Herunterladen:
    </p>
    <ol class="mt-2 list-decimal space-y-1.5 pl-5">
      <li>
        Diese Adresse in einem neuen Tab öffnen:
        <span class="mt-1 flex items-center gap-1.5">
          <code ref="address" class="min-w-0 select-all break-all rounded border bg-card px-2 py-1 font-mono text-[0.8125rem]">{{ ADDRESS }}</code>
          <button type="button" class="btn btn-outline !h-8 !px-2.5" @click="copy">
            <Check v-if="copied" /><Copy v-else />{{ copied ? 'Kopiert' : 'Kopieren' }}
          </button>
        </span>
      </li>
      <li>„Vulkan“ auf „Enabled“ stellen.</li>
      <li>Chrome neu starten und das Modell herunterladen, auch wenn es schon geladen war.</li>
    </ol>
    <p class="mt-2 text-muted-foreground">
      Flags sind Testfunktionen von Chrome. Dieses gilt für alle Webseiten und kann zu Anzeigefehlern führen. Mit „Default“
      machst du es rückgängig.
    </p>
  </section>
</template>
