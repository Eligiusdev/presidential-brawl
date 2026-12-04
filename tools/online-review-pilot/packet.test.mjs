import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPacket, summarize } from './packet.mjs';

test('single trace observation keeps max and sample count, not percentiles', () => {
  assert.deepEqual(summarize([377]), {n: 1, p50: null, p95: null, max: 377});
  assert.deepEqual(summarize(), {n: 0, p50: null, p95: null, max: null});
});

test('nearest rank percentiles sort without mutating the input', () => {
  const samples = [10, 9, 2, 4, 1, 7, 8, 3, 5, 6];
  assert.deepEqual(summarize(samples), {n: 10, p50: 5, p95: 10, max: 10});
  assert.equal(samples[0], 10);
});

test('all roles receive the same synthetic inputs without answer labels', () => {
  const net = buildPacket('red');
  const mobile = buildPacket('movil');
  const qa = buildPacket('qa');
  assert.equal(net.kind, 'synthetic');
  assert.deepEqual(net.cases, mobile.cases);
  assert.deepEqual(net.cases, qa.cases);
  assert.deepEqual(net.cases.map((item) => Object.keys(item)), Array(5).fill(['id', 'metrics']));
  assert.equal(net.cases[3].metrics.rtt.n, 1);
  assert.equal(net.cases[3].metrics.frameInterval.n, 0);
  assert.throws(() => buildPacket('fake'), /Rol válido/);
});
