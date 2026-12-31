// Live listening through Deepgram, used only with internet.
// While it is on, all the microphone's sound goes to Deepgram and words come back as they are spoken.

// The key everybody uses unless they paste their own. The owner chose to make it public, knowing
// that anyone can copy it and use up the credit. When it stops working, the phone listens by itself.
export const SHARED_KEY = 'c6d5788d369fe1549dce5047c77f77dda1abc480';

const RATE = 16000;
const SETTINGS = {
  model: 'nova-3', language: 'en', encoding: 'linear16', sample_rate: RATE, channels: 1,
  interim_results: true, punctuate: true, endpointing: 300,
  mip_opt_out: true,                          // do not keep the sermon to train their models
};
// Names it should expect. Deepgram advises about 50, so everyday names such as John and Mark are left out.
const NAMES = `Genesis Exodus Leviticus Numbers Deuteronomy Judges Ruth Chronicles Ezra Nehemiah Esther Job Psalms Psalm
  Proverbs Ecclesiastes Isaiah Jeremiah Lamentations Ezekiel Hosea Joel Amos Obadiah Jonah Micah Nahum Habakkuk
  Zephaniah Haggai Zechariah Malachi Matthew Acts Romans Corinthians Galatians Ephesians Philippians Colossians
  Thessalonians Timothy Titus Philemon Hebrews Jude Revelation chapter verse`.split(/\s+/);

function address(scheme, { interim_results, endpointing, ...rest } = SETTINGS) {
  const q = new URLSearchParams(scheme === 'wss' ? SETTINGS : rest);
  NAMES.forEach((n) => q.append('keyterm', n));
  return `${scheme}://api.deepgram.com/v1/listen?${q}`;
}
function pcm(block) {
  const out = new DataView(new ArrayBuffer(block.length * 2));
  block.forEach((s, i) => out.setInt16(i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return out.buffer;
}

/** One connection. on.words(text, final, until) gives `until` in seconds since the connection began. */
export class Live {
  constructor(key, on) {
    this.on = on; this.open = false; this.over = false; this.early = []; this.heardAt = 0;
    this.ws = new WebSocket(address('wss'), ['token', key]);
    this.ws.binaryType = 'arraybuffer';
    this.timer = setTimeout(() => this.end(), 8000);
    this.ws.onopen = () => {
      if (this.over) return;
      clearTimeout(this.timer);
      this.open = true; this.heardAt = Date.now();
      this.early.forEach((b) => this.ws.send(b)); this.early = [];
      on.open?.();
    };
    this.ws.onmessage = ({ data }) => {
      if (this.over) return;
      this.heardAt = Date.now();
      let d;
      try { d = JSON.parse(data); } catch { return; }
      if (d.type === 'Results') on.words((d.channel?.alternatives?.[0]?.transcript ?? '').trim(), d.is_final, d.start + d.duration);
    };
    this.ws.onclose = this.ws.onerror = () => this.end();
  }
  send(block) {
    if (this.over || this.finishing) return;
    if (this.open) this.ws.send(pcm(block)); else this.early.push(pcm(block));
  }
  /** No more sound. The last words still come back before it closes. */
  finish() {
    if (!this.open) return this.end();
    this.finishing = true;
    this.ws.send('{"type":"CloseStream"}');
    this.timer = setTimeout(() => this.end(), 4000);
  }
  end() {
    if (this.over) return;
    const { open } = this;
    this.over = true; this.open = false; this.early = [];
    clearTimeout(this.timer);
    try { this.ws.close(); } catch { /* already closed */ }
    this.on.end?.(open);
  }
}

/** Reads a few seconds again as one piece. It hears better this way than word by word. */
export async function readAgain(key, audio) {
  const res = await fetch(address('https'), {
    method: 'POST', signal: AbortSignal.timeout(7000), body: pcm(audio),
    headers: { Authorization: `Token ${key}`, 'Content-Type': 'application/octet-stream' },
  });
  if (!res.ok) throw Object.assign(new Error(`Error ${res.status}`), { status: res.status });
  return (await res.json()).results?.channels?.[0]?.alternatives?.[0]?.transcript?.trim() ?? '';
}

/** Browsers hide why a connection was refused, so this only says whether the key opened one. */
export const tryKey = (key) => new Promise((done) => {
  let works = false;
  let live;
  try { live = new Live(key, { words() {}, open() { works = true; live.end(); }, end() { done(works); } }); } catch { done(false); }
});
