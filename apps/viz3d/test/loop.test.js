/**
 * The frame loop's order (architecture 3.3) is load-bearing: labels placed earlier win their spot,
 * Earth's place on screen exists before the rings are occluded, the pin is placed before hover. A
 * change to the order is a change to this list, made on purpose and reviewed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_STEPS, FRAME_ERROR_LIMIT, createLoop } from '../src/loop.js';

test('the frame steps run in the architecture order', () => {
  assert.deepEqual(FRAME_STEPS, [
    'labels.beginFrame',
    'time.update',
    'world.rebuildOrbits',
    'renderer.resize',
    'flight.pan',
    'world.positions',
    'flight.track',
    'flight.chase',
    'world.place',
    'world.earthStep',
    'world.context',
    'world.probes',
    'world.sky',
    'populations.update',
    'labels.update',
    'earthsats.update',
    'pointer.pin',
    'pointer.hover',
    'scale.update',
    'hud.update',
    'loop.debugRings',
    'panels.update',
    'renderer.render',
  ]);
});

test('a frame runs every step once, in order, on one frame context', () => {
  const calls = [];
  const parts = {};
  for (const name of FRAME_STEPS) {
    const [part, fn] = name.split('.');
    if (part === 'loop') continue;
    (parts[part] ||= {})[fn] = (F) => calls.push([name, F]);
  }
  const frames = [];
  const raf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (f) => frames.push(f);
  try {
    const app = { link: { dev: {} }, ringProj: {} };
    createLoop(app).start(parts);
    assert.equal(frames.length, 1);
    frames.shift()(performance.now() + 16);
  } finally {
    globalThis.requestAnimationFrame = raf;
  }
  assert.deepEqual(
    calls.map(([n]) => n),
    FRAME_STEPS.filter((n) => !n.startsWith('loop.')),
  );
  const F = calls[0][1];
  assert.ok(calls.every(([, f]) => f === F));
  assert.equal(F.tick, 1);
  assert.ok(F.dt >= 0 && F.dt <= 0.1);
  assert.equal(frames.length, 1, 'the next frame is requested');
});

test('a missing step is an error at start, not a silent gap', () => {
  assert.throws(() => createLoop({ link: { dev: {} } }).start({}), /no frame step labels\.beginFrame/);
});

test('a step that throws ends its frame, not the loop; a view stuck for good is reported once', () => {
  const parts = {};
  let broken = true;
  const ran = [];
  for (const name of FRAME_STEPS) {
    const [part, fn] = name.split('.');
    if (part === 'loop') continue;
    (parts[part] ||= {})[fn] = () => {
      ran.push(name);
      if (broken && name === 'world.place') throw new Error('boom');
    };
  }
  const frames = [];
  const stuck = [];
  const raf = globalThis.requestAnimationFrame;
  const err = console.error;
  const logged = [];
  globalThis.requestAnimationFrame = (f) => frames.push(f);
  console.error = (...a) => logged.push(a);
  try {
    createLoop({ link: { dev: {} }, ringProj: {} }, { onStuck: (step) => stuck.push(step) }).start(parts);
    let t = performance.now();
    for (let i = 0; i < FRAME_ERROR_LIMIT + 5; i++) {
      assert.equal(frames.length, 1, 'the next frame is always requested');
      frames.shift()((t += 16));
    }
    assert.equal(ran.at(-1), 'world.place', 'the steps after the failed one are skipped');
    assert.equal(logged.length, 1, 'logged once, not once a frame');
    assert.deepEqual(stuck, ['world.place']);
    // the fault clears (a bad value left the state): drawing resumes by itself
    broken = false;
    frames.shift()((t += 16));
    assert.equal(ran.at(-1), 'renderer.render');
    assert.equal(frames.length, 1);
  } finally {
    globalThis.requestAnimationFrame = raf;
    console.error = err;
  }
});
