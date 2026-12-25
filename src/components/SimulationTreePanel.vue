<!--
  SimulationTreePanel.vue — The whole run next to the canvas.

  Every automaton type gets the view that explains it best: the steps of a DFA,
  all paths of an NFA, the stack of a PDA and the tape history of a TM.
-->

<script setup lang="ts">
import { computed } from 'vue'
import type { Run } from '@/lib/run'
import RunPaths from './simulation/RunPaths.vue'
import RunStack from './simulation/RunStack.vue'
import RunSteps from './simulation/RunSteps.vue'
import RunTape from './simulation/RunTape.vue'
import { tr } from '@/lib/i18n'

defineProps<{ run: Run; index: number }>()
const emit = defineEmits<{ seek: [step: number] }>()

const titles = computed(() => ({ DFA: tr('Ablauf', 'Steps'), NFA: tr('Alle Wege', 'All paths'), PDA: tr('Ablauf', 'Steps'), TM: tr('Bandverlauf', 'Tape history') }))
</script>

<template>
  <aside class="flex w-80 shrink-0 flex-col border-l bg-card max-md:hidden" :aria-label="titles[run.type]">
    <header class="flex h-12 shrink-0 items-center border-b px-4">
      <h2 class="text-sm font-semibold">{{ titles[run.type] }}</h2>
    </header>
    <RunPaths v-if="run.type === 'NFA'" :run="run" :index="index" @seek="emit('seek', $event)" />
    <RunTape v-else-if="run.type === 'TM'" :run="run" :index="index" @seek="emit('seek', $event)" />
    <div v-else class="flex min-h-0 flex-1">
      <RunStack v-if="run.type === 'PDA'" :run="run" :index="index" />
      <RunSteps :run="run" :index="index" @seek="emit('seek', $event)" />
    </div>
  </aside>
</template>
