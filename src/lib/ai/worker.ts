/**
 * worker.ts — Runs the language model in the background.
 *
 * Two engines are available: WebLLM on the graphics card, and wllama, which runs
 * on the processor or on the graphics card. Each is only loaded when needed,
 * and ending the worker frees all memory.
 */

import type { MLCEngine } from '@mlc-ai/web-llm'
import type { Wllama } from '@wllama/wllama'
import { cutLoop } from './prompt'
import type { PromptMessage } from './prompt'

/** `id` is a WebLLM model id or, for wllama, the address of a GGUF file. */
export type ModelFile = { engine: 'webllm'; id: string } | { engine: 'wllama'; id: string; useGpu: boolean }

export type Request =
  | { type: 'load'; model: ModelFile; allowDownload: boolean }
  /** With a JSON schema the answer always has that structure. */
  | { type: 'ask'; messages: PromptMessage[]; schema?: object }
  | { type: 'delete'; models: ModelFile[] }

export type Reply =
  | { type: 'progress'; phase: 'download' | 'prepare'; progress: number }
  | { type: 'text'; text: string }
  | { type: 'done' }
  | { type: 'missing' }
  | { type: 'error'; name: string; message: string }

/** Small models gain nothing from longer answers. */
const MAX_TOKENS = 220
const TEMPERATURE = 0.3
const CONTEXT = 4096

type Report = (message: Reply) => void

interface Engine {
  /** Yields the answer piece by piece until it is complete or stopped. */
  answer(messages: PromptMessage[], schema?: object): AsyncIterable<string>
  stop(): void
}

let engine: Engine | null = null

// -- WebLLM ----------------------------------------------------------

async function loadWebllm(id: string, allowDownload: boolean, report: Report): Promise<Engine | null> {
  const webllm = await import('@mlc-ai/web-llm')
  if (!allowDownload && !(await webllm.hasModelInCache(id))) return null
  const mlc: MLCEngine = new webllm.MLCEngine({
    initProgressCallback: ({ progress, text }) =>
      report({
        type: 'progress',
        // After the download, WebLLM counts from zero again while preparing the model.
        phase: /^(Start to fetch|Fetching)/.test(text) ? 'download' : 'prepare',
        progress,
      }),
  })
  await mlc.reload(id)
  return {
    async *answer(messages, schema) {
      const stream = await mlc.chat.completions.create({
        messages,
        stream: true,
        temperature: schema ? 0 : TEMPERATURE,
        max_tokens: MAX_TOKENS,
        ...(schema ? { response_format: { type: 'json_object' as const, schema: JSON.stringify(schema) } } : {}),
        // WebLLM implements this by inserting Qwen's markup, which confuses other models.
        ...(id.startsWith('Qwen') ? { extra_body: { enable_thinking: false } } : {}),
      })
      for await (const chunk of stream) yield chunk.choices[0]?.delta.content ?? ''
    },
    stop: () => void mlc.interruptGenerate(),
  }
}

// -- wllama --------------------------------------------------------------

async function createWllama(): Promise<Wllama> {
  const [{ Wllama }, { default: wasm }] = await Promise.all([
    import('@wllama/wllama'),
    import('@wllama/wllama/esm/wasm/wllama.wasm?url'),
  ])
  return new Wllama({ default: new URL(wasm, self.location.origin).href }, { suppressNativeLog: true })
}

async function loadWllama(url: string, useGpu: boolean, allowDownload: boolean, report: Report): Promise<Engine | null> {
  const wllama = await createWllama()
  if (!allowDownload) {
    const models = await wllama.modelManager.getModels()
    if (!models.some((m) => m.url === url)) return null
  }
  await wllama.loadModelFromUrl(url, {
    n_ctx: CONTEXT,
    n_parallel: 1,
    n_gpu_layers: useGpu ? 999 : 0,
    progressCallback: ({ loaded, total }) =>
      report({
        type: 'progress',
        phase: loaded < total ? 'download' : 'prepare',
        progress: total ? loaded / total : 0,
      }),
  })
  let abort = new AbortController()
  return {
    async *answer(messages, schema) {
      abort = new AbortController()
      try {
        const stream = await wllama.createChatCompletion({
          messages,
          stream: true,
          temperature: schema ? 0 : TEMPERATURE,
          max_tokens: MAX_TOKENS,
          ...(schema
            ? { response_format: { type: 'json_schema' as const, json_schema: { name: 'answer', schema, strict: true } } }
            : {}),
          chat_template_kwargs: { enable_thinking: false },
          abortSignal: abort.signal,
        })
        for await (const chunk of stream) yield chunk.choices[0]?.delta.content ?? ''
      } catch (error) {
        if (!abort.signal.aborted) throw error
      }
    },
    stop: () => abort.abort(),
  }
}

async function remove({ engine, id }: ModelFile) {
  if (engine === 'webllm') {
    const { deleteModelAllInfoInCache } = await import('@mlc-ai/web-llm')
    return deleteModelAllInfoInCache(id)
  }
  const wllama = await createWllama()
  await wllama.cacheManager.delete(id)
}

// -- Messages ---------------------------------------------------------------

async function handle(request: Request, report: Report) {
  if (request.type === 'delete') {
    for (const model of request.models) await remove(model)
  } else if (request.type === 'load') {
    const { model, allowDownload } = request
    engine =
      model.engine === 'webllm'
        ? await loadWebllm(model.id, allowDownload, report)
        : await loadWllama(model.id, model.useGpu, allowDownload, report)
    // The browser may have cleared the model; it is never downloaded again unasked.
    if (!engine) return report({ type: 'missing' })
  } else {
    let text = ''
    let looping = false
    for await (const piece of engine!.answer(request.messages, request.schema)) {
      if (looping) continue
      text += piece
      const cut = cutLoop(text)
      if (cut !== null) {
        looping = true
        text = cut
        engine!.stop()
      }
      report({ type: 'text', text })
    }
  }
  report({ type: 'done' })
}

self.onmessage = async ({ data }: MessageEvent<{ id: number; request: Request } | 'stop'>) => {
  if (data === 'stop') {
    engine?.stop()
    return
  }
  const report: Report = (message) => self.postMessage({ id: data.id, ...message })
  try {
    await handle(data.request, report)
  } catch (error) {
    const { name, message } = error instanceof Error ? error : new Error(String(error))
    report({ type: 'error', name, message })
  }
}
