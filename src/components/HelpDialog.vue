<!-- HelpDialog.vue — Gestures and shortcuts, matching the current automaton type. -->

<script setup lang="ts">
import { computed } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import type { AutomatonType } from '@/lib/automatonTypes'
import { tr } from '@/lib/i18n'

const props = defineProps<{ open: boolean; type: AutomatonType }>()
const emit = defineEmits<{ close: [] }>()

const labelHelp = computed<[string, string][]>(() => {
  if (props.type === 'PDA') {
    return [
      [tr('Beschriften', 'Label'), tr('Anklicken, dann a,$/aa tippen', 'Click it, then type a,$/aa')],
      [tr('Schreibweise', 'Notation'), tr('Eingabe,Kellerspitze/Push', 'input,stack top/push')],
      [tr('ε eingeben', 'Enter ε'), tr('Stelle leer lassen oder ε-Taste', 'Leave the place empty or use the ε button')],
      [tr('Dialog öffnen', 'Open the dialog'), tr('Doppelklick auf die Linie', 'Double-click the line')],
    ]
  }
  if (props.type === 'TM') {
    return [
      [tr('Beschriften', 'Label'), tr('Anklicken, dann a/R tippen', 'Click it, then type a/R')],
      [tr('Kopf bewegen', 'Move the head'), tr('a/L oder a/R', 'a/L or a/R')],
      [tr('Zeichen schreiben', 'Write a symbol'), tr('a/b, der Kopf bleibt stehen', 'a/b, the head stays')],
      [tr('Dialog öffnen', 'Open the dialog'), tr('Doppelklick auf die Linie', 'Double-click the line')],
    ]
  }
  return [[tr('Beschriften', 'Label'), tr('Anklicken, dann Zeichen tippen', 'Click it, then type a symbol')]]
})

const sections = computed<{ title: string; rows: [string, string][] }[]>(() => [
  {
    title: tr('Zustände', 'States'),
    rows: [
      [tr('Anlegen', 'Add'), tr('Doppelklick auf die Fläche', 'Double-click the canvas')],
      [tr('Umbenennen', 'Rename'), tr('Auswählen, dann tippen', 'Select it, then type')],
      [tr('Endzustand umschalten', 'Toggle final state'), tr('Doppelklick auf den Zustand', 'Double-click the state')],
      [tr('Mehrere auswählen', 'Select several'), tr('Umschalt + Ziehen oder Klick', 'Shift + drag or click')],
      [tr('Startpfeil drehen', 'Rotate the start arrow'), tr('Pfeil um den Zustand ziehen', 'Drag the arrow around the state')],
    ],
  },
  {
    title: tr('Übergänge', 'Transitions'),
    rows: [
      [tr('Erstellen', 'Create'), tr('Vom Rand eines Zustands ziehen', 'Drag from the edge of a state')],
      [tr('Alternativ', 'Or'), tr('Rechtsklick, dann Ziel anklicken', 'Right-click, then click the target')],
      [tr('Schleife', 'Loop'), tr('Vom Rand hinaus und zurück ziehen', 'Drag out from the edge and back')],
      [tr('Biegen', 'Bend'), tr('Linie ziehen', 'Drag the line')],
      [tr('Schleife vergrößern, drehen', 'Resize or rotate a loop'), tr('Schleife ziehen', 'Drag the loop')],
      ...labelHelp.value,
    ],
  },
  {
    title: tr('Bearbeiten und Simulieren', 'Editing and simulating'),
    rows: [
      [tr('Löschen', 'Delete'), tr('Entf', 'Del')],
      [tr('Rückgängig, Wiederholen', 'Undo, redo'), tr('Strg + Z, Strg + Umschalt + Z', 'Ctrl + Z, Ctrl + Shift + Z')],
      [tr('Auswahl aufheben', 'Clear the selection'), 'Esc'],
      [tr('Simulation starten', 'Start the simulation'), 'F5'],
      [tr('Abspielen, Anhalten', 'Play, pause'), tr('Leertaste', 'Space')],
      [tr('Schritt vor, zurück', 'Step forward, back'), tr('→ oder F10, ←', '→ or F10, ←')],
      [tr('Simulation beenden', 'Stop the simulation'), tr('Umschalt + F5', 'Shift + F5')],
    ],
  },
])
</script>

<template>
  <AppDialog :open="open" :title="tr('Bedienung', 'How to use the editor')" width="34rem" @close="emit('close')">
    <section v-for="section in sections" :key="section.title" class="mt-5 first:mt-0">
      <h3 class="mb-1 text-sm font-semibold">{{ section.title }}</h3>
      <dl class="divide-y text-sm">
        <div v-for="[action, how] in section.rows" :key="action" class="flex justify-between gap-6 py-1.5">
          <dt>{{ action }}</dt>
          <dd class="text-right text-muted-foreground">{{ how }}</dd>
        </div>
      </dl>
    </section>
    <p class="mt-5 border-t pt-4 text-sm text-muted-foreground">
      {{ tr('Entwickelt von', 'Made by') }} <a class="link" href="https://sommer-lukas.github.io/">Lukas Sommer</a>{{ tr(', auch auf', ', also on') }}
      <a class="link" href="https://github.com/Sommer-Lukas">GitHub</a> {{ tr('und', 'and') }}
      <a class="link" href="https://www.linkedin.com/in/sommer-lukas/">LinkedIn</a>.
    </p>
  </AppDialog>
</template>
