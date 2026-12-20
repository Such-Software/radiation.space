import { isotopes } from '../src/guide/nuclides.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { configuration, orbitals } from '../src/guide/orbitals.js';
import { overviewScale, shells } from '../src/guide/shells.js';

test('count markers clear the nucleus, frame and one another across the periodic table', () => {
  for (let z = 1; z <= 118; z++) {
    const sample = shells(z, 0);
    const occupied = orbitals(z);
    const first = sample.markers;
    assert.deepEqual(
      occupied.map((_, i) => first.filter((p) => p.orbital === i).length),
      occupied.map((o) => o.electrons),
    );
    for (const turn of [0, 1, 2]) {
      const points = shells(z, 0, turn).markers;
      assert.equal(new Set(points.map((p) => p.r)).size, 1, 'marker size at Z=' + z);
      for (const [i, p] of points.entries()) {
        const d = Math.hypot(p.x, p.y);
        assert.ok(d - p.r > 0.34 * overviewScale(z), 'covered nucleus at Z=' + z);
        assert.ok(d + p.r <= 1 + 1e-8, 'clipped marker at Z=' + z);
        for (let j = 0; j < i; j++) {
          const q = points[j];
          assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > p.r + q.r, 'marker overlap at Z=' + z);
        }
      }
    }
    assert.deepEqual(shells(z, 0).markers, first);
  }
});

test('resampling the cloud leaves the shell diagram still and turning the diagram preserves the cloud', () => {
  for (const z of [1, 29, 98]) {
    const initial = shells(z, 0);
    const resampled = shells(z, 1);
    assert.deepEqual(resampled.markers, initial.markers);
    assert.deepEqual(resampled.bands, initial.bands);
    assert.notDeepEqual(resampled.points[0], initial.points[0]);
    const turned = shells(z, 1, 1);
    assert.notDeepEqual(turned.markers[0], resampled.markers[0]);
    assert.notEqual(turned.bands[0].a, resampled.bands[0].a);
    assert.deepEqual(turned.points, resampled.points);
  }
});

test('shell rows and family totals reconcile for every isotope', () => {
  for (const { z } of isotopes.values()) {
    const rows = configuration(z);
    assert.equal(
      rows.totals.reduce((a, b) => a + b),
      z,
    );
    const { markers } = shells(z, 0);
    let radius = 0;
    for (const row of rows.shells) {
      const sites = markers.filter((p) => p.n === row.n);
      assert.equal(sites.length, row.count);
      const next = Math.hypot(sites[0].x, sites[0].y);
      assert.ok(next > radius);
      assert.ok(sites.every((p) => Math.abs(Math.hypot(p.x, p.y) - next) < 1e-8));
      radius = next;
    }
  }
  assert.deepEqual(configuration(29).totals, [7, 12, 10]);
  assert.deepEqual(
    configuration(29).shells.map((s) => s.count),
    [2, 8, 18, 1],
  );
  assert.deepEqual(
    configuration(29).shells.flatMap((s) => s.groups.map((g) => g.name + '=' + g.count)),
    ['1s=2', '2s=2', '2p=6', '3s=2', '3p=6', '3d=10', '4s=1'],
  );
});
