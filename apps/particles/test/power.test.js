import assert from 'node:assert/strict';
import test from 'node:test';
import { power, powerSources } from '../src/power.js';

test('a hypothetical million decays per second at 100 keV each emits about 16 nW', () => {
  const { radiantW, electricW } = power(1e6, 100, 10);
  assert.ok(Math.abs(radiantW - 1.602176634e-8) < 1e-22);
  assert.ok(Math.abs(electricW - 1.602176634e-9) < 1e-23);
  assert.ok(powerSources.every(({ label, url }) => label && new URL(url).protocol === 'https:'));
});

test('net efficiency changes only the electrical output and cannot exceed the energy budget', () => {
  const lossless = power(0.5, 2, 100);
  assert.equal(lossless.radiantW, 1.602176634e-16);
  assert.equal(lossless.electricW, lossless.radiantW);
  assert.deepEqual(power(0.5, 2, 0), { radiantW: lossless.radiantW, electricW: 0 });
  assert.equal(power(0.5, 2, 12.5).electricW, lossless.radiantW / 8);
});

test('zero activity or zero available energy gives zero power', () => {
  assert.deepEqual(power(0, 100, 100), { radiantW: 0, electricW: 0 });
  assert.deepEqual(power(1e6, 0, 100), { radiantW: 0, electricW: 0 });
});

test('invalid activity, energy, efficiency and power overflow fail explicitly', () => {
  for (const value of [-1, Infinity, NaN, '10', null, undefined]) {
    assert.throws(() => power(value, 100, 10), RangeError);
    assert.throws(() => power(1e6, value, 10), RangeError);
    assert.throws(() => power(1e6, 100, value), RangeError);
  }
  assert.throws(() => power(1e6, 100, 100.01), RangeError);
  assert.throws(() => power(Number.MAX_VALUE, Number.MAX_VALUE, 10), RangeError);
});
