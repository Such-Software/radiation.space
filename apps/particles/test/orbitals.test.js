import assert from 'node:assert/strict';
import test from 'node:test';
import { configuration, orbitalScale, orbitalSelection, orbitals, sample } from '../src/guide/orbitals.js';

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

test('a subshell label selects every occupied orbital, while each marker selects one', () => {
  for (let z = 1; z <= 118; z++) {
    const list = orbitals(z);
    const selected = [];
    for (const { groups } of configuration(z).shells) {
      groups.forEach(({ name, count }) => {
        const sub = orbitalSelection(z, name);
        assert.equal(sub.electrons, count);
        assert.equal(sub.indices.length, Math.min(count, 2 * sub.l + 1));
        for (const i of sub.indices) {
          selected.push(i);
          const orb = orbitalSelection(z, list[i].label);
          assert.deepEqual(orb.indices, [i]);
          assert.equal(orb.electrons, list[i].electrons);
          assert.equal(orb.label.split('_')[0], name);
        }
      });
    }
    assert.deepEqual(
      selected.sort((a, b) => a - b),
      list.map((_, i) => i),
    );
  }
  assert.equal(orbitalSelection(1, '2p'), null);
  assert.equal(orbitalSelection(29, '3d_bad'), null);
  assert.equal(orbitalSelection(29, '2p_x').electrons, 2);
  assert.deepEqual(
    ['2p', '3p', '3d'].map((s) => orbitalSelection(29, s).electrons),
    [6, 6, 10],
  );
  assert.equal(orbitalSelection(26, '3d').electrons, 6);
  assert.equal(orbitalSelection(98, '5f').electrons, 10);
});

test('subshell density sums normalized probabilities with actual occupations', () => {
  for (const [z, name] of [
    [7, '2p'],
    [29, '2p'],
    [29, '3d'],
    [70, '4f'],
  ]) {
    const sub = orbitalSelection(z, name);
    assert.equal(sub.density(1, 0, 0), 1);
    assert.equal(sub.density(2 / 7, 3 / 7, 6 / 7), 1);
  }
  // The representative oxygen 2p configuration pairs x and singly fills y and z.
  const { density } = orbitalSelection(8, '2p');
  assert.equal(density(1, 0, 0), 1.5);
  assert.equal(density(0, 1, 0), 0.75);
  assert.equal(density(0, 0, -1), 0.75);
  assert.equal(orbitalSelection(6, '2p').density(0, 0, 1), 0);
  // A spherical quadrature checks the different angular normalizations for d and f.
  for (const [z, name] of [
    [26, '3d'],
    [98, '5f'],
  ]) {
    const sub = orbitalSelection(z, name);
    let average = 0;
    for (let i = 0; i < 4096; i++) {
      const t = (i + 0.5) / 2048 - 1,
        r = Math.sqrt(1 - t * t),
        a = i * Math.PI * (3 - Math.sqrt(5));
      average += sub.density(r * Math.cos(a), r * Math.sin(a), t) / 4096;
    }
    assert.ok(Math.abs(average - 1) < 1e-5);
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

test('the outer shell fills the sampling radius while inner shells stay smaller', () => {
  const oxygen = orbitals(8);
  assert.equal(orbitalScale(oxygen[0], 2), 1.6 / 2.6);
  assert.equal(orbitalScale(oxygen.at(-1), 2), 1);
});
