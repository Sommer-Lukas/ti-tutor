<!-- RunSteps.vue — The steps of a run as a list; a click jumps to a step. -->

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { ArrowRight } from 'lucide-vue-next'
import { tr } from '@/lib/i18n'
import type { Run } from '@/lib/run'
import { stateLabels, tapeSymbol } from '@/lib/simulationDisplay'

const props = defineProps<{ run: Run; index: number }>()
const emit = defineEmits<{ seek: [step: number] }>()

const list = ref<HTMLElement | null>(null)

watch(
  () => props.index,
  async (index) => {
    await nextTick()
    list.value?.children[index]?.scrollIntoView({ block: 'nearest' })
  },
)

const via = (i: number) => {
  const t = props.run.frames[i]?.transition
  return t ? tapeSymbol(t.symbol) : ''
}
</script>

<template>
  <ol ref="list" class="min-h-0 flex-1 overflow-y-auto p-2 text-sm">
    <li v-for="(frame, i) in run.frames" :key="i">
      <button
        type="button"
        class="flex min-h-9 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors"
        :class="i === index ? 'bg-accent' : ['hover:bg-muted', { 'text-muted-foreground': i > index }]"
        :aria-current="i === index ? 'step' : undefined"
        :aria-label="`${tr('Schritt', 'Step')} ${i}: ${via(i) ? `${via(i)}, ` : ''}${stateLabels(frame.currentState)}`"
        @click="emit('seek', i)"
      >
        <span class="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">{{ i }}</span>
        <template v-if="via(i)">
          <code class="min-w-0 break-all font-mono text-[0.8125rem]">{{ via(i) }}</code>
          <ArrowRight class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </template>
        <span class="font-medium">{{ stateLabels(frame.currentState) }}</span>
      </button>
    </li>
  </ol>
</template>
