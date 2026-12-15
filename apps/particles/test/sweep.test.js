import test from 'node:test';
import assert from 'node:assert/strict';
import { response, energyAt, xrayResponse } from '../src/sweep.js';
import { attenuation, energies } from '../src/attenuation.js';
test('sweep increases energy, conserving fractions on either side of the model switch', () => {
  for (let i = 0; i <= 1000; i++) {
    const t = i / 1000,
      r = response(t);
    if (i) assert.ok(energyAt(t) > energyAt(t - 0.001));
    assert.ok(Math.abs(r.transmitted + (r.interaction ?? r.reflected + r.absorbed) - 1) < 1e-9);
  }
  assert.equal(energyAt(0), 0.1);
  assert.equal(energyAt(1), 1e7);
});
test('NIST edge has a step and all original attenuation points agree', () => {
  assert.ok(xrayResponse(1838.89, 300).muMass < 310);
  assert.equal(xrayResponse(1838.9, 300).muMass, 3192);
  for (const e of energies)
    assert.ok(Math.abs(xrayResponse(e * 1000, 300).transmitted - attenuation(e, 300).transmission) < 1e-12);
});
