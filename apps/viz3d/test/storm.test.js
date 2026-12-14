import test from 'node:test';
import assert from 'node:assert/strict';
import { damping, flightFrame } from '../src/scene/motion.js';
import { limbCamera, stormSample } from '../src/story/storm.js';
import { decode } from '../src/state/url.js';

test('storm is a one-shot launch on both link formats', () => {
  for (const q of ['watch=storm', 'v=2&watch=storm']) {
    const link = decode(new URLSearchParams(q));
    assert.equal(link.boot.watch, 'storm');
    assert.equal(link.state.event.on, false);
  }
});

test('the illustration holds the clock, then one simulated hour elapses at a smoothly increasing rate', () => {
  assert.deepEqual(stormSample(6.99), { tau: 0, flash: 0, pull: 0 });
  assert.ok(stormSample(7.2).flash > 0.6);
  let prev = 0;
  for (let t = 7; t < 25; t += 0.1) {
    const { tau, pull } = stormSample(t);
    assert.ok(tau >= prev && pull >= 0 && pull <= 1 + 1e-12);
    prev = tau;
  }
  assert.equal(stormSample(25).tau, 3600);
  assert.equal(stormSample(25).pull, 1);
  assert.ok(Math.abs((3600 - stormSample(24.999).tau) * 1000 - 600) < 0.1);
});
test('wheel easing is independent of display refresh', () => {
  for (const fps of [30, 60, 120, 144]) {
    const residual = (1 - damping(1 / fps, 0.072)) ** fps;
    assert.ok(Math.abs(residual - Math.exp(-1 / 0.072)) < 1e-10);
  }
});
test('interplanetary flights pull clear instead of flying through a close-up', () => {
  for (const [a, b, span] of [
    [0.0003, 0.0003, 2],
    [4, 0.0004, 1],
    [0.0004, 4, 1],
    [0.001, 0.001, 0],
  ]) {
    const start = flightFrame(0, a, b, span),
      end = flightFrame(1, a, b, span);
    assert.equal(start.distance, a);
    assert.ok(Math.abs(end.distance - b) < 1e-10);
    assert.ok(Math.abs(end.move - 1) < 1e-10);
    assert.ok(flightFrame(0.5, a, b, span).distance >= Math.min(a, b));
  }
  assert.ok(flightFrame(0.5, 0.0003, 0.0003, 2).distance > 2);
});
test('the camera eases toward the active limb and gives portrait screens more room', () => {
  const start = limbCamera(2.8, 16 / 9),
    peak = limbCamera(6, 16 / 9),
    phone = limbCamera(6, 390 / 844);
  assert.equal(start.push, 0);
  assert.equal(peak.push, 1);
  assert.ok(peak.offset > 0 && phone.distance > peak.distance);
  assert.equal(limbCamera(11, 16 / 9).offset, 0);
});
