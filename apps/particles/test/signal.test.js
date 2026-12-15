import assert from 'node:assert/strict';
import test from 'node:test';
import { signal, signalSources } from '../src/signal.js';

function close(value, expected) {
  assert.ok(Math.abs(value - expected) < 1e-10, `${value} differs from ${expected}`);
}

test('a local 36 keV deposit induces one elementary charge per pair on a single electrode', () => {
  const pulse = signal(36, 300, 0.5);
  assert.equal(pulse.pairs, 10000);
  close(pulse.chargeFc, 1.602176634);
  close(signal(1, 300, 0.5).pairs, 1000 / 3.6);
  const twice = signal(72, 300, 0.5);
  assert.equal(twice.chargeFc, 2 * pulse.chargeFc);
  assert.equal(twice.durationNs, pulse.durationNs);
});

test('both carriers induce charge while drifting and each stops at its own electrode', () => {
  const pulse = signal(36, 270, 0.5);
  close(pulse.durationNs, 30);
  close(pulse.electronNs, 10);
  close(pulse.holeNs, 30);
  assert.deepEqual(pulse.sample(-1), { electron: 0, hole: 0 });
  assert.deepEqual(pulse.sample(0), { electron: 0, hole: 0 });
  close(pulse.sample(5).electron, 0.25);
  close(pulse.sample(5).hole, 1 / 12);
  close(pulse.sample(10).electron, 0.5);
  close(pulse.sample(15).electron, 0.5);
  close(pulse.sample(15).hole, 0.25);
  assert.deepEqual(pulse.sample(31), { electron: 0.5, hole: 0.5 });
  const nearHole = signal(36, 270, 0.9);
  close(nearHole.sample(10).hole, 0.1);
  close(nearHole.sample(10).electron, 0.5);
});

test('depth sets the charge split and the last arrival, while thickness scales drift time', () => {
  for (const [depth, ns] of [
    [0, 60],
    [0.25, 45],
    [0.75, 15],
    [0.9, 18],
    [1, 20],
  ]) {
    const pulse = signal(36, 270, depth);
    close(pulse.durationNs, ns);
    close(signal(36, 540, depth).durationNs, 2 * ns);
    close(pulse.chargeFc, 1.602176634);
    const final = { electron: depth, hole: 1 - depth };
    assert.deepEqual(pulse.sample(pulse.durationNs), final);
    assert.deepEqual(pulse.sample(2 * ns), final);
  }
});

test('signal inputs must describe a finite deposit, sensor and sample time', () => {
  for (const value of [NaN, Infinity, undefined, null, '1']) {
    assert.throws(() => signal(36, 300, 0.5).sample(value), RangeError);
    assert.throws(() => signal(36, 300, value), RangeError);
    assert.throws(() => signal(value, 300, 0.5), RangeError);
    assert.throws(() => signal(36, value, 0.5), RangeError);
  }
  for (const value of [-1, 0]) {
    assert.throws(() => signal(value, 300, 0.5), RangeError);
    assert.throws(() => signal(36, value, 0.5), RangeError);
  }
  for (const depth of [-0.01, 1.01]) assert.throws(() => signal(36, 300, depth), RangeError);
  for (const { label, url } of signalSources) {
    assert.ok(label);
    assert.equal(new URL(url).protocol, 'https:');
  }
});
