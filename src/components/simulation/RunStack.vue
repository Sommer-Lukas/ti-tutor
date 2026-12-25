<!-- RunStack.vue — The stack of a pushdown automaton as a pile. -->

<script setup lang="ts">
import { computed } from 'vue'
import type { Run } from '@/lib/run'
import { tr } from '@/lib/i18n'

const props = defineProps<{ run: Run; index: number }>()

/** More than this does not fit; the lower part is summed up. */
const VISIBLE = 12

const items = computed(() => props.run.frames[props.index]?.stackItems ?? [])
const hidden = computed(() => Math.max(0, items.value.length - VISIBLE))
const shown = computed(() => items.value.slice(hidden.value).reverse())
</script>

<template>
  <section class="flex w-28 shrink-0 flex-col border-r px-4 py-3" :aria-label="tr('Keller', 'Stack')">
    <h3 class="text-xs text-muted-foreground">{{ tr('Keller', 'Stack') }}</h3>
    <div class="flex min-h-0 flex-1 flex-col justify-end pt-3">
      <TransitionGroup name="stack" tag="ol" class="relative font-mono">
        <li
          v-for="(item, i) in shown"
          :key="item.id"
          class="mb-1 flex h-8 w-full items-center justify-center rounded border bg-card"
          :class="{ 'border-primary bg-primary font-semibold text-primary-foreground': i === 0 }"
          :aria-label="i === 0 ? tr(`${item.symbol}, oben`, `${item.symbol}, top`) : undefined"
        >
          {{ item.symbol }}
        </li>
      </TransitionGroup>
      <p v-if="hidden" class="py-1 text-center text-xs text-muted-foreground">+ {{ hidden }} darunter</p>
      <div class="border-t-2 border-foreground pt-1.5 text-center text-xs text-muted-foreground">
        {{ items.length ? tr('Boden', 'Bottom') : tr('leer', 'empty') }}
      </div>
    </div>
  </section>
</template>

<style scoped>
.stack-enter-active,
.stack-leave-active {
  transition:
    transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.2s;
}
.stack-enter-from,
.stack-leave-to {
  opacity: 0;
  transform: translateY(-2.5rem);
}
/* Taken out of the pile at once, so that the symbol below becomes the top. */
.stack-leave-active {
  position: absolute;
  left: 0;
  right: 0;
  top: -2.25rem;
}
</style>
