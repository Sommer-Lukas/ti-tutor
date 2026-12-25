<!--
  SettingsDialog.vue — Switches for the AI features and management of the
  downloaded language model.
-->

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Trash2 } from 'lucide-vue-next'
import AppDialog from '@/components/AppDialog.vue'
import GpuNotice from '@/components/GpuNotice.vue'
import {
  MODELS,
  Cancelled,
  aiSettings,
  aiState,
  backend,
  canUnlockGpu,
  detectSupport,
  download,
  hasFiles,
  isInstalled,
  isPartial,
  removeModel,
  shutdown,
  support,
  usesGpu,
} from '@/lib/ai/engine'
import type { ModelKey } from '@/lib/ai/engine'
import { install, installEvent, isOfflineReady } from '@/lib/offline'
import { decimal, language, setLanguage, tr } from '@/lib/i18n'
import type { Language } from '@/lib/i18n'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const keys = Object.keys(MODELS) as ModelKey[]
const choice = ref<ModelKey>(aiSettings.model)
const error = ref('')
const removing = ref(false)

const isDownloading = computed(() => aiState.target !== null)
const percent = computed(() => Math.round(aiState.progress * 100))

watch(
  () => props.open,
  (open) => {
    if (!open) return
    void detectSupport()
    choice.value = aiState.target ?? aiSettings.model
    error.value = ''
  },
  { immediate: true },
)

/** Runs an action and shows what went wrong, unless the user cancelled it. */
const attempt = async (action: () => Promise<void>) => {
  error.value = ''
  try {
    await action()
  } catch (e) {
    if (!(e instanceof Cancelled)) error.value = e instanceof Error ? e.message : String(e)
  }
}

const choose = (key: ModelKey) => {
  choice.value = key
  if (isInstalled(key)) aiSettings.model = key
}

const remove = async (key: ModelKey) => {
  removing.value = true
  await attempt(() => removeModel(key))
  removing.value = false
}

const switches = computed(() => [
  {
    key: 'enabled',
    title: tr('Erklären', 'Explain'),
    text: tr('Erklärt Testergebnisse, beantwortet Fragen im Chat und gibt Tipps zu Aufgaben.', 'Explains test results, answers questions in the chat and gives hints for exercises.'),
  },
  {
    key: 'create',
    title: tr('Erstellen', 'Create'),
    text: tr('Baut aus einer Beschreibung wie „endet auf ab“ einen fertigen DEA. Zu finden unter „Neuer Automat“.', 'Builds a finished DFA from a description such as “ends in ab”. You find it under “New automaton”.'),
  },
] as const)

const toggle = (key: 'enabled' | 'create', isOn: boolean) => {
  aiSettings[key] = isOn
  if (!aiSettings.enabled && !aiSettings.create) shutdown()
}
</script>

<template>
  <AppDialog :open="open" :title="tr('Einstellungen', 'Settings')" width="35rem" @close="emit('close')">
    <label class="mb-5 flex items-center justify-between gap-6 border-b pb-4 text-sm font-medium">
      {{ tr('Sprache', 'Language') }}
      <select class="field h-9 px-2 font-normal" :value="language" @change="setLanguage(($event.target as HTMLSelectElement).value as Language)">
        <option value="de" lang="de">Deutsch</option>
        <option value="en" lang="en">English</option>
      </select>
    </label>
    <div v-if="isOfflineReady || installEvent" class="mb-5 flex items-center justify-between gap-6 border-b pb-4 text-sm">
      <div>
        <h3 class="font-medium">{{ tr('Ohne Internet nutzen', 'Use without internet') }}</h3>
        <p class="mt-0.5 leading-relaxed text-muted-foreground">
          {{
            tr(
              'Stateflow ist auf diesem Gerät gespeichert und startet auch ohne Verbindung. Deine Automaten bleiben hier.',
              'Stateflow is stored on this device and also starts without a connection. Your automata stay here.',
            )
          }}
        </p>
      </div>
      <button v-if="installEvent" type="button" class="btn btn-outline shrink-0" @click="install">{{ tr('Als App installieren', 'Install as an app') }}</button>
    </div>
    <h3 class="text-sm font-medium">{{ tr('KI-Funktionen', 'AI features') }}</h3>
    <p class="mt-0.5 text-sm leading-relaxed text-muted-foreground">{{ tr('Ausgeschaltet verschwinden alle Knöpfe dazu.', 'When switched off, all their buttons disappear.') }}</p>
    <label v-for="s in switches" :key="s.key" class="mt-3 flex cursor-pointer items-start justify-between gap-6">
      <span>
        <span class="block text-sm font-medium">{{ s.title }}</span>
        <span class="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{{ s.text }}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        class="switch"
        :checked="aiSettings[s.key]"
        @change="toggle(s.key, ($event.target as HTMLInputElement).checked)"
      />
    </label>

    <div v-if="aiSettings.enabled || aiSettings.create" class="mt-5 border-t pt-4 text-sm">
      <p v-if="support === 'no'" class="leading-relaxed">
        {{ tr('Dieser Browser kann das Sprachmodell nicht ausführen. Abläufe, Tipps und einfache Beschreibungen funktionieren trotzdem.', 'This browser cannot run the language model. Runs, hints and simple descriptions work anyway.') }}
      </p>
      <template v-else>
        <h3 class="font-medium">{{ tr('Sprachmodell', 'Language model') }}</h3>
        <p class="mt-0.5 leading-relaxed text-muted-foreground">
          {{ tr('Wird einmal von Hugging Face geladen und läuft dann auf deinem Gerät. Deine Fragen und Automaten werden nicht übertragen.', 'Downloaded once from Hugging Face, then runs on your device. Your questions and automata are not sent anywhere.') }}
        </p>

        <GpuNotice v-if="canUnlockGpu" class="mt-3" />
        <p v-else-if="backend === 'cpu'" class="mt-2 leading-relaxed text-muted-foreground">
          {{ tr('Dein Browser stellt keine Grafikkarte bereit, deshalb rechnet der Prozessor. Antworten dauern dadurch länger.', 'Your browser does not provide a graphics card, so the processor is used. Answers take longer.') }}
        </p>

        <div class="mt-3 divide-y overflow-hidden rounded-md border" role="radiogroup" :aria-label="tr('Sprachmodell', 'Language model')">
          <div v-for="key in keys" :key="key" class="flex items-center pr-2" :class="{ 'bg-accent': choice === key }">
            <label class="flex min-w-0 flex-1 cursor-pointer items-start gap-3 py-2.5 pl-3">
              <input
                type="radio"
                name="ai-model"
                class="mt-1 accent-[hsl(var(--primary))]"
                :checked="choice === key"
                :disabled="isDownloading"
                @change="choose(key)"
              />
              <span>
                <span class="font-medium">{{ MODELS[key].name }}</span>
                <span class="ml-2 text-muted-foreground">{{ decimal(MODELS[key].size[backend]) }}</span>
                <span class="block text-muted-foreground">{{ tr('Von', 'By') }} {{ MODELS[key].maker }}. {{ tr(...MODELS[key].note) }}</span>
                <span v-if="backend === 'gpu'" class="block text-muted-foreground">
                  {{
                    usesGpu(key)
                      ? tr(`Braucht etwa ${decimal(MODELS[key].memory)} Grafikspeicher.`, `Needs about ${decimal(MODELS[key].memory)} of graphics memory.`)
                      : tr('Rechnet bei dir auf dem Prozessor, Antworten dauern länger.', 'Runs on the processor on your device, so answers take longer.')
                  }}
                </span>
              </span>
            </label>
            <span v-if="isInstalled(key)" class="shrink-0 pl-2 font-medium text-success">{{ tr('Geladen', 'Downloaded') }}</span>
            <span v-else-if="isPartial(key) && aiState.target !== key" class="shrink-0 pl-2 text-muted-foreground">{{ tr('Unvollständig', 'Incomplete') }}</span>
            <button
              v-if="hasFiles(key) && !isDownloading"
              type="button"
              class="icon-btn ml-1 hover:!text-destructive"
              :disabled="removing"
              :title="tr(`Modell ${MODELS[key].name} vom Gerät löschen`, `Delete ${MODELS[key].name} from this device`)"
              :aria-label="tr(`Modell ${MODELS[key].name} vom Gerät löschen`, `Delete ${MODELS[key].name} from this device`)"
              @click="remove(key)"
            >
              <Trash2 />
            </button>
          </div>
        </div>

        <div v-if="isDownloading" class="mt-4">
          <div class="flex items-center justify-between gap-4">
            <span role="status">{{ aiState.status === 'loading' ? tr('Modell wird vorbereitet …', 'Preparing the model …') : tr(`Wird geladen, ${percent} %`, `Downloading, ${percent}%`) }}</span>
            <button type="button" class="btn btn-outline" @click="shutdown">{{ tr('Abbrechen', 'Cancel') }}</button>
          </div>
          <progress
            class="bar mt-2"
            max="1"
            :value="aiState.status === 'loading' ? undefined : aiState.progress"
            :aria-label="tr('Fortschritt des Downloads', 'Download progress')"
          />
          <p class="mt-2 text-muted-foreground">{{ tr('Du kannst das Fenster schließen und weiterarbeiten.', 'You can close this window and keep working.') }}</p>
        </div>
        <button
          v-else-if="!isInstalled(choice)"
          type="button"
          class="btn btn-primary mt-4"
          :disabled="support !== 'yes' || removing"
          @click="attempt(() => download(choice))"
        >
          {{ isPartial(choice) ? tr('Download fortsetzen', 'Resume download') : tr(`Herunterladen (${decimal(MODELS[choice].size[backend])})`, `Download (${decimal(MODELS[choice].size[backend])})`) }}
        </button>
        <p v-if="error" class="mt-3 text-destructive" role="alert">{{ error }}</p>
      </template>
    </div>
  </AppDialog>
</template>

<style scoped>
.switch {
  @apply relative mt-0.5 h-6 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-input transition-colors checked:bg-primary;
}
.switch::after {
  content: '';
  @apply absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-card transition-transform;
}
.switch:checked::after {
  @apply translate-x-4;
}
.bar {
  @apply block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-muted;
}
.bar::-webkit-progress-bar {
  @apply bg-muted;
}
.bar::-webkit-progress-value {
  @apply bg-primary transition-[width];
}
.bar::-moz-progress-bar {
  @apply bg-primary;
}
</style>
