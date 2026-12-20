import test from 'node:test';
import assert from 'node:assert/strict';
import { nucleusModel, potential } from '../src/guide/nucleus.js';

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' vs ' + expected);
}

test('neutron, mixed and proton pairs use the isolated Horowitz interaction', () => {
  const coords = [0, 0, 0, 0, 0, 2];
  const common = 110 * Math.exp(-4 / 1.25);
  const nn = common - 2 * Math.exp(-4 / 2.5);
  near(potential(coords, [0, 0]), nn);
  near(potential(coords, [1, 0]), common - 50 * Math.exp(-4 / 2.5));
  near(potential(coords, [1, 1]), nn + 1.4399645 / 2);
});

test('analytical gradients match centered differences including Coulomb and net force cancels', () => {
  const x = [0, 0, 0, 1.8, 0.5, -0.6, -0.25, 1, 1.4, 0.15, -1.6, 0.5],
    q = [0, 1, 1, 0];
  const g = new Float64Array(x.length),
    step = 1e-5;
  potential(x, q, g);
  for (let i = 0; i < x.length; i++) {
    const a = x.slice(),
      b = x.slice();
    a[i] += step;
    b[i] -= step;
    near(g[i], (potential(a, q) - potential(b, q)) / (2 * step), 1e-6);
  }
  for (let k = 0; k < 3; k++) near(g[k] + g[k + 3] + g[k + 6] + g[k + 9], 0);
});

test('single proton has no pair energy and the mixed pair relaxes to the exact radial minimum', () => {
  assert.equal(nucleusModel({ a: 1, z: 1 }).energy, 0);
  const { energy, scale } = nucleusModel({ a: 2, z: 1 });
  near(2 / scale, Math.sqrt(2.5 * Math.log(220 / 50)), 1e-5);
  near(energy, -(50 ** 2) / (4 * 110));
});

test('display scaling preserves optimized geometry and energy', () => {
  for (const [a, z] of [
    [4, 2],
    [12, 6],
    [56, 26],
    [63, 29],
    [208, 82],
    [252, 98],
  ]) {
    const model = nucleusModel({ a, z });
    const x = model.sites.flatMap((p) => [p.x / model.scale, p.y / model.scale, p.z / model.scale]);
    const q = model.sites.map((p) => +(p.kind === 'proton'));
    near(potential(x, q), model.energy, 1e-7);
    assert.ok(model.energy < model.start);
    assert.ok(model.residual < 0.004);
    assert.equal(model.bounded, false);
    // For iron check every possible exchange against the full potential.
    if (a === 56)
      for (let i = 0; i < a; i++)
        for (let j = 0; j < i; j++) {
          if (q[i] === q[j]) continue;
          [q[i], q[j]] = [q[j], q[i]];
          assert.ok(potential(x, q) >= model.energy - 1e-7);
          [q[i], q[j]] = [q[j], q[i]];
        }
  }
});
