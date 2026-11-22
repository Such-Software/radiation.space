/**
 * The shared number format. These pin the output of the two copies it replaces (the spectrum
 * explorer's `fmt` in apps/explorer/src/main.js and the probe's in apps/viz3d/src/probe.js, which
 * are the same code), so tiles and tables do not change by accident.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmt, sup } from '../format.js';

test('fmt matches the explorer and probe copies', () => {
  const cases = [
    [0, '0'],
    [NaN, '0'],
    [1e4, '1.00e4'],
    [9999, '1.00e+4'],
    [1234.5, '1.23e+3'],
    [999.5, '1.00e+3'],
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
