<!--
  RunPaths.vue — All paths of an NFA at once.

  Time runs downwards, every state has its own column. Paths that meet in the
  same state continue together.
-->

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { pathFates } from '@/lib/run'
import type { PathFate, Run } from '@/lib/run'
import { currentProject } from '@/lib/automatonStore'
import { tr } from '@/lib/i18n'
import { stateLabel } from '@/lib/simulationDisplay'

const props = defineProps<{ run: Run; index: number }>()
const emit = defineEmits<{ seek: [step: number] }>()

const ROW = 58
const COLUMN = 54
const LEFT = 50
const TOP = 28
const RADIUS = 16

const scroller = ref<HTMLElement | null>(null)

const fates = computed(() => pathFates(props.run, currentProject.value.states))
const columns = computed(() => {
  const seen = new Set(props.run.frames.flatMap((f) => f.states))
  return currentProject.value.states.filter((s) => seen.has(s.id)).map((s) => s.id)
})
const x = (id: string) => LEFT + COLUMN / 2 + columns.value.indexOf(id) * COLUMN
const y = (step: number) => TOP + step * ROW

const width = computed(() => LEFT + columns.value.length * COLUMN + 8)
const height = computed(() => y(props.run.frames.length - 1) + TOP)

const isFinal = (id: string) => !!currentProject.value.states.find((s) => s.id === id)?.isFinal
const nodes = computed(() =>
  props.run.frames.flatMap((f, step) => f.states.map((id) => ({ id, step, fate: fates.value[step]!.get(id)! }))),
)
const links = computed(() =>
  props.run.frames.flatMap((f, step) =>
    f.moves.map((m) => {
      // Lines end at the border of the circles.
      const dx = x(m.to) - x(m.from)
      const cut = RADIUS / Math.hypot(dx, ROW)
      return {
        step,
        key: `${step}-${m.transitionId}`,
        fate: fates.value[step]!.get(m.to)!,
        x1: x(m.from) + dx * cut,
        y1: y(step - 1) + ROW * cut,
        x2: x(m.to) - dx * cut,
        y2: y(step) - ROW * cut,
      }
    }),
  ),
)

const LEGEND: Record<PathFate, [german: string, english: string]> = {
  accepting: ['endet in einem Endzustand', 'ends in a final state'],
  ended: ['endet woanders', 'ends elsewhere'],
  dead: ['bleibt stecken', 'gets stuck'],
}
const legend = computed(() => {
  const present = new Set(nodes.value.map((n) => n.fate))
  return (Object.keys(LEGEND) as PathFate[]).filter((fate) => present.has(fate))
})

watch(
  () => props.index,
  async (index) => {
    await nextTick()
    const el = scroller.value
    if (!el) return
    if (y(index) + ROW > el.scrollTop + el.clientHeight) el.scrollTop = y(index) + ROW - el.clientHeight
    if (y(index) - ROW < el.scrollTop) el.scrollTop = y(index) - ROW
  },
)
</script>

<template>
  <div ref="scroller" class="relative min-h-0 flex-1 overflow-auto">
    <div class="relative min-w-full" :style="{ width: `${width}px`, height: `${height}px` }">
      <button
        v-for="(frame, i) in run.frames"
        :key="i"
        type="button"
        class="absolute inset-x-2 rounded-md transition-colors"
        :class="i === index ? 'bg-accent' : 'hover:bg-muted'"
        :style="{ top: `${y(i) - 22}px`, height: '44px' }"
        :aria-label="`${tr('Schritt', 'Step')} ${i}: ${frame.states.map(stateLabel).join(', ')}`"
        :aria-current="i === index ? 'step' : undefined"
        @click="emit('seek', i)"
      />
      <svg class="pointer-events-none absolute left-0 top-0" :width="width" :height="height" aria-hidden="true">
        <text
          v-for="(symbol, i) in run.input.slice(0, run.frames.length - 1)"
          :key="`s${i}`"
          x="24"
          :y="y(i) + ROW / 2 + 5"
          class="symbol-read"
        >
          {{ symbol }}
        </text>
        <line
          v-for="l in links"
          :key="l.key"
          :x1="l.x1"
          :y1="l.y1"
          :x2="l.x2"
          :y2="l.y2"
          :class="['link', l.fate, { future: l.step > index }]"
        />
        <g v-for="n in nodes" :key="`${n.step}-${n.id}`" :class="['node', n.fate, { future: n.step > index }]">
          <circle :cx="x(n.id)" :cy="y(n.step)" :r="RADIUS" />
          <circle v-if="isFinal(n.id)" :cx="x(n.id)" :cy="y(n.step)" :r="RADIUS - 3" />
          <text :x="x(n.id)" :y="y(n.step) + 4">{{ stateLabel(n.id).slice(0, 4) }}</text>
        </g>
      </svg>
    </div>
  </div>
  <ul class="flex shrink-0 flex-wrap gap-x-4 gap-y-1 border-t px-4 py-2.5 text-xs">
    <li v-for="fate in legend" :key="fate" class="flex items-center gap-1.5">
      <svg width="14" height="14" :class="['node', fate]" aria-hidden="true"><circle cx="7" cy="7" r="5.5" /></svg>
      {{ tr(...LEGEND[fate]) }}
    </li>
  </ul>
</template>

<style scoped>
text {
  text-anchor: middle;
  font-size: 12px;
  font-weight: 500;
  fill: hsl(var(--foreground));
}
.symbol-read {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 14px;
  fill: hsl(var(--muted-foreground));
}
.link {
  stroke: hsl(var(--foreground));
  stroke-width: 1.5;
}
.node circle {
  fill: hsl(var(--card));
  stroke: hsl(var(--foreground));
  stroke-width: 1.5;
}
.accepting circle,
.link.accepting {
  stroke: hsl(var(--success));
  stroke-width: 2.25;
}
.dead circle,
.link.dead {
  stroke: hsl(var(--input));
  stroke-dasharray: 3 3;
}
.dead text {
  fill: hsl(var(--muted-foreground));
}
.future {
  opacity: 0.35;
}
</style>
