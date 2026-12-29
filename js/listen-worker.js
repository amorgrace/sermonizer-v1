// Whisper, running on the phone itself.
import { pipeline, env } from '../vendor/transformers.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;

const MODELS = { base: 'onnx-community/whisper-base.en', tiny: 'onnx-community/whisper-tiny.en' };
let whisper = null;

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      const files = new Map();
      whisper = await pipeline('automatic-speech-recognition', MODELS[data.model], {
        device: 'wasm', dtype: 'q8',
        progress_callback: (p) => {
          if (p.status !== 'progress' || !p.total) return;
          files.set(p.file, [p.loaded, p.total]);
          let loaded = 0, total = 0;
          for (const [l, t] of files.values()) { loaded += l; total += t; }
          self.postMessage({ type: 'progress', loaded, total });
        },
      });
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'audio') {
      const began = performance.now();
      const { text } = await whisper(data.audio);
      self.postMessage({ type: 'text', text, took: (performance.now() - began) / 1000, seconds: data.audio.length / 16000 });
    }
  } catch (e) {
    self.postMessage({ type: 'error', during: data.type, message: String(e?.message ?? e) });
  }
};
