import assert from 'node:assert/strict';
import test from 'node:test';
import { orbitalAt, orbitalScale, orbitals, sample } from '../src/guide/orbitals.js';

test('every neutral orbital list conserves charge and limits each orbital to a pair', () => {
  for (let z = 1; z <= 118; z++) {
    const list = orbitals(z);
    assert.equal(
      list.reduce((sum, o) => sum + o.electrons, 0),
      z,
    );
    assert.equal(new Set(list.map((o) => o.label)).size, list.length);
    assert.ok(list.every((o) => o.l < o.n && [1, 2].includes(o.electrons)));
  }
});
test('single filling precedes pairing and neutral occupations include exceptions', () => {
  const counts = (z, n, l) =>
    orbitals(z)
      .filter((o) => o.n === n && o.l === l)
      .map((o) => o.electrons);
  assert.deepEqual(counts(7, 2, 1), [1, 1, 1]);
  assert.deepEqual(counts(8, 2, 1), [2, 1, 1]);
  assert.deepEqual(counts(24, 3, 2), [1, 1, 1, 1, 1]);
  assert.deepEqual(counts(46, 5, 0), []);
  assert.deepEqual(counts(47, 4, 2), [2, 2, 2, 2, 2]);
  assert.deepEqual(counts(47, 5, 0), [1]);
  assert.deepEqual(counts(92, 5, 3), [1, 1, 1]);
  assert.deepEqual(counts(93, 5, 3), [1, 1, 1, 1]);
  assert.deepEqual(counts(96, 5, 3), [1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(counts(103, 7, 1), [1]);
});
test('real harmonics have parity (-1)^l and p_x changes sign at its nodal plane', () => {
  for (const { l, angular } of orbitals(118)) {
    const a = angular(2 / 7, 3 / 7, 6 / 7);
    assert.ok(Math.abs(angular(-2 / 7, -3 / 7, -6 / 7) - (-1) ** l * a) < 1e-10);
  }
  const px = orbitals(5).at(-1).angular;
  assert.equal(px(0, 1, 0), 0);
  assert.ok(px(-1, 0, 0) * px(1, 0, 0) < 0);
});
test('resampling preserves the radial phase reversals of s states', () => {
  for (const orb of orbitals(118).filter((o) => o.l === 0)) {
    const { points } = sample(orb, 6000, 1, 0);
    assert.deepEqual(sample(orb, 6000, 1, 0).points, points);
    assert.notEqual(sample(orb, 1, 1, 0, 1).points[0], points[0]);
    const ordered = [];
    for (let i = 0; i < points.length; i += 4)
      ordered.push({ r: Math.hypot(points[i], points[i + 1], points[i + 2]), sign: points[i + 3] });
    ordered.sort((a, b) => a.r - b.r);
    const changes = ordered.filter((p, i) => i > 0 && p.sign !== ordered[i - 1].sign);
    assert.equal(changes.length, orb.n - 1);
  }
});

test('projected orbital picking follows the camera and ignores stochastic samples', () => {
  const view = { atom: { z: 8 }, sample: 0 };
  assert.equal(orbitalAt(0, 0, 400, 400, view), -1);
  const oxygen = orbitals(8);
  assert.equal(orbitalScale(oxygen[0], 2), 1.6 / 2.6);
  assert.equal(orbitalScale(oxygen.at(-1), 2), 1);
  for (let x = 292; x <= 352; x += 3) {
    const selected = orbitalAt(x, 164, 400, 400, view);
    assert.equal(oxygen[selected].label, '2p_x');
    assert.equal(
      orbitalAt(200 + (x - 200) * 1.5 + 12, 200 - 36 * 1.5 - 7, 400, 400, {
        ...view,
        zoom: 1.5,
        panX: 12,
        panY: -7,
        sample: 18,
      }),
      selected,
    );
  }
});
