import test from 'node:test';
import assert from 'node:assert/strict';
import { fluxRatio } from '../src/hud/sampling.js';
test('flux comparisons keep zeros distinct from finite ratios', () => {
  assert.equal(fluxRatio(3, 2), '1.5×');
  assert.equal(fluxRatio(0, 2), '0×');
  assert.equal(fluxRatio(0, 0), 'Both zero');
  assert.equal(fluxRatio(3, 0), 'From zero');
  assert.equal(fluxRatio(NaN, 1), 'Unavailable');
});
