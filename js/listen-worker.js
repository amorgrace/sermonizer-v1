// Speech to text, running on the device itself. Two of these can run:
//   fast    Moonshine. Its work grows with the length of the sound, so short pieces are quick.
//   careful Whisper. Slower, and used only when a call was unclear.
import { pipeline, env } from '../vendor/transformers.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;

const MODELS = { fast: 'onnx-community/moonshine-base-ONNX', careful: 'onnx-community/whisper-base.en' };
// A few made-up lines that Whisper takes as "what was said before". It then expects verse
// calls and spells them right. In noise it can also invent one, so the hint is used only
// when the fast listener already heard something like a call.
const HINT = ' Mark chapter 9 verse 24. Second Kings chapter 5 verse 12. Ephesians chapter 2 verse 8.';
let kind, model = null, plain = null, hinted = null;

async function load() {
  const files = new Map();
  model = await pipeline('automatic-speech-recognition', MODELS[kind], {
    device: 'wasm', dtype: 'q8',
    progress_callback: (p) => {
      if (p.status !== 'progress' || !p.total) return;
      files.set(p.file, [p.loaded, p.total]);
      let loaded = 0, total = 0;
      for (const [l, t] of files.values()) { loaded += l; total += t; }
      self.postMessage({ type: 'progress', loaded, total });
    },
  });
  if (kind === 'careful') {
    const id = (token) => model.tokenizer.encode(token, { add_special_tokens: false })[0];
    plain = [id('<|startoftranscript|>'), id('<|notimestamps|>')];
    hinted = [id('<|startofprev|>'), ...model.tokenizer.encode(HINT, { add_special_tokens: false }), ...plain];
  }
}

async function read({ audio, hint }) {
  if (kind === 'fast') return (await model(audio)).text;
  const start = hint ? hinted : plain;
  const { input_features } = await model.processor(audio);
  const out = await model.model.generate({ inputs: input_features, decoder_input_ids: start, max_new_tokens: 160 });
  const text = model.tokenizer.decode(out.tolist()[0].slice(start.length).map(Number), { skip_special_tokens: true }).trim();
  return HINT.includes(text) ? '' : text;
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      kind = data.kind;
      await load();
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'audio') {
      const began = performance.now();
      const text = await read(data);
      self.postMessage({ type: 'text', text, id: data.id, took: (performance.now() - began) / 1000, seconds: data.audio.length / 16000 });
    }
  } catch (e) {
    self.postMessage({ type: 'error', during: data.type, message: String(e?.message ?? e) });
  }
};
