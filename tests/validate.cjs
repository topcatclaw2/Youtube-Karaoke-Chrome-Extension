const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
assert.equal(manifest.manifest_version, 3);
const files = [
  manifest.background.service_worker,
  ...manifest.content_scripts.flatMap(x => x.js),
  ...manifest.web_accessible_resources.flatMap(x => x.resources),
  ...Object.values(manifest.icons),
  ...Object.values(manifest.action.default_icon)
];
for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), 'Missing ' + file);
let Processor;
vm.runInNewContext(fs.readFileSync(path.join(root, 'pitch-worklet.js'), 'utf8'), {
  AudioWorkletProcessor: class {},
  Float32Array,
  sampleRate: 48000,
  registerProcessor: (name, cls) => { assert.equal(name, 'karaoke-pitch'); Processor = cls; }
});
const processor = new Processor();
const input = Float32Array.from({ length: 128 }, (_, i) => Math.sin(i / 10));
const output = new Float32Array(128);
assert.equal(processor.process([[input]], [[output]], { semitones: [0] }), true);
assert.deepEqual(output, input, 'Zero semitones must pass through unchanged');
for (const key of [-12, -3, 2, 12]) {
  for (let i = 0; i < 100; i++) {
    processor.process([[input]], [[output]], { semitones: [key] });
    assert.ok(output.every(Number.isFinite), 'Invalid output at key ' + key);
  }
}
console.log('Manifest resources and pitch processor checks passed.');
