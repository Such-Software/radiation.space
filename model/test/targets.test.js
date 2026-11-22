/**
 * The dose path (dose panel rows and dose strip) held to the record in
 * model/test/fixtures/targets_reference.json, at 14 walls and four environments. The record was
 * written by tools/build-targets-fixture.mjs before the physics moved, so any change in these
 * numbers is a change in the physics, not in where the code lives.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, SHIELD } from './helpers.js';
import * as SR from '../index.js';
import * as viz3d from '../../apps/viz3d/src/dose.js';
import { SCENARIOS } from '../../tools/build-targets-fixture.mjs';

const REF = fixture('targets_reference.json');
const close = (v, ref, what) =>
  assert.ok(
    v === ref || Math.abs(v - ref) <= 1e-9 * Math.abs(ref),
    `${what}: ${v} against the record ${ref}`,
  );

for (const [key, s] of Object.entries(REF.scenarios)) {
  test(`dose path unchanged: ${s.description}`, () => {
    const raw = SCENARIOS[key].raw();
    for (const w of s.walls) {
      const at = `${key}, wall ${w.wall}`,
        strip = SR.orbitDose(raw, w.wall, SHIELD);
      close(strip.mGy, w.strip.mGy, `${at}, strip mGy/day`);
      close(strip.mSv, w.strip.mSv, `${at}, strip mSv/day`);
      const rows = SR.computeDoses(raw, w.wall, SHIELD);
      assert.deepEqual(
        rows.map((x) => x.id),
        w.targets.map((x) => x.id),
      );
      rows.forEach((x, i) => {
        const r = w.targets[i];
        assert.equal(x.name, r.name);
        assert.equal(x.sub, r.sub);
        assert.equal(x.kind, r.kind);
        assert.equal(x.capped, r.capped, `${at}, ${x.id} capped`);
        close(x.perDay, r.perDay, `${at}, ${x.id} per day`);
        for (const [k, v] of Object.entries(r.cats)) close(x.cats[k], v, `${at}, ${x.id} ${k}`);
      });
    }
  });
}

test('the 3D explorer re-exports the model, bound to the shielding table', () => {
  const raw = SCENARIOS.ip_quiet.raw();
  for (const wall of [10, 'iss']) {
    assert.deepEqual(viz3d.orbitDose(raw, wall), SR.orbitDose(raw, wall, SHIELD));
    assert.deepEqual(viz3d.computeDoses(raw, wall), SR.computeDoses(raw, wall, SHIELD));
  }
  assert.equal(viz3d.wallText, SR.wallText);
  assert.deepEqual(
    viz3d.CATS.map((c) => c.k),
    SR.CATEGORIES,
    'the panel colors one bar segment per model category, in the same order',
  );
});

test('at a simulated shell the depth dose is the folded dose itself', () => {
  const raw = SCENARIOS.ip_sep_peak.raw();
  for (const t of SHIELD.thicknesses) {
    const by = SR.dose(SR.shield(raw, t, SHIELD), SHIELD, [], false).by,
      at = SR.doseAt(raw, t, SHIELD);
    assert.deepEqual(Object.keys(at).sort(), Object.keys(by).sort());
    for (const sp in by) {
      close(at[sp].mGy_day, by[sp].mGy_day, `${t} g/cm2 ${sp} mGy/day`);
      close(at[sp].mSv_day, by[sp].mSv_day, `${t} g/cm2 ${sp} mSv/day`);
    }
  }
  const lo = SR.doseAt(raw, 0.1, SHIELD),
    hi = SR.doseAt(raw, 500, SHIELD);
  assert.deepEqual(lo, SR.doseAt(raw, SHIELD.thicknesses[0], SHIELD), 'held at the thinnest shell below it');
  assert.deepEqual(hi, SR.doseAt(raw, SR.maxShell(SHIELD), SHIELD), 'held at the thickest shell above it');
});

test('a habitat is the solid-angle mean over its sectors, and a capped row says so', () => {
  const raw = SCENARIOS.ip_quiet.raw(),
    S = SR.sectors(SR.ISS_INTERIOR);
  const sum = (by) => Object.values(by).reduce((a, d) => a + d.mSv_day, 0);
  const mean = S.reduce((a, { t, w }) => a + w * sum(SR.doseAt(raw, t + SR.BODY, SHIELD)), 0);
  close(sum(SR.doseBehind(raw, 'iss', SHIELD, SR.BODY)), mean, 'ISS interior at organ depth');
  const top = SR.maxShell(SHIELD),
    rows = Object.fromEntries(SR.computeDoses(raw, top, SHIELD).map((x) => [x.id, x]));
  assert.equal(rows.crew.capped, true, 'wall plus body lies beyond the thickest shell');
  assert.equal(rows.chipin.capped, false, 'the thickest shell itself is simulated');
  assert.ok(
    SR.computeDoses(raw, 'iss', SHIELD).every((x) => !x.capped),
    'a habitat row is never capped',
  );
});
