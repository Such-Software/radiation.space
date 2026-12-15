import assert from 'node:assert/strict';
import test from 'node:test';
import { damage, damageSources } from '../src/damage.js';

test('silicon NRT starts at 20.5 eV and stays at one displacement through 51.25 eV', () => {
  assert.equal(damage(0).displacements, 0);
  assert.equal(damage(20.499).displacements, 0);
  assert.deepEqual(damage(20.5), { displacements: 1, thresholdEv: 20.5 });
  assert.equal(damage(40).displacements, 1);
  assert.equal(damage(51.25).displacements, 1);
});

test('the NRT cascade estimate grows linearly and keeps fractional displacements', () => {
  assert.ok(damage(51.251).displacements > 1);
  assert.equal(damage(76.875).displacements, 1.5);
  assert.equal(damage(205).displacements, 4);
});

test('damage energy must be a finite nonnegative number in eV', () => {
  for (const value of [-1, NaN, Infinity, -Infinity, '100', null, undefined]) {
    assert.throws(() => damage(value), RangeError);
  }
});

test('damage references provide labels and secure links', () => {
  assert.ok(damageSources.length > 0);
  for (const { label, url } of damageSources) {
    assert.ok(label.trim());
    assert.equal(new URL(url).protocol, 'https:');
  }
});
