/**
 * The shared number format. It replaces two identical copies (the spectrum explorer's `fmt` in
 * apps/explorer/src/main.js and the probe's in apps/viz3d/src/probe.js). Two outputs differ from
 * those copies on purpose: 999.5 to 9999 print without the "+" ("1.23e3", not "1.23e+3"), like
 * every other exponent, and a missing value prints "–" instead of "0".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmt, sup } from '../format.js';

test('fmt prints three significant figures, exponents without a plus', () => {
  const cases = [
    [0, '0'],
    [NaN, '–'],
    [Infinity, '–'],
    [null, '–'],
    [undefined, '–'],
    [1e4, '1.00e4'],
    [9999, '1.00e4'],
    [1234.5, '1.23e3'],
    [999.5, '1.00e3'],
    [999.4, '999'],
    [123.456, '123'],
    [0.01, '0.0100'],
    [0.00999, '9.99e-3'],
    [-5e5, '-5.00e5'],
    [4.1e-13, '4.10e-13'],
  ];
  for (const [v, want] of cases) assert.equal(fmt(v), want, `fmt(${v})`);
});

test('sup writes integer exponents in superscripts', () => {
  assert.equal(sup(0), '⁰');
  assert.equal(sup(5), '⁵');
  assert.equal(sup(-12), '⁻¹²');
  assert.equal('10' + sup(-3), '10⁻³');
});
