import test from 'node:test';
import assert from 'node:assert/strict';
import { orbitals } from '../src/guide/orbitals.js';
import { overviewScale, projectMarkers, shells } from '../src/guide/shells.js';

test('count markers clear the nucleus, frame and one another across the periodic table', () => {
  for (let z = 1; z <= 118; z++) {
    const sample = shells(z, 0);
    const occupied = orbitals(z);
    const home = (point) => point;
    const first = projectMarkers(sample, home);
    assert.deepEqual(
      occupied.map((_, i) => first.filter((p) => p.orbital === i).length),
      occupied.map((o) => o.electrons),
    );
    for (const view of [home, ({ x, y, z }) => ({ x: z, y, z: -x }), ({ x, y, z }) => ({ x, y: z, z: -y })]) {
      const points = projectMarkers(sample, view);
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
    assert.deepEqual(projectMarkers(sample, home), first);
  }
});
