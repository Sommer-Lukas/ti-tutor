<!-- SimulationControls.vue — Playback of a simulation: buttons, speed and slider. -->

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Pause, Play, RotateCcw, StepBack, StepForward, X } from 'lucide-vue-next'
import { SPEEDS } from '@/lib/playback'
import type { usePlayback } from '@/lib/playback'
import type { Run } from '@/lib/run'
import { stateLabels, tapeSymbol } from '@/lib/simulationDisplay'
import { decimal, tr } from '@/lib/i18n'

const props = defineProps<{ run: Run; playback: ReturnType<typeof usePlayback> }>()
const emit = defineEmits<{ stop: [] }>()

const { position, index, isAtEnd, isPlaying, speed, play, pause, next, previous, seek, settle } = props.playback

const last = computed(() => props.run.frames.length - 1)
const isResting = computed(() => position.value >= last.value)

const verdict = computed(() => {
  if (!isAtEnd.value) return null
  if (props.run.accepted) return { ok: true, text: tr('Akzeptiert', 'Accepted') }
  if (props.run.isOneOfSeveralPaths) return { ok: false, text: tr('Abgelehnt, denn kein Weg akzeptiert. Du siehst einen davon.', 'Rejected, because no path accepts. You see one of them.') }
  if (!props.run.blocked) return { ok: false, text: tr('Abgelehnt', 'Rejected') }
  const end = props.run.frames[last.value]!
  const symbol = props.run.type === 'TM' ? tapeSymbol(end.tape?.[end.headPosition ?? 0] ?? '□') : end.remainingInput.charAt(0)
  const where = `in ${stateLabels(end.currentState)}`
  const [de, en] = symbol ? [` für „${symbol}“`, ` for “${symbol}”`] : ['', '']
  return { ok: false, text: tr(`Abgelehnt, kein Übergang ${where}${de}`, `Rejected, no transition ${where}${en}`) }
})
</script>

<template>
  <div class="flex items-center gap-1" role="group" :aria-label="tr('Wiedergabe', 'Playback')">
    <button type="button" class="tool" :title="tr('Schritt zurück (←)', 'Step back (←)')" :aria-label="tr('Schritt zurück', 'Step back')" :disabled="position <= 0" @click="previous"><StepBack /></button>
    <button v-if="isPlaying" type="button" class="btn btn-primary !w-9 !px-0" :title="tr('Anhalten (Leertaste)', 'Pause (space)')" :aria-label="tr('Anhalten', 'Pause')" @click="pause"><Pause /></button>
    <button
      v-else
      type="button"
      class="btn btn-primary !w-9 !px-0"
      :title="isResting ? tr('Von vorn (Leertaste)', 'Start over (space)') : tr('Abspielen (Leertaste)', 'Play (space)')"
      :aria-label="isResting ? tr('Von vorn', 'Start over') : tr('Abspielen', 'Play')"
      :disabled="last === 0"
      @click="play"
    >
      <RotateCcw v-if="isResting" /><Play v-else />
    </button>
    <button type="button" class="tool" :title="tr('Nächster Schritt (→ oder F10)', 'Next step (→ or F10)')" :aria-label="tr('Nächster Schritt', 'Next step')" :disabled="isResting" @click="next"><StepForward /></button>
  </div>

  <input
    type="range"
    class="min-w-32 max-w-md flex-1 cursor-pointer accent-[hsl(var(--primary))]"
    min="0"
    :max="last"
    step="any"
    :value="position"
    :disabled="last === 0"
    :aria-label="tr('Schritt', 'Step')"
    :aria-valuetext="tr(`Schritt ${index} von ${last}`, `Step ${index} of ${last}`)"
    @input="seek(Number(($event.target as HTMLInputElement).value))"
    @change="settle"
  />
  <span class="whitespace-nowrap tabular-nums text-muted-foreground">{{ tr(`Schritt ${index} von ${last}`, `Step ${index} of ${last}`) }}</span>

  <select v-model.number="speed" class="field h-8 px-1.5" :aria-label="tr('Geschwindigkeit', 'Speed')" :title="tr('Geschwindigkeit', 'Speed')">
    <option v-for="s in SPEEDS" :key="s" :value="s">{{ decimal(String(s).replace('.', ',')) }}×</option>
  </select>

  <p v-if="verdict" class="flex items-center gap-1.5 font-semibold" :class="verdict.ok ? 'text-success' : 'text-destructive'" role="status">
    <Check v-if="verdict.ok" class="h-4 w-4 shrink-0" /><X v-else class="h-4 w-4 shrink-0" />{{ verdict.text }}
  </p>
  <button type="button" class="btn btn-outline ml-auto" :title="tr('Beenden (Umschalt+F5)', 'Stop (Shift+F5)')" @click="emit('stop')">{{ tr('Beenden', 'Stop') }}</button>
</template>
