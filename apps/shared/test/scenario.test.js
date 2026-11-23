import { test } from 'node:test';
import assert from 'node:assert/strict';
import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };
import { probeScenario } from '../scenario.js';

const MS = Date.parse('2026-11-22T00:00:00Z');
const cond = { phi: 650, solar: 'max', ms: MS };

test("the probe's scenario: Kp 2 until measured, the model options the 3D probe has always used", () => {
  const sc = probeScenario(cond, { kind: 'orbit', key: 'c_400_51.6' }, ORBITS);
  assert.deepEqual(
    { ...sc, orbit: sc.orbit.key, EP: !!sc.EP, EE: !!sc.EE },
    {
      phi: 650,
      kp: 2,
      solar: 'max',
      sep: null,
      sepMode: 'peak',
      sepHours: 48,
      flare: null,
      solarNeutrons: null,
      openL5: true,
      acr: true,
      trappedCorr: true,
      neutronModel: 'ogo6',
      jovian: true,
      dateMs: MS,
      EP: true,
      EE: true,
      where: 'orbit',
      orbit: 'c_400_51.6',
    },
  );
  assert.throws(() => probeScenario(cond, { kind: 'orbit', key: 'nope' }, ORBITS), /no orbit/);
  assert.throws(() => probeScenario(cond, { kind: 'moon' }, ORBITS), /unknown place/);
});

test('a simulated event at its peak, or its average when it has no peak spectrum', () => {
  const ev = { on: true, key: 'sep2003_oct28', flare: 'X17', neutrons: true };
  const sc = probeScenario({ ...cond, event: ev }, { kind: 'ip', r_AU: 1.5, hlon: 20 }, ORBITS);
  assert.equal(sc.sep, 'sep2003_oct28');
  assert.equal(sc.sepMode, 'peak');
  assert.equal(sc.flare, 'X17');
  assert.equal(sc.solarNeutrons, '2003oct28');
  assert.equal(sc.where, 'ip');
  assert.equal(sc.r_AU, 1.5);
  assert.equal(sc.hlon, 20);
  const off = probeScenario({ ...cond, event: { ...ev, on: false } }, { kind: 'ip', r_AU: 1 }, ORBITS);
  assert.equal(off.sep, null);
  assert.equal('hlon' in off, false, 'no longitude for a place given by distance only');
});

test('a measured spectrum runs in rate mode, unless a simulated event is on', () => {
  const measured = { kind: 'band', band: { J0: 1e3, g1: 1, g2: 3, E0: 30 } };
  const sc = probeScenario({ ...cond, sep: measured }, { kind: 'ip', r_AU: 1 }, ORBITS);
  assert.equal(sc.sep, measured);
  assert.equal(sc.sepMode, 'rate');
  const ev = probeScenario(
    { ...cond, sep: measured, event: { on: true, key: 'sep2003_oct28' } },
    { kind: 'ip', r_AU: 1 },
    ORBITS,
  );
  assert.equal(ev.sep, 'sep2003_oct28');
});

test('a near-Earth point is a single place: no orbit-average trapped correction', () => {
  const entry = { L: [2], mlat: [0], alt: [500] };
  const sc = probeScenario(cond, { kind: 'point', entry }, ORBITS);
  assert.equal(sc.where, 'orbit');
  assert.equal(sc.orbit, entry);
  assert.equal(sc.trappedCorr, false);
});
