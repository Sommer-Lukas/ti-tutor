/**
 * engine.ts — The only place that talks to the language model.
 *
 * Holds the saved settings and the state of the model. Everything runs on the
 * visitor's device; the model is downloaded once, and only on request.
 */

import { computed, reactive, readonly, ref, watch } from 'vue'
import { tr } from '../i18n'
import type { PromptMessage } from './prompt'
import type { ModelFile, Reply, Request } from './worker'

export type ModelKey = 'small' | 'standard' | 'ministral' | 'gemma'

type Backend = 'gpu' | 'cpu'

interface Model {
  name: string
  maker: string
  /** WebLLM version for the graphics card. Without one, wllama uses the graphics card. */
  gpuId?: string
  /** Fixed version, so a changed file can never be loaded unnoticed. */
  gguf: string
  size: Record<Backend, string>
  memory: string
  /** German and English. */
  note: [string, string]
}

export const MODELS: Record<ModelKey, Model> = {
  small: {
    name: 'Qwen3.5 0.8B',
    maker: 'Alibaba',
    gpuId: 'Qwen3.5-0.8B',
    gguf: 'unsloth/Qwen3.5-0.8B-GGUF/resolve/6ab461498e2023f6e3c1baea90a8f0fe38ab64d0/Qwen3.5-0.8B-Q4_K_M.gguf',
    size: { gpu: '0,4 GB', cpu: '0,5 GB' },
    memory: '1,9 GB',
    note: ['Am schnellsten, macht aber deutlich mehr Fehler.', 'The fastest, but makes far more mistakes.'],
  },
  standard: {
    name: 'Qwen3.5 2B',
    maker: 'Alibaba',
    gpuId: 'Qwen3.5-2B',
    gguf: 'unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf',
    size: { gpu: '1,1 GB', cpu: '1,3 GB' },
    memory: '2,6 GB',
    note: ['Empfohlen.', 'Recommended.'],
  },
  ministral: {
    name: 'Ministral 3 3B',
    maker: 'Mistral',
    // The WebLLM version answered German questions far worse than the same model in wllama.
    gguf: 'unsloth/Ministral-3-3B-Instruct-2512-GGUF/resolve/7564922f37fa5bbb62b87f09a55c12f1f91d7a6a/Ministral-3-3B-Instruct-2512-Q4_K_M.gguf',
    size: { gpu: '2,1 GB', cpu: '2,1 GB' },
    memory: '2,6 GB',
    note: ['Formuliert gut, braucht aber mehr Zeit.', 'Writes well, but takes more time.'],
  },
  gemma: {
    name: 'Gemma 4 E2B',
    maker: 'Google',
    gpuId: 'gemma-4-E2B-it',
    gguf: 'ggml-org/gemma-4-E2B-it-GGUF/resolve/2a8538c2e2d4687953a86c422c7c623cfd022880/gemma-4-E2B-it-Q4_0.gguf',
    size: { gpu: '2,8 GB', cpu: '2,8 GB' },
    memory: '3,9 GB',
    note: ['Erklärt einzelne Schritte ausführlich.', 'Explains single steps in detail.'],
  },
}
const ggufUrl = (key: ModelKey) => `https://huggingface.co/${MODELS[key].gguf}`

// ---------------------------------------------------------------------------
// Saved settings
// ---------------------------------------------------------------------------

interface Settings {
  /** Explanations, chat and tutor. */
  enabled: boolean
  /** Building automata from a description. */
  create: boolean
  model: ModelKey
  /** Ids of model files that are completely downloaded. */
  installed: string[]
  /** Ids of model files whose download was started but not finished. */
  partial: string[]
  /** The hint about the graphics card was closed in the chat. */
  gpuHintClosed: boolean
}

const STORAGE_KEY = 'ai-settings'

function loadSettings(): Settings {
  const defaults: Settings = { enabled: true, create: false, model: 'standard', installed: [], partial: [], gpuHintClosed: false }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Settings>
    const list = (value: unknown) =>
      Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
    return {
      enabled: saved.enabled !== false,
      create: saved.create === true,
      model: saved.model && Object.keys(MODELS).includes(saved.model) ? saved.model : defaults.model,
      installed: list(saved.installed),
      partial: list(saved.partial),
      gpuHintClosed: saved.gpuHintClosed === true,
    }
  } catch {
    return defaults
  }
}

export const aiSettings = reactive(loadSettings())

watch(aiSettings, (value) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
  } catch (error) {
    console.error('Failed to save the AI settings:', error)
  }
})

// ---------------------------------------------------------------------------
// Device support
// ---------------------------------------------------------------------------

export const support = ref<'unknown' | 'yes' | 'no'>('unknown')
/** Without a usable graphics card the model runs on the processor, which is slower. */
export const backend = ref<Backend>('gpu')
/** Chrome on Linux has a setting that unlocks graphics cards it does not use by default. */
export const canUnlockGpu = ref(false)
/** Not every graphics driver supports 16-bit numbers; a matching file is needed. */
const precision = ref<'q4f16_1' | 'q4f32_1'>('q4f16_1')

interface Adapter {
  features: { has(name: string): boolean }
  info?: { isFallbackAdapter?: boolean }
}
interface Gpu {
  requestAdapter(options: object): Promise<Adapter | null>
}

let detection: Promise<void> | null = null

/** Checks the device before anything is downloaded. */
export const detectSupport = () =>
  (detection ??= (async () => {
    const gpu = (navigator as { gpu?: Gpu }).gpu
    const adapter = await gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null)
    if (adapter && !adapter.info?.isFallbackAdapter) {
      if (!adapter.features.has('shader-f16')) precision.value = 'q4f32_1'
    } else {
      backend.value = 'cpu'
      canUnlockGpu.value = !!gpu && /Linux x86.*Chrome\//.test(navigator.userAgent)
    }
    support.value = typeof WebAssembly === 'object' && typeof Worker === 'function' ? 'yes' : 'no'
  })())

/** wllama needs 16-bit numbers on the graphics card and uses the processor otherwise. */
export const usesGpu = (key: ModelKey) =>
  backend.value === 'gpu' && (!!MODELS[key].gpuId || precision.value === 'q4f16_1')

const fileOf = (key: ModelKey): ModelFile =>
  backend.value === 'gpu' && MODELS[key].gpuId
    ? { engine: 'webllm', id: `${MODELS[key].gpuId}-${precision.value}-MLC` }
    : { engine: 'wllama', id: ggufUrl(key), useGpu: usesGpu(key) }

/** All files a model may have left on the device, e.g. from before the graphics card was usable. */
const savedFilesOf = (key: ModelKey): ModelFile[] =>
  [...aiSettings.installed, ...aiSettings.partial].flatMap<ModelFile>((id) => {
    if (id === ggufUrl(key)) return [{ engine: 'wllama', id, useGpu: false }]
    const { gpuId } = MODELS[key]
    return gpuId && id.startsWith(`${gpuId}-`) ? [{ engine: 'webllm', id }] : []
  })

export const isInstalled = (key: ModelKey) => aiSettings.installed.includes(fileOf(key).id)
export const isPartial = (key: ModelKey) => aiSettings.partial.includes(fileOf(key).id)
export const hasFiles = (key: ModelKey) => savedFilesOf(key).length > 0
export const isReady = computed(() => support.value === 'yes' && isInstalled(aiSettings.model))

// ---------------------------------------------------------------------------
// Worker
// ---------------------------------------------------------------------------

const state = reactive({
  status: 'idle' as 'idle' | 'downloading' | 'loading' | 'answering',
  /** Download progress from 0 to 1. */
  progress: 0,
  /** Model being downloaded. */
  target: null as ModelKey | null,
})
export const aiState = readonly(state)

/** Frees the graphics memory when the tutor has not been used for a while. */
const IDLE_MS = 5 * 60 * 1000

let worker: Worker | null = null
let loadedModel: string | null = null
let nextId = 0
let cancelCurrent: (() => void) | null = null
let idleTimer: ReturnType<typeof setTimeout> | undefined

export class Cancelled extends Error {}

const MESSAGES: [RegExp, string, string][] = [
  [/quota/i, 'Auf dem Gerät ist nicht genug Speicherplatz frei.', 'There is not enough free storage on this device.'],
  [/fetch|network|download|cache\.add/i, 'Die Verbindung wurde unterbrochen. Bereits Geladenes bleibt erhalten.', 'The connection was interrupted. What has been downloaded is kept.'],
  [
    /device.*lost|out of memory|memory|GPU/i,
    'Der Speicher reicht nicht aus. Schließe andere Programme oder nimm ein kleineres Modell.',
    'There is not enough memory. Close other programs or choose a smaller model.',
  ],
]
const describeError = (name: string, message: string) => {
  const known = MESSAGES.find(([pattern]) => pattern.test(`${name} ${message}`))
  return known ? tr(known[1], known[2]) : tr('Das Modell konnte nicht ausgeführt werden.', 'The model could not be run.')
}

/** Ends the worker, including a running download or answer. */
export function shutdown() {
  clearTimeout(idleTimer)
  worker?.terminate()
  worker = null
  loadedModel = null
  cancelCurrent?.()
  state.status = 'idle'
  state.target = null
}

function send(request: Request, onReply: (reply: Reply) => void = () => {}): Promise<Reply> {
  clearTimeout(idleTimer)
  const current = (worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
  const id = ++nextId
  return new Promise<Reply>((resolve, reject) => {
    const finish = () => {
      current.removeEventListener('message', onMessage)
      current.removeEventListener('error', onCrash)
      cancelCurrent = null
      idleTimer = setTimeout(shutdown, IDLE_MS)
    }
    const fail = (error: Error) => {
      finish()
      reject(error)
      // A failed engine is not reusable.
      if (worker === current) shutdown()
    }
    const onCrash = () => fail(new Error(describeError('', '')))
    const onMessage = ({ data }: MessageEvent<Reply & { id: number }>) => {
      if (data.id !== id) return
      if (data.type === 'error') {
        console.error('AI worker:', data.name, data.message)
        fail(new Error(describeError(data.name, data.message)))
      } else if (data.type === 'done' || data.type === 'missing') {
        finish()
        resolve(data)
      } else onReply(data)
    }
    current.addEventListener('message', onMessage)
    current.addEventListener('error', onCrash)
    cancelCurrent = () => {
      finish()
      clearTimeout(idleTimer)
      reject(new Cancelled())
    }
    current.postMessage({ id, request })
  })
}

const without = (list: string[], id: string) => list.filter((entry) => entry !== id)

/** Downloads a model and selects it. Continues where an earlier attempt stopped. */
export async function download(key: ModelKey) {
  await detectSupport()
  shutdown()
  const model = fileOf(key)
  const { id } = model
  if (!aiSettings.partial.includes(id)) aiSettings.partial.push(id)
  Object.assign(state, { status: 'downloading', progress: 0, target: key })
  // Asks the browser not to clear the model when space gets tight.
  void navigator.storage?.persist?.().catch(() => false)
  try {
    await send({ type: 'load', model, allowDownload: true }, (reply) => {
      if (reply.type !== 'progress') return
      if (reply.phase === 'download') state.progress = reply.progress
      else state.status = 'loading'
    })
    loadedModel = id
    aiSettings.partial = without(aiSettings.partial, id)
    aiSettings.installed = [...without(aiSettings.installed, id), id]
    aiSettings.model = key
  } finally {
    state.status = 'idle'
    state.target = null
  }
}

export async function removeModel(key: ModelKey) {
  const models = savedFilesOf(key)
  shutdown()
  await send({ type: 'delete', models })
  for (const { id } of models) {
    aiSettings.installed = without(aiSettings.installed, id)
    aiSettings.partial = without(aiSettings.partial, id)
  }
  shutdown()
}

/**
 * Answers the last message. `onText` receives the whole answer so far.
 * Returns false if the browser has deleted the model in the meantime.
 */
export async function ask(
  messages: PromptMessage[],
  onText: (text: string) => void,
  schema?: object,
): Promise<boolean> {
  const model = fileOf(aiSettings.model)
  const { id } = model
  try {
    if (loadedModel !== id) {
      shutdown()
      state.status = 'loading'
      const reply = await send({ type: 'load', model, allowDownload: false })
      if (reply.type === 'missing') {
        aiSettings.installed = without(aiSettings.installed, id)
        return false
      }
      loadedModel = id
    }
    state.status = 'answering'
    await send({ type: 'ask', messages, schema }, (reply) => {
      if (reply.type === 'text') onText(reply.text)
    })
    return true
  } finally {
    state.status = 'idle'
  }
}

/** Stops the current answer but keeps the model loaded. */
export function stopAnswer() {
  if (state.status === 'answering') worker?.postMessage('stop')
  else if (state.status === 'loading' && !state.target) shutdown()
}
