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

const SWITCHES = [
  {
    key: 'enabled',
    title: 'Erklären',
    text: 'Erklärt Testergebnisse, beantwortet Fragen im Chat und gibt Tipps zu Aufgaben.',
  },
  {
    key: 'create',
    title: 'Erstellen',
    text: 'Baut aus einer Beschreibung wie „endet auf ab“ einen fertigen DEA. Zu finden unter „Neuer Automat“.',
  },
] as const

const toggle = (key: 'enabled' | 'create', isOn: boolean) => {
  aiSettings[key] = isOn
  if (!aiSettings.enabled && !aiSettings.create) shutdown()
}
</script>

<template>
  <AppDialog :open="open" title="Einstellungen" width="35rem" @close="emit('close')">
    <h3 class="text-sm font-medium">KI-Funktionen</h3>
    <p class="mt-0.5 text-sm leading-relaxed text-muted-foreground">Ausgeschaltet verschwinden alle Knöpfe dazu.</p>
    <label v-for="s in SWITCHES" :key="s.key" class="mt-3 flex cursor-pointer items-start justify-between gap-6">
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
        Dieser Browser kann das Sprachmodell nicht ausführen. Abläufe, Tipps und einfache Beschreibungen funktionieren trotzdem.
      </p>
      <template v-else>
        <h3 class="font-medium">Sprachmodell</h3>
        <p class="mt-0.5 leading-relaxed text-muted-foreground">
          Wird einmal von Hugging Face geladen und läuft dann auf deinem Gerät. Deine Fragen und Automaten werden nicht
          übertragen.
        </p>

        <GpuNotice v-if="canUnlockGpu" class="mt-3" />
        <p v-else-if="backend === 'cpu'" class="mt-2 leading-relaxed text-muted-foreground">
          Dein Browser stellt keine Grafikkarte bereit, deshalb rechnet der Prozessor. Antworten dauern dadurch länger.
        </p>

        <div class="mt-3 divide-y overflow-hidden rounded-md border" role="radiogroup" aria-label="Sprachmodell">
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
                <span class="ml-2 text-muted-foreground">{{ MODELS[key].size[backend] }}</span>
                <span class="block text-muted-foreground">Von {{ MODELS[key].maker }}. {{ MODELS[key].note }}</span>
                <span v-if="backend === 'gpu'" class="block text-muted-foreground">
                  {{
                    usesGpu(key)
                      ? `Braucht etwa ${MODELS[key].memory} Grafikspeicher.`
                      : 'Rechnet bei dir auf dem Prozessor, Antworten dauern länger.'
                  }}
                </span>
              </span>
            </label>
            <span v-if="isInstalled(key)" class="shrink-0 pl-2 font-medium text-success">Geladen</span>
            <span v-else-if="isPartial(key) && aiState.target !== key" class="shrink-0 pl-2 text-muted-foreground">Unvollständig</span>
            <button
              v-if="hasFiles(key) && !isDownloading"
              type="button"
              class="icon-btn ml-1 hover:!text-destructive"
              :disabled="removing"
              :title="`Modell ${MODELS[key].name} vom Gerät löschen`"
              :aria-label="`Modell ${MODELS[key].name} vom Gerät löschen`"
              @click="remove(key)"
            >
              <Trash2 />
            </button>
          </div>
        </div>

        <div v-if="isDownloading" class="mt-4">
          <div class="flex items-center justify-between gap-4">
            <span role="status">{{ aiState.status === 'loading' ? 'Modell wird vorbereitet …' : `Wird geladen, ${percent} %` }}</span>
            <button type="button" class="btn btn-outline" @click="shutdown">Abbrechen</button>
          </div>
          <progress
            class="bar mt-2"
            max="1"
            :value="aiState.status === 'loading' ? undefined : aiState.progress"
            aria-label="Fortschritt des Downloads"
          />
          <p class="mt-2 text-muted-foreground">Du kannst das Fenster schließen und weiterarbeiten.</p>
        </div>
        <button
          v-else-if="!isInstalled(choice)"
          type="button"
          class="btn btn-primary mt-4"
          :disabled="support !== 'yes' || removing"
          @click="attempt(() => download(choice))"
        >
          {{ isPartial(choice) ? 'Download fortsetzen' : `Herunterladen (${MODELS[choice].size[backend]})` }}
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
