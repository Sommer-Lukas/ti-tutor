<!--
  RunTape.vue — The tape of a Turing machine after every step, one row each, so
  that the path of the head becomes visible. Only cells in view are rendered.
-->

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { Run } from '@/lib/run'
import { stateLabel, tapeSymbol } from '@/lib/simulationDisplay'
import { tr } from '@/lib/i18n'

const props = defineProps<{ run: Run; index: number }>()
const emit = defineEmits<{ seek: [step: number] }>()

const ROW = 26
const CELL = 22
const LABEL = 60

const scroller = ref<HTMLElement | null>(null)
const view = ref({ top: 0, height: 800, left: 0, width: 320 })

const start = computed(() => Math.min(...props.run.frames.map((f) => f.tapeStart)))
const columns = computed(
  () => Math.max(...props.run.frames.map((f) => f.tapeStart + (f.tape?.length ?? 0))) - start.value,
)
const headColumn = (i: number) => {
  const f = props.run.frames[i]
  return f ? f.tapeStart + (f.headPosition ?? 0) - start.value : 0
}

const rows = computed(() => {
  const first = Math.max(0, Math.floor(view.value.top / ROW) - 5)
  const last = Math.min(props.run.frames.length, Math.ceil((view.value.top + view.value.height) / ROW) + 5)
  const from = Math.floor(view.value.left / CELL) - 3 + start.value
  const to = Math.ceil((view.value.left + view.value.width) / CELL) + 3 + start.value
  return props.run.frames.slice(first, last).map((f, k) => ({
    step: first + k,
    state: stateLabel(f.states[0] ?? ''),
    head: headColumn(first + k),
    tape: (f.tape ?? []).map(tapeSymbol).join(''),
    cells: (f.tape ?? [])
      .map((symbol, i) => ({ at: f.tapeStart + i, symbol }))
      .slice(Math.max(0, from - f.tapeStart), Math.max(0, to - f.tapeStart))
      .map(({ at, symbol }) => ({ column: at - start.value, symbol: tapeSymbol(symbol) })),
  }))
})

const measure = () => {
  const el = scroller.value
  if (el) view.value = {
    top: el.scrollTop,
    height: el.clientHeight || 800,
    left: el.scrollLeft,
    width: el.clientWidth || 320,
  }
}

/** Keeps the current row and the head in sight. */
const follow = async () => {
  await nextTick()
  const el = scroller.value
  if (!el) return
  const top = props.index * ROW
  if (top < el.scrollTop) el.scrollTop = top
  if (top + ROW * 2 > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW * 2 - el.clientHeight
  const left = headColumn(props.index) * CELL
  if (left < el.scrollLeft) el.scrollLeft = left - CELL
  if (left + LABEL + CELL * 2 > el.scrollLeft + el.clientWidth) {
    el.scrollLeft = left + LABEL + CELL * 2 - el.clientWidth
  }
  measure()
}
onMounted(follow)
watch(() => props.index, follow)
</script>

<template>
  <div ref="scroller" class="min-h-0 flex-1 overflow-auto py-2" @scroll.passive="measure">
    <div
      class="relative min-w-full"
      :style="{ height: `${run.frames.length * ROW}px`, width: `${LABEL + columns * CELL + 12}px` }"
    >
      <button
        v-for="row in rows"
        :key="row.step"
        type="button"
        class="absolute left-0 block w-full text-left text-[0.8125rem] transition-colors"
        :class="[row.step === index ? 'bg-accent' : 'hover:bg-muted', { 'opacity-40': row.step > index }]"
        :style="{ top: `${row.step * ROW}px`, height: `${ROW}px` }"
        :aria-label="tr(`Schritt ${row.step}: ${row.state}, Band ${row.tape}`, `Step ${row.step}: ${row.state}, tape ${row.tape}`)"
        :aria-current="row.step === index ? 'step' : undefined"
        @click="emit('seek', row.step)"
      >
        <span
          class="sticky left-0 z-10 block truncate pl-4 pr-1 font-medium"
          :class="row.step === index ? 'bg-accent' : 'bg-card'"
          :style="{ width: `${LABEL}px`, lineHeight: `${ROW}px` }"
          >{{ row.state }}</span
        >
        <span
          v-for="cell in row.cells"
          :key="cell.column"
          class="absolute top-0.5 flex items-center justify-center rounded-sm font-mono"
          :class="
            cell.column === row.head
              ? 'bg-primary font-semibold text-primary-foreground'
              : { 'text-muted-foreground': cell.symbol === '#' }
          "
          :style="{ left: `${LABEL + cell.column * CELL}px`, width: `${CELL - 2}px`, height: `${ROW - 4}px` }"
          >{{ cell.symbol }}</span
        >
      </button>
    </div>
  </div>
</template>
