<!-- HelpDialog.vue — Gestures and shortcuts, matching the current automaton type. -->

<script setup lang="ts">
import { computed } from 'vue'
import AppDialog from '@/components/AppDialog.vue'
import type { AutomatonType } from '@/lib/automatonTypes'

const props = defineProps<{ open: boolean; type: AutomatonType }>()
const emit = defineEmits<{ close: [] }>()

const labelHelp = computed<[string, string][]>(() => {
  if (props.type === 'PDA') {
    return [
      ['Beschriften', 'Anklicken, dann a,$/aa tippen'],
      ['Schreibweise', 'Eingabe,Kellerspitze/Push'],
      ['ε eingeben', 'Stelle leer lassen oder ε-Taste'],
      ['Dialog öffnen', 'Doppelklick auf die Linie'],
    ]
  }
  if (props.type === 'TM') {
    return [
      ['Beschriften', 'Anklicken, dann a/R tippen'],
      ['Kopf bewegen', 'a/L oder a/R'],
      ['Zeichen schreiben', 'a/b, der Kopf bleibt stehen'],
      ['Dialog öffnen', 'Doppelklick auf die Linie'],
    ]
  }
  return [['Beschriften', 'Anklicken, dann Zeichen tippen']]
})

const sections = computed<{ title: string; rows: [string, string][] }[]>(() => [
  {
    title: 'Zustände',
    rows: [
      ['Anlegen', 'Doppelklick auf die Fläche'],
      ['Umbenennen', 'Auswählen, dann tippen'],
      ['Endzustand umschalten', 'Doppelklick auf den Zustand'],
      ['Mehrere auswählen', 'Umschalt + Ziehen oder Klick'],
      ['Startpfeil drehen', 'Pfeil um den Zustand ziehen'],
    ],
  },
  {
    title: 'Übergänge',
    rows: [
      ['Erstellen', 'Vom Rand eines Zustands ziehen'],
      ['Alternativ', 'Rechtsklick, dann Ziel anklicken'],
      ['Schleife', 'Vom Rand hinaus und zurück ziehen'],
      ['Biegen', 'Linie ziehen'],
      ['Schleife vergrößern, drehen', 'Schleife ziehen'],
      ...labelHelp.value,
    ],
  },
  {
    title: 'Bearbeiten und Simulieren',
    rows: [
      ['Löschen', 'Entf'],
      ['Rückgängig, Wiederholen', 'Strg + Z, Strg + Umschalt + Z'],
      ['Auswahl aufheben', 'Esc'],
      ['Simulation starten', 'F5'],
      ['Abspielen, Anhalten', 'Leertaste'],
      ['Schritt vor, zurück', '→ oder F10, ←'],
      ['Simulation beenden', 'Umschalt + F5'],
    ],
  },
])
</script>

<template>
  <AppDialog :open="open" title="Bedienung" width="34rem" @close="emit('close')">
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
      Entwickelt von <a class="link" href="https://sommer-lukas.github.io/">Lukas Sommer</a>, auch auf
      <a class="link" href="https://github.com/Sommer-Lukas">GitHub</a> und
      <a class="link" href="https://www.linkedin.com/in/sommer-lukas/">LinkedIn</a>.
    </p>
  </AppDialog>
</template>
