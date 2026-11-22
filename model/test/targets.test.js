/**
 * The dose path (dose panel rows and dose strip) held to the record in
 * model/test/fixtures/targets_reference.json, at 14 walls and four environments. The record was
 * written by tools/build-targets-fixture.mjs before the physics moved, so any change in these
 * numbers is a change in the physics, not in where the code lives.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers.js';
import { computeDoses, orbitDose } from '../../apps/viz3d/src/dose.js';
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
        strip = orbitDose(raw, w.wall);
      close(strip.mGy, w.strip.mGy, `${at}, strip mGy/day`);
      close(strip.mSv, w.strip.mSv, `${at}, strip mSv/day`);
      const rows = computeDoses(raw, w.wall);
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
