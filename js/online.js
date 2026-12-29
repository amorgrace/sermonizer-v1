// The stronger listener, used only with internet and the owner's own Gemini key.
// It gets a few seconds of sound around a possible verse call, never the whole sermon.
import { BOOKS } from './reference.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/';

async function call(path, key, body, wait = 7000) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), wait);
  try {
    const res = await fetch(API + path, {
      method: body ? 'POST' : 'GET', signal: stop.signal,
      headers: { 'x-goog-api-key': key, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({}));
      throw Object.assign(new Error(error?.message ?? `Error ${res.status}`), { status: res.status });
    }
    return await res.json();
  } finally { clearTimeout(timer); }
}

/** Checks a key and returns the newest quick model it can use. */
export async function findModel(key) {
  const { models = [] } = await call('models?pageSize=1000', key, null, 12000);
  const quick = models
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => /^models\/(gemini-(\d+(?:\.\d+)?)-flash-lite)$/.exec(m.name)).filter(Boolean)
    .sort((a, b) => Number(b[2]) - Number(a[2]));
  return quick[0]?.[1] ?? 'gemini-flash-lite-latest';
}

function wav(audio) {
  const view = new DataView(new ArrayBuffer(44 + audio.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + audio.length * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true); view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, audio.length * 2, true);
  audio.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  const bytes = new Uint8Array(view.buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(out);
}

const RULES = `You hear a few seconds of a live sermon, usually by a Nigerian preacher with a Nigerian accent.
List every Bible reference the speaker calls out, in the order spoken, so a listener can open it.
- A small speech recogniser wrote the text below. It mishears accents: "Efficiency" was Ephesians, "says Salonia" was Thessalonians, "shapta" was chapter, "verse eight in" was verse 18. Trust the sound over that text.
- Think about which of the 66 books fits the sound, and use only chapters and verses that exist.
- If only a verse or chapter is called, use the last place opened.
- If only a chapter is called, set verse and end to 0. For one verse, set end equal to verse.
- Do not list a book name with no chapter, or a verse that is only quoted. Never guess: if no reference is called, return an empty list.`;

const SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      book: { type: 'STRING', enum: BOOKS }, chapter: { type: 'INTEGER' },
      verse: { type: 'INTEGER' }, end: { type: 'INTEGER' },
    },
    required: ['book', 'chapter', 'verse', 'end'],
  },
};

export async function askOnline({ key, model, audio, heard, place }, size) {
  const reply = await call(`models/${model}:generateContent`, key, {
    systemInstruction: { parts: [{ text: RULES }] },
    contents: [{ role: 'user', parts: [
      { inlineData: { mimeType: 'audio/wav', data: wav(audio) } },
      { text: `Recogniser text: ${JSON.stringify(heard)}\nLast place opened: ${place ?? 'none'}` },
    ] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA },
  });
  const text = (reply.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
  return JSON.parse(text || '[]').map((r) => ({
    book: BOOKS.indexOf(r.book), chapter: r.chapter, verse: r.verse || null, end: r.verse ? Math.max(r.verse, r.end) : null,
  })).filter((r) => r.book >= 0 && r.chapter >= 1 && r.chapter <= size(r.book)
    && (!r.verse || r.verse <= size(r.book, r.chapter)))
    .map((r) => (r.verse ? { ...r, end: Math.min(r.end, size(r.book, r.chapter)) } : r));
}
