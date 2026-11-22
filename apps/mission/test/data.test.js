/**
 * Drift test for data/mission.json.
 *
 * `node tools/data-manifest.mjs --check` compares hashes only. This test recomputes a sample of
 * the file with the generator's own functions (tools/build-mission-data.mjs): cosmic-ray doses at
 * three phi and three depths, two storms at every depth (a library spectrum and a fitted
 * stand-in), one window's transits and one launch-day sample, and compares. A change to the
 * model, the shielding table, the ephemeris or the sources that is not followed by
 * `node tools/build-mission-data.mjs` fails here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  OUT,
  SETTINGS,
  depthSet,
  sig,
  phiSeries,
  gcrDose,
  readStorms,
  stormSpectrum,
  stormRaw,
  stormDose,
  sLevel,
  transitJson,
  transitTuple,
  LAUNCH_FIELDS,
} from '../../../tools/build-mission-data.mjs';
import { transfer, transitsOn } from '../../../tools/lib/lambert.mjs';

const J = JSON.parse(fs.readFileSync(OUT, 'utf8'));
const same = (got, want, what) =>
  assert.ok(
    got === want || Math.abs(got / want - 1) < 1e-9,
    `${what}: recomputed ${got}, data/mission.json ${want}; run node tools/build-mission-data.mjs`,
  );

test('depths: the set the settings produce, none past the shielding table with the body', () => {
  assert.deepEqual(J.depths.gcm2, depthSet());
  assert.ok(Math.max(...J.depths.gcm2) + SETTINGS.body <= 100);
  for (const w of SETTINGS.walls) assert.ok(J.depths.gcm2.includes(w), `wall ${w} missing`);
});

test('phi: the monthly series as data/phi_monthly.json gives it', () => {
  const s = phiSeries();
  assert.equal(J.phi.first, s.first);
  assert.equal(J.phi.last, s.last);
  assert.deepEqual(J.phi.mv, s.mv);
});

test('cosmic rays: a sample of the dose table', () => {
  const D = J.depths.gcm2;
  for (const phi of [450, 800, 1200])
    for (const d of [3, 30, 90]) {
      const i = J.gcr.phi.indexOf(phi);
      same(sig(gcrDose(phi, 1.0, d)), J.gcr.mSv_day[0][i][D.indexOf(d)], `GCR at ${phi} MV, ${d} g/cm2`);
    }
});

test('storms: a library storm and a stand-in at every depth', () => {
  const rows = readStorms();
  for (const id of ['2003-10-28', '2001-09-24']) {
    const row = rows.find((r) => r.id === id),
      js = J.storms.find((s) => s.id === id);
    const spec = stormSpectrum(row),
      raw = stormRaw(spec);
    J.depths.gcm2.forEach((d, k) => same(sig(stormDose(raw, d)), js.mSv[k], `${id} at ${d} g/cm2`));
    assert.equal(js.s, sLevel(row.peak_pfu));
    assert.equal(js.onset, row.onset);
    if (!spec.key) {
      same(sig(spec.a), js.spectrum.a, `${id} stand-in a`);
      same(sig(spec.b), js.spectrum.b, `${id} stand-in b`);
    }
  }
});

test('storms: every Top 30 rank and NOAA row belongs to exactly one storm', () => {
  const seen = new Map();
  for (const s of J.storms)
    for (const c of s.covers) {
      assert.ok(!seen.has(c), `${c} is in storms ${seen.get(c)} and ${s.id}`);
      seen.set(c, s.id);
    }
  for (let rank = 1; rank <= 30; rank++)
    assert.ok(seen.has(`top30:${rank}`), `Top 30 rank ${rank} has no storm`);
  for (const a of J.alerts) assert.ok(!seen.has(`noaa:${a.onset}`), `alert ${a.onset} is also a storm`);
});

test('windows: the 2003 transits and a 2026 launch day', () => {
  const w = J.windows.find((x) => x.id === 2003);
  for (const k of ['eco', 'std', 'fast']) {
    const t = w.transits[k];
    assert.deepEqual(transitJson(transfer(Date.parse(t.dep), t.days)), t, `2003 ${k}`);
  }
  const w26 = J.windows.find((x) => x.id === 2026);
  const sample = w26.launches[2];
  const day = Date.parse(sample[0][LAUNCH_FIELDS.indexOf('dep')]);
  const x = transitsOn(day);
  assert.deepEqual([transitTuple(x.eco), transitTuple(x.std), transitTuple(x.fast)], sample);
});
