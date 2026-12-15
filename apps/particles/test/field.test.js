import assert from 'node:assert/strict';
import test from 'node:test';
import { orbit } from '../src/field.js';
test('field reverses handedness and preserves curvature radius at fixed momentum', () => {
  const a = orbit(1, 1),
    b = orbit(-1, 1);
  assert.ok(Math.abs(a.radius - 0.333564095) < 1e-8);
  assert.equal(orbit(2, 1).radius, a.radius / 2);
  assert.deepEqual(b.point(0.36), orbit(1, -1).point(0.36));
  for (const path of [a, b]) {
    const [x, y] = path.point(0.36);
    assert.ok(Math.abs(Math.hypot(x, Math.abs(y) - path.radius) - path.radius) < 1e-10);
  }
  assert.deepEqual(orbit(0, 1).point(0.36), [0.36, 0]);
  assert.deepEqual(orbit(1, 0).point(0.36), [0.36, 0]);
});
