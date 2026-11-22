/** Scales: log, linear and time, forward and back, padding and zoom steps. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeScale, padDomain, zoomDomain, scaleDomain, toUnit } from '../chart/scale.js';

const near = (a, b, tol = 1e-9, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} vs ${b}`);

test('log scale round trip and decades evenly spaced', () => {
  const s = makeScale('log', [1e-5, 1e5], [0, 1000]);
  near(s.fwd(1e-5), 0);
  near(s.fwd(1), 500);
  near(s.fwd(1e5), 1000);
  near(s.density, 100);
  for (const v of [3e-5, 0.02, 1, 7.7, 12345, 99999]) near(s.inv(s.fwd(v)) / v, 1, 1e-12, `round trip ${v}`);
  assert.ok(Number.isNaN(s.fwd(0)), 'zero has no place on a log axis');
  assert.ok(Number.isNaN(s.fwd(-1)));
  assert.ok(Number.isNaN(toUnit('log', null)));
});

test('a y scale runs upward', () => {
  const s = makeScale('log', [1e-8, 1e4], [300, 0]);
  near(s.fwd(1e-8), 300);
  near(s.fwd(1e4), 0);
  near(s.fwd(1e-2), 150);
  near(s.inv(75), 1e1, 1e-9);
  near(s.density, 25);
});

test('linear and time scales round trip', () => {
  const s = makeScale('linear', [-10, 30], [20, 420]);
  near(s.fwd(0), 120);
  near(s.inv(s.fwd(17.3)), 17.3, 1e-12);
  const t0 = Date.parse('2026-11-21T18:30:00Z');
  const t1 = Date.parse('2026-11-22T18:30:00Z');
  const t = makeScale('time', [t0, t1], [0, 960]);
  near(t.fwd(t0 + 12 * 3600e3), 480);
  near(t.inv(240), t0 + 6 * 3600e3, 1e-3);
  near(t.density * 3600e3, 40, 1e-9, 'px per hour');
});

test('clamp keeps values in the domain', () => {
  const s = makeScale('linear', [5, 1], [0, 1]);
  assert.equal(s.clamp(0), 1);
  assert.equal(s.clamp(9), 5);
  assert.equal(s.clamp(3), 3);
});

test('padding in decades on a log axis, in a fraction of the span otherwise', () => {
  const [a, b] = padDomain('log', [1e-3, 1e2], 0.5);
  near(Math.log10(a), -3.5);
  near(Math.log10(b), 2.5);
  assert.deepEqual(padDomain('linear', [0, 10], 0.1), [-1, 11]);
  const [c, d] = padDomain('log', [5, 5], 0);
  assert.ok(c < 5 && d > 5, 'a flat series gets a drawable domain');
  assert.equal(padDomain('log', [0, 5], 0), null);
});

test('zoom from pixels, with a minimum span', () => {
  const s = makeScale('log', [1e-5, 1e5], [0, 1000]);
  const [a, b] = zoomDomain(s, 600, 500);
  near(a, 1, 1e-9);
  near(b, 10, 1e-9);
  const [c, d] = zoomDomain(s, 500, 501, 0.1);
  near(Math.log10(d) - Math.log10(c), 0.1, 1e-9);
});

test('step zoom halves the span around a point and stays inside the limit', () => {
  const [a, b] = scaleDomain('log', [1e-5, 1e5], 0.5, 1);
  near(Math.log10(a), -2.5);
  near(Math.log10(b), 2.5);
  const [c, d] = scaleDomain('log', [1e-5, 1e-1], 0.5, 1e-5);
  near(Math.log10(c), -5);
  near(Math.log10(d), -3);
  // zooming out past the limit is a reset
  assert.equal(scaleDomain('log', [1e-3, 1e3], 2, 1, [1e-5, 1e5]), null);
  const [e, f] = scaleDomain('linear', [80, 100], 2, 95, [0, 100]);
  assert.deepEqual([e, f], [60, 100], 'shifted back inside the limit');
});
