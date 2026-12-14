import test from 'node:test';
import assert from 'node:assert/strict';
import { encounter, nuclei, coulombDegrees } from '../src/abrasion.js';
import wall from '../../../site/static/events/wall.json' with { type: 'json' };

const keys = Object.keys(nuclei);
const identities = (side) => side.nucleons.map(({ x, y, z, proton }) => [x, y, z, proton]);

test('Every ion pair conserves protons and neutrons through the projected sweep', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(nuclei).map(([key, ion]) => [key, [ion.z, ion.a]])), {
    Fe56: [26, 56],
    C12: [6, 12],
    He4: [2, 4],
    O16: [8, 16],
    Al27: [13, 27],
    N14: [7, 14],
    Si28: [14, 28],
  });
  for (const p of keys)
    for (const t of keys)
      for (const offset of [0, 0.17, 0.5, 0.86, 1, 1.5]) {
        const { projectile, target, b } = encounter(p, t, offset, 1.2, 0);
        assert.equal(b, offset * (nuclei[p].r + nuclei[t].r));
        for (const [ion, other, dy] of [
          [projectile, target, b],
          [target, projectile, -b],
        ]) {
          assert.equal(ion.nucleons.length, ion.a);
          assert.equal(ion.nucleons.filter((n) => n.proton).length, ion.z);
          for (const n of ion.nucleons) {
            assert.ok(Math.hypot(n.x, n.y, n.z) < ion.r);
            assert.equal(n.participant, Math.hypot(n.y + dy, n.z) < other.r);
          }
          for (const [flag, counts] of [
            [true, ion.participants],
            [false, ion.spectators],
          ]) {
            const subset = ion.nucleons.filter((n) => n.participant === flag);
            const z = subset.filter((n) => n.proton).length;
            assert.deepEqual(counts, { a: subset.length, z, n: subset.length - z });
          }
          if (offset >= 1) assert.equal(ion.participants.a, 0);
          if (offset === 0 && ion.a <= other.a) assert.equal(ion.spectators.a, 0);
        }
      }
});

test('Fixed seed preserves identities under offset, energy and opposite-ion changes', () => {
  const sample = encounter('Fe56', 'Al27', 0.8, 1, 457);
  const central = encounter('Fe56', 'Al27', 0, 1, 457);
  assert.deepEqual(sample, encounter('Fe56', 'Al27', 0.8, 1, 457));
  assert.notDeepEqual(sample.projectile, encounter('Fe56', 'Al27', 0.8, 1, 458).projectile);
  assert.deepEqual(identities(sample.projectile), identities(central.projectile));
  assert.deepEqual(identities(sample.target), identities(central.target));
  assert.deepEqual(identities(sample.target), identities(encounter('He4', 'Al27', 0.3, 10, 457).target));
  assert.deepEqual(
    identities(sample.projectile),
    identities(encounter('Fe56', 'O16', 1, 10, 457).projectile),
  );
  assert.ok(
    sample.projectile.participants.a > 0 &&
      sample.projectile.participants.a < central.projectile.participants.a,
  );
  const identical = encounter('C12', 'C12', 0, 1, 457);
  assert.notDeepEqual(identities(identical.projectile), identities(identical.target));
});

test('Iron speed matches free flight to the aluminum wall in the recorded Geant4 event', () => {
  const kinetic = wall.primary.energyMeV / 1000 / nuclei[wall.primary.species].a;
  const iron = encounter('Fe56', 'Al27', 0.6, kinetic, 457);
  // Event points give time in ns followed by coordinates in m. Use only the vacuum leg.
  const [from, to] = wall.tracks[0].points;
  const distance = Math.hypot(...to.slice(1, 4).map((v, i) => v - from[i + 1]));
  const beta = distance / ((to[0] - from[0]) * 1e-9 * 299792458);
  assert.ok(Math.abs(iron.beta - beta) < 1e-6);
  assert.ok(Math.abs(iron.crossingTime * iron.speed - 2 * (iron.projectile.r + iron.target.r)) < 1e-12);
  const fast = encounter('Fe56', 'Al27', 0.6, 10, 457);
  assert.deepEqual(fast.projectile, iron.projectile);
  assert.deepEqual(fast.target, iron.target);
  assert.ok(fast.beta > iron.beta && fast.beta < 1);
  assert.ok(fast.crossingTime < iron.crossingTime);
});

test('Malformed geometry and kinetic inputs fail explicitly', () => {
  for (const key of ['unknown', 'toString', null])
    assert.throws(() => encounter(key, 'C12', 0, 1), /nucleus/);
  for (const offset of [-0.1, 1.51, NaN]) assert.throws(() => encounter('Fe56', 'C12', offset, 1), /Offset/);
  for (const energy of [0, -1, Infinity, NaN])
    assert.throws(() => encounter('Fe56', 'C12', 0, energy), /energy/);
  assert.throws(() => encounter('Fe56', 'C12', 0, 1, 3.4), /Seed/);
});
test('Coulomb impulse is a near-miss estimate, decreasing with offset or energy', () => {
  const angle = (b, e = 1) => coulombDegrees(encounter('Fe56', 'Al27', b, e));
  assert.equal(angle(0.5), null);
  assert.equal(angle(1), null);
  assert.ok(Math.abs(angle(1.15) - 0.07135) < 0.00001);
  assert.ok(Math.abs(angle(1.1) * 1.1 - angle(1.4) * 1.4) < 1e-12);
  assert.ok(angle(1.15, 10) < angle(1.15));
});
