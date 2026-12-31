// Microphone, plus cutting the sound into pieces at natural pauses.
const RATE = 16000, BLOCK = 1600;            // blocks are 100 ms
const MIN = 25, MAX = 80, PAUSE = 5;         // 2.5 s, 8 s, 0.5 s, in blocks
export const WINDOW = 20 * RATE;             // the most sound to read in one go

export class Chunker {
  constructor(onPiece) { this.onPiece = onPiece; this.blocks = []; this.levels = []; this.floor = 0.01; this.quiet = 0; this.at = 0; }
  push(block) {
    let sum = 0;
    for (const s of block) sum += s * s;
    const level = Math.sqrt(sum / block.length);
    // The floor follows the room: drops quickly, rises slowly.
    this.floor += (level - this.floor) * (level < this.floor ? 0.2 : 0.004);
    this.blocks.push(block); this.levels.push(level);
    this.quiet = level < Math.max(this.floor * 2, 0.002) ? this.quiet + 1 : 0;
    if (this.blocks.length >= MIN && this.quiet >= PAUSE) this.cut(this.blocks.length);
    else if (this.blocks.length >= MAX) {
      // No pause: cut at the softest moment in the last 3 seconds.
      let best = this.levels.length - 1;
      for (let i = this.levels.length - 30; i < this.levels.length; i++) if (this.levels[i] < this.levels[best]) best = i;
      this.cut(best + 1, true);
    }
    return level;
  }
  cut(n, forced = false) {
    const blocks = this.blocks.splice(0, n), levels = this.levels.splice(0, n), start = this.at;
    this.at += n;
    if (forced) this.quiet = 0;
    const loud = levels.filter((l) => l > Math.max(this.floor * 2, 0.002)).length;
    if (loud < 3) return;                    // under 0.3 s of sound: nothing was said
    // Long silence around the words makes the listener miss them, so keep only 0.3 s of it.
    const spoken = (l) => l > Math.max(this.floor * 2, 0.002);
    const from = Math.max(0, levels.findIndex(spoken) - 3), to = levels.findLastIndex(spoken) + 4;
    const piece = join(blocks.slice(from, to));
    piece.forced = forced;                   // the speaker had not stopped, so a call may be cut in two
    piece.from = start; piece.to = start + n;   // in blocks since listening began
    this.onPiece(piece);
  }
  flush() { if (this.blocks.length) this.cut(this.blocks.length); }
}

/** Raises the sound of a speaker who is far away. Phones do not all do this by themselves. */
export class Booster {
  constructor() { this.speech = 0; this.gain = 1; }
  push(block) {
    let sum = 0, top = 0;
    for (const s of block) { sum += s * s; top = Math.max(top, Math.abs(s)); }
    // Follows the loudest talking of about the last 20 seconds, so pauses do not turn into hiss.
    this.speech = Math.max(Math.sqrt(sum / block.length), this.speech * 0.995, 0.0004);
    const want = Math.min(40, Math.max(1, 0.1 / this.speech));
    // Up slowly, down at once, and never so far that the sound breaks.
    const to = Math.min(this.gain + (want - this.gain) * (want < this.gain ? 1 : 0.15), 0.95 / Math.max(top, 0.0001));
    const from = Math.min(this.gain, 0.95 / Math.max(top, 0.0001));
    this.gain = Math.max(1, to);
    if (from <= 1 && to <= 1) return block;
    return block.map((s, i) => s * Math.max(1, from + (to - from) * i / block.length));
  }
}

export function join(parts) {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export class Microphone {
  constructor({ onBlock, onLost }) { this.onBlock = onBlock; this.onLost = onLost; }
  async start() {
    this.stopped = false;
    // Phone-call noise removal cuts off a voice coming from far away, so it stays off.
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 },
    });
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      await this.ctx.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url));
      if (this.stopped) return this.stop();
      const node = new AudioWorkletNode(this.ctx, 'recorder', { numberOfInputs: 1, numberOfOutputs: 1 });
      node.port.onmessage = (e) => { if (!this.stopped) this.onBlock(e.data); };
      const silent = this.ctx.createGain();
      silent.gain.value = 0;
      this.ctx.createMediaStreamSource(this.stream).connect(node).connect(silent).connect(this.ctx.destination);
      this.stream.getAudioTracks()[0].onended = () => { if (!this.stopped) this.onLost(); };
      await this.ctx.resume();
    } catch (e) { await this.stop(); throw e; }
  }
  /** Phone calls and the lock screen pause the sound. True if it is running again. */
  async wake() {
    if (this.stream?.getAudioTracks()[0]?.readyState !== 'live') return false;
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume().catch(() => {}), new Promise((r) => { setTimeout(r, 1500); })]);
    return this.ctx.state === 'running';
  }
  async stop() {
    this.stopped = true;
    this.stream?.getTracks().forEach((t) => t.stop());
    if (this.ctx && this.ctx.state !== 'closed') await this.ctx.close().catch(() => {});
  }
}
