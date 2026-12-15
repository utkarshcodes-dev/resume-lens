/// <reference lib="webworker" />
// Runs a sentence-embedding model (all-MiniLM-L6-v2) fully inside the browser.
// Nothing the user types is sent anywhere — only the model weights are downloaded once and cached.
import { pipeline, env } from '@huggingface/transformers'

const BASE = import.meta.env.BASE_URL
env.allowLocalModels = false
env.useBrowserCache = true
if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = new URL(BASE + 'ort/', self.location.origin).href

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let extractor: any = null

async function load() {
  if (extractor) return extractor
  const progress = new Map<string, { loaded: number; total: number }>()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  extractor = await (pipeline as any)('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
    dtype: 'q8',
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status === 'progress' && p.file && p.total) {
        progress.set(p.file, { loaded: p.loaded ?? 0, total: p.total })
        let l = 0, t = 0; progress.forEach(v => { l += v.loaded; t += v.total })
        postMessage({ type: 'progress', value: t ? l / t : 0, loaded: l, total: t })
      }
    },
  })
  return extractor
}

self.onmessage = async (e: MessageEvent) => {
  const { id, type, texts } = e.data
  try {
    if (type === 'load') { await load(); postMessage({ id, type: 'ready' }); return }
    if (type === 'embed') {
      const ex = await load()
      const out: number[][] = []
      const B = 16
      for (let i = 0; i < texts.length; i += B) {
        const t = await ex(texts.slice(i, i + B), { pooling: 'mean', normalize: true })
        out.push(...(t.tolist() as number[][]))
      }
      postMessage({ id, type: 'embeddings', vectors: out })
    }
  } catch (err) {
    postMessage({ id, type: 'error', message: String((err as Error)?.message ?? err) })
  }
}
