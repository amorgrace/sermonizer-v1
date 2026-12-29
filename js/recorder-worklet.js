// Turns the microphone's own rate into 16 kHz mono, sent out in 100 ms blocks.
class Recorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.block = new Float32Array(1600);
    this.n = 0; this.sum = 0; this.count = 0; this.pos = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (const s of input) {
      this.sum += s; this.count++; this.pos++;
      if (this.pos >= this.step) {
        this.pos -= this.step;
        this.block[this.n++] = this.sum / this.count;
        this.sum = 0; this.count = 0;
        if (this.n === this.block.length) {
          this.port.postMessage(this.block.slice());
          this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('recorder', Recorder);
