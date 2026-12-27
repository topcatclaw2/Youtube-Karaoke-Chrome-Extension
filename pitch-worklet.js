// A pair of crossfaded variable-delay taps changes pitch at a fixed output rate.
class PitchProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'semitones', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' }];
  }
  constructor() {
    super();
    this.size = 65536;
    this.buffers = [];
    this.write = 0;
    this.phase = 0;
    this.lastKey = 0;
  }
  read(buffer, delay) {
    const position = (this.write - delay + this.size) % this.size;
    const index = Math.floor(position);
    const fraction = position - index;
    return buffer[index] * (1 - fraction) + buffer[(index + 1) % this.size] * fraction;
  }
  process(inputs, outputs, parameters) {
    const input = inputs[0], output = outputs[0];
    if (!output?.length) return true;
    const key = parameters.semitones[0];
    if (key !== this.lastKey) { this.phase = 0; this.lastKey = key; }
    const ratio = Math.pow(2, key / 12);
    const windowSize = Math.round(sampleRate * 0.06);
    while (this.buffers.length < output.length) this.buffers.push(new Float32Array(this.size));
    for (let i = 0; i < output[0].length; i++) {
      const p1 = this.phase, p2 = (p1 + 0.5) % 1;
      const weight = 0.5 - 0.5 * Math.cos(2 * Math.PI * p1);
      for (let c = 0; c < output.length; c++) {
        const sample = (input[c] || input[0])?.[i] || 0;
        const buffer = this.buffers[c];
        buffer[this.write] = sample;
        output[c][i] = key === 0 ? sample :
          this.read(buffer, 2 + p1 * windowSize) * weight +
          this.read(buffer, 2 + p2 * windowSize) * (1 - weight);
      }
      this.write = (this.write + 1) % this.size;
      this.phase = (this.phase + (1 - ratio) / windowSize + 1) % 1;
    }
    return true;
  }
}
registerProcessor('karaoke-pitch', PitchProcessor);
