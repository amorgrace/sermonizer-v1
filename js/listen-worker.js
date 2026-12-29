// Whisper, running on the phone itself.
import { pipeline, env } from '../vendor/transformers.js';
import { hintsAtVerse } from './reference.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;

const MODELS = { small: 'onnx-community/whisper-small.en', base: 'onnx-community/whisper-base.en', tiny: 'onnx-community/whisper-tiny.en' };
// A few made-up lines the smaller models take as "what was said before". They then expect
// verse calls and spell them right. The small model hears well enough without it.
const HINT = ' Mark chapter 9 verse 24. Second Kings chapter 5 verse 12. Ephesians chapter 2 verse 8.';
let start = null, plain = null;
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
      const id = (token) => whisper.tokenizer.encode(token, { add_special_tokens: false })[0];
      plain = [id('<|startoftranscript|>'), id('<|notimestamps|>')];
      start = data.model === 'small' ? plain
        : [id('<|startofprev|>'), ...whisper.tokenizer.encode(HINT, { add_special_tokens: false }), ...plain];
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'audio') {
      const began = performance.now();
      const { input_features } = await whisper.processor(data.audio);
      const read = async (from) => {
        const out = await whisper.model.generate({ inputs: input_features, decoder_input_ids: from, max_new_tokens: 160 });
        return whisper.tokenizer.decode(out.tolist()[0].slice(from.length).map(Number), { skip_special_tokens: true }).trim();
      };
      let text = await read(start);
      // Music and noise can make the hint invent a verse, so a verse needs a second listen without it.
      if (start !== plain && /\d|chapter|verse/i.test(text)) {
        const second = await read(plain);
        if (!hintsAtVerse(second)) text = second;
      }
      self.postMessage({ type: 'text', text, took: (performance.now() - began) / 1000, seconds: data.audio.length / 16000 });
    }
  } catch (e) {
    self.postMessage({ type: 'error', during: data.type, message: String(e?.message ?? e) });
  }
};
