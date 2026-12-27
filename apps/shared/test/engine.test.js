// The engine's handler gives the numbers the pages computed themselves, bit for bit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as SR from '../../../model/index.js';
import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };
import SHIELD from '../../../data/shield_data.json' with { type: 'json' };
import { createHandler } from '../engine/handle.js';
import { ENGINE_PROTOCOL, OPS, RESULTS } from '../engine/protocol.js';
import { probeScenario } from '../scenario.js';
import { pointEntry, stateAtMag, geoToMag } from '../../viz3d/src/orbits.js';
import TRAPPED from '../../../data/trapped.json' with { type: 'json' };

const MS = Date.parse('2026-11-22T00:00:00Z');
const base = { phi: 600, solar: 'min', kp: 2, ms: MS };
const EVENT = { on: true, key: 'sep2003_oct28', flare: 'X17', neutrons: true };

function nearPoint() {
  const g = [1.2, 0.3, 0.4];
  return pointEntry(TRAPPED, stateAtMag(TRAPPED, geoToMag(g), g, 'min'), 'min', ORBITS.EP, ORBITS.EE);
}

// Each place with and without the simulated event where the event changes the code path.
const PLACES = [
  ['ISS', { kind: 'orbit', key: 'c_400_51.6' }, 10, [null, EVENT]],
  ['GEO', { kind: 'orbit', key: 'geo' }, 10, [null]],
  ['a near-Earth pin', { kind: 'point', entry: nearPoint() }, 3, [null]],
  ['1 AU', { kind: 'ip', r_AU: 1, hlon: 40 }, 30, [null, EVENT]],
];

test('probe: the spectra, the shell, the dose and the strip, as the 3D probe computed them', () => {
  const handle = createHandler();
  for (const [name, place, shell, events] of PLACES) {
    for (const event of events) {
      const sc = probeScenario({ ...base, event }, place, ORBITS);
      const r = handle('probe', { sc, shield: shell, fluence: !!event, stripWall: 10 });
      const raw = SR.evaluate(sc);
      assert.deepEqual(r.raw, raw, name);
      const res = SR.shield(raw, shell, SHIELD);
      assert.deepEqual(r.res, res, `${name} behind ${shell}`);
      assert.deepEqual(r.dose, SR.dose(res, SHIELD, ['sep', 'solar_n'], false), `${name} dose`);
      assert.deepEqual(r.strip, SR.orbitDose(raw, 10, SHIELD), `${name} strip`);
      if (event) {
        const f = SR.evaluate({ ...sc, sepMode: 'fluence' });
        assert.deepEqual(r.evRaw.data.H.sep, f.data.H.sep, `${name} event fluence`);
        assert.equal(r.evRaw.data.H.gcr, undefined, 'the event spectra carry the event only');
        const d = handle('doses', { rid: r.rid, evRid: r.evRid, wall: 'iss' });
        assert.deepEqual(d.rate, SR.computeDoses(raw, 'iss', SHIELD));
        assert.deepEqual(d.event, SR.computeDoses(r.evRaw, 'iss', SHIELD));
      } else assert.equal(r.evRaw, undefined);
    }
  }
});

test('probe without a shell returns the free-space spectra and no dose', () => {
  const handle = createHandler();
  const sc = probeScenario(base, { kind: 'orbit', key: 'geo' }, ORBITS);
  const r = handle('probe', { sc, shield: 0, stripWall: 'iss' });
  assert.equal(r.res, r.raw);
  assert.equal(r.dose, null);
  assert.deepEqual(r.strip, SR.orbitDose(SR.evaluate(sc), 'iss', SHIELD));
});

test('spectrum: the spectrum explorer compute, fluence mode included', () => {
  const handle = createHandler();
  const sc = {
    ...probeScenario({ ...base, event: EVENT }, { kind: 'ip', r_AU: 1 }, ORBITS),
    sepMode: 'fluence',
  };
  const r = handle('spectrum', { sc, shield: 10, eventComps: ['sep', 'solar_n'], fluenceMode: true });
  const res = SR.shield(SR.evaluate(sc), 10, SHIELD);
  assert.deepEqual(r.res, res);
  assert.deepEqual(r.dose, SR.dose(res, SHIELD, ['sep', 'solar_n'], true));
  const bare = handle('spectrum', { sc, shield: 0 });
  assert.equal(bare.dose, null);
  assert.equal(bare.res.E.length, SR.E_GRID.length);
});

test('results are kept for the last few calls, then forgotten; unknown ops are refused', () => {
  const handle = createHandler({ revision: 'abc' });
  const sc = probeScenario(base, { kind: 'ip', r_AU: 1 }, ORBITS);
  const first = handle('evaluate', { sc }).rid;
  for (let i = 0; i < RESULTS; i++) handle('evaluate', { sc });
  assert.throws(() => handle('doses', { rid: first, wall: 10 }), /no longer kept/);
  assert.throws(() => handle('nope', {}), /unknown op/);
  assert.deepEqual(handle('ping'), { protocol: ENGINE_PROTOCOL, revision: 'abc' });
  assert.deepEqual([...OPS].sort(), ['doses', 'evaluate', 'ping', 'probe', 'spectrum']);
});

test('results cross a structured clone unchanged', () => {
  const handle = createHandler();
  const sc = probeScenario({ ...base, event: EVENT }, { kind: 'orbit', key: 'geo' }, ORBITS);
  const r = handle('probe', { sc, shield: 10, fluence: true, stripWall: 10 });
  assert.deepEqual(structuredClone(r), r);
});

test('a storm on the Moon: the whole event at the surface and under soil', () => {
  const handle = createHandler();
  const sc = {
    where: 'ip',
    r_AU: 1,
    ground: 'moon',
    phi: 600,
    sep: 'sep2003_oct28',
    sepMode: 'peak',
    dateMs: Date.UTC(2003, 9, 28),
  };
  const out = handle('probe', { sc, fluence: true });
  const { rate, event } = handle('doses', { rid: out.rid, evRid: out.evRid, wall: 'soil50' });
  const mSv = (rows, id) => rows.find((r) => r.id === id).perDay * 1e3;
  assert.ok(mSv(event, 'eva') / 86400 > 100, 'an unprotected astronaut');
  assert.ok(mSv(event, 'crew') < 0.02 * mSv(event, 'eva'), 'half a meter of soil');
  assert.ok(mSv(rate, 'crew') > 0);
  assert.equal(out.evRaw.data.n.moon, undefined, 'no cosmic-ray albedo in an event total');
  assert.ok(out.evRaw.data.n.moon_sep);
});
