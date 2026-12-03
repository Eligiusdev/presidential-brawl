import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const [wasmPath, fixturePath, renderPath] = process.argv.slice(2);
const wasm = readFileSync(wasmPath);
const data = readFileSync(fixturePath);
assert.equal(data.length, 100 * 256 * 8);
const { instance } = await WebAssembly.instantiate(wasm);
for (let i = 0; i < data.length; i += 8) {
  const seed = data.readUInt32LE(i);
  const expected = data.readUInt32LE(i + 4);
  assert.equal(instance.exports.pb_rust_rng(seed) >>> 0, expected, `seed ${seed}`);
}
console.log(`Rust Wasm RNG: ${data.length / 8} outputs identical to Go`);

const samples = readFileSync(renderPath, 'utf8').trimEnd().split('\n');
assert.equal(samples.length, 2400);
let activeAssists = 0;
for (const [index, line] of samples.entries()) {
  const sample = JSON.parse(line);
  const out = new Float32Array(64);
  for (const [slot, ...params] of sample.Fighters) {
    if (slot < 0 || slot >= 8 || params[8] <= 0) continue;
    for (let i = 0; i < 8; i++) {
      out[slot * 8 + i] = instance.exports.pb_render_fighter(i, ...params);
    }
  }
  for (const [seat, params] of (sample.Assists ?? []).entries()) {
    if (!params[0]) continue;
    activeAssists++;
    for (const i of [0, 1, 2, 3, 4, 7]) {
      out[(seat + 2) * 8 + i] = instance.exports.pb_render_assist(i, ...params);
    }
  }
  assert.deepEqual(out, Float32Array.from(sample.Want), `render sample ${index}`);
}
assert(activeAssists > 0, 'fixture must exercise an active Tag assist');
console.log(`Rust Wasm projection: ${samples.length} identical buffers; ${activeAssists} active assist rows tested`);
