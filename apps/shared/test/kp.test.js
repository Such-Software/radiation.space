/**
 * Kp in thirds, as SWPC publishes it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { kpText, kpThirds } from '../kp.js';

test('Kp reads in thirds, never as a decimal', () => {
  assert.equal(kpText(5.33), '5+');
  assert.equal(kpText(5.333333), '5+');
  assert.equal(kpText(4.67), '5-');
  assert.equal(kpText(5), '5');
  assert.equal(kpText(0), '0');
  assert.equal(kpText(0.33), '0+');
  assert.equal(kpText(0.67), '1-');
  assert.equal(kpText(8.67), '9-');
  assert.equal(kpText(9), '9');
  assert.equal(kpText(2.67), '3-');
});

test('every third from 0 to 9 reads back as itself', () => {
  const want = ['0', '0+'];
  for (let n = 1; n <= 9; n++) want.push(`${n}-`, `${n}`, ...(n < 9 ? [`${n}+`] : []));
  const got = [];
  for (let t = 0; t <= 27; t++) got.push(kpText(t / 3));
  assert.deepEqual(got, want);
  assert.equal(kpThirds(16 / 3), 16);
});

test('unknown values read as a dash', () => {
  for (const v of [null, undefined, NaN, Infinity, '5']) assert.equal(kpText(v), '–');
});
