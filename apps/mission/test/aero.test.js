/**
 * The arcade layers are deterministic: the same inputs give the same outcome. Assist captures
 * cleanly; doing nothing skips out; diving the whole way burns. The course corrections: Assist
 * hits the window, letting the burn window close without turning misses it.
 */
import './data-load.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { aeroRun, aeroAssist, aeroStart, aeroStep, difficulty } from '../src/sim/aero.js';
import { tcmStart, tcmStep, tcmAssist, tcmMiss } from '../src/sim/tcm.js';

test('aerocapture: Assist captures cleanly at every arrival speed and entry error', () => {
  for (const v of [2.7, 4.6, 9.1])
    for (const e of [-1, 0, 1]) {
      const s = aeroRun(v, e, aeroAssist);
      assert.equal(s.phase, 'captured', `v∞ ${v}, error ${e}`);
      assert.ok(s.heat < 0.05);
      assert.ok(s.t > 20 && s.t < 45, `run of ${s.t} s`);
    }
});

test('aerocapture: no input skips out, full lift down burns', () => {
  assert.equal(aeroRun(2.7, 0, () => 0).phase, 'skipped');
  assert.equal(aeroRun(4.6, -1, () => 0).phase, 'skipped');
  for (const v of [2.7, 9.1]) assert.equal(aeroRun(v, 0, () => -1).phase, 'burned');
});

test('aerocapture: an input script gives the same outcome every time', () => {
  const script = (s) => (s.t < 3 ? 0 : s.t < 6 ? 1 : s.h > 4 ? -0.6 : 0.4);
  const a = aeroRun(4.6, 0.5, script),
    b = aeroRun(4.6, 0.5, script);
  assert.deepEqual(a, b);
  const s = aeroStart(9.1, 0);
  for (let k = 0; k < 600; k++) aeroStep(s, 0.3, 1 / 120);
  assert.ok(Number.isFinite(s.h) && s.v < 1);
  assert.ok(difficulty(9.1) > difficulty(2.7));
  assert.ok(aeroStart(9.1).w < aeroStart(2.7).w, 'faster arrivals get a narrower corridor');
});

test('course correction: Assist hits the window, an idle ship misses it', () => {
  for (const turn of [-2.3, -1, 1.2, 2.2])
    for (const twist of [-1, 1]) {
      const spec = { turn, miss: 1, twist, side: 0.5 };
      const s = tcmStart(spec, 100);
      while (s.phase !== 'done') tcmStep(s, tcmAssist(s), 1 / 120);
      assert.ok(tcmMiss(s) < 1, `assist miss ${tcmMiss(s)} at turn ${turn}`);
      assert.ok(s.fuel < 100 && s.fuel > 70);
      const idle = tcmStart(spec, 100);
      while (idle.phase !== 'done') tcmStep(idle, 0, 1 / 120);
      assert.ok(idle.late, 'the window closes on an idle ship');
      assert.ok(tcmMiss(idle) > 1, `idle miss ${tcmMiss(idle)}`);
    }
});

test('course correction: no fuel, no thrusters', () => {
  const s = tcmStart({ turn: 1, miss: 1, twist: 1, side: 0 }, 0);
  tcmStep(s, 1, 0.5);
  assert.equal(s.om, 0);
});
