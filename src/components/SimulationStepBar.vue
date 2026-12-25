<!--
  SimulationStepBar.vue — The word above the canvas while it is being read.

  A Turing machine shows its tape around the head instead.
-->

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { Run } from '@/lib/run'
import { tapeSymbol } from '@/lib/simulationDisplay'

const props = defineProps<{ run: Run; index: number }>()

const CELLS_PER_SIDE = 7

const frame = computed(() => props.run.frames[props.index])
const isTape = computed(() => props.run.type === 'TM')

const cells = computed(() => {
  if (!isTape.value) {
    const read = frame.value?.consumedInput.length ?? 0
    return [...props.run.input].map((symbol, i) => ({ key: i, symbol, isHead: i === read, isRead: i < read }))
  }
  // Fixed-size window of the tape with the head in the middle.
  const head = frame.value?.headPosition ?? 0
  return Array.from({ length: CELLS_PER_SIDE * 2 + 1 }, (_, i) => {
    const at = head - CELLS_PER_SIDE + i
    return { key: i, symbol: tapeSymbol(frame.value?.tape?.[at] ?? '□'), isHead: at === head, isRead: false }
  })
})

/** On small screens the pile next to the canvas is hidden. */
const stack = computed(() => [...(frame.value?.stack ?? [])].reverse().join(' ') || 'leer')

const row = ref<HTMLElement | null>(null)
watch(cells, async () => {
  await nextTick()
  row.value?.querySelector('.is-head')?.scrollIntoView({ block: 'nearest', inline: 'center' })
})
</script>

<template>
  <div class="flex shrink-0 items-center gap-4 border-b bg-card px-5 py-2.5 text-sm">
    <span class="shrink-0 font-medium">{{ isTape ? 'Band' : 'Eingabe' }}</span>
    <div ref="row" class="flex min-w-0 gap-1 overflow-x-auto py-0.5 font-mono">
      <span
        v-for="cell in cells"
        :key="cell.key"
        class="flex h-8 w-8 shrink-0 items-center justify-center rounded border transition-colors"
        :class="
          cell.isHead
            ? 'is-head border-primary bg-primary font-semibold text-primary-foreground'
            : { 'border-transparent bg-muted text-muted-foreground': cell.isRead, 'text-muted-foreground': cell.symbol === '#' }
        "
        :aria-label="cell.isHead ? `${isTape ? 'Kopf auf' : 'Als Nächstes'} ${cell.symbol}` : undefined"
        >{{ cell.symbol }}</span
      >
      <span v-if="!cells.length" class="font-sans leading-8 text-muted-foreground">ε, das leere Wort</span>
    </div>
    <span v-if="run.type === 'PDA'" class="ml-auto shrink-0 md:hidden">
      Keller <code class="symbol">{{ stack }}</code>
    </span>
  </div>
</template>
