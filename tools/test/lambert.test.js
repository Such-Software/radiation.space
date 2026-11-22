/** Earth to Mars transfers: the Lambert solver, the conic elements and the window search. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { keplerXYZ, PLANET_EL } from '../../model/src/planets.js';
import {
  MU_SUN,
  lambert,
  elementsFromState,
  departureDv,
  transfer,
  transitsOn,
  searchWindow,
} from '../lib/lambert.mjs';

const near = (got, want, tol, what) =>
  assert.ok(Math.abs(got / want - 1) < tol, `${what}: ${got} against ${want}`);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

test('the Hohmann limit: circular, coplanar Earth to Mars takes 258.9 days', () => {
  const r1 = 1,
    r2 = PLANET_EL.mars[0][0],
    a = (r1 + r2) / 2;
  const T = Math.PI * Math.sqrt((a * a * a) / MU_SUN);
  assert.ok(Math.abs(T - 258.9) < 0.05, `Hohmann time ${T.toFixed(2)} d`);
  // Just short of 180 degrees, where the plane is still defined
  const th = Math.PI * (1 - 1e-6);
  const sol = lambert([r1, 0, 0], [r2 * Math.cos(th), r2 * Math.sin(th), 0], T);
  near(Math.hypot(...sol.v1), Math.sqrt(MU_SUN * (2 / r1 - 1 / a)), 1e-4, 'perihelion speed');
  near(Math.hypot(...sol.v2), Math.sqrt(MU_SUN * (2 / r2 - 1 / a)), 1e-4, 'aphelion speed');
});

test('a Lambert arc, propagated from its elements, lands where it was aimed', () => {
  const r1 = [0.9, 0.3, 0.01],
    r2 = [-1.1, 1.0, 0.04],
    tof = 210;
  const { v1 } = lambert(r1, r2, tof);
  const el = elementsFromState(r1, v1);
  const n = Math.sqrt(MU_SUN / el.a ** 3); // rad/day
  const lp = el.node + el.peri;
  const at = (t) => keplerXYZ([el.a, el.e, el.i, lp + el.M, lp, el.node], n * t);
  const miss = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  assert.ok(miss(at(0), r1) < 1e-9, 'start');
  assert.ok(miss(at(tof), r2) < 1e-8, `end, ${miss(at(tof), r2)} AU off`);
});

test('the departure burn from a 400 km parking orbit', () => {
  // v_inf 3 km/s: sqrt(9 + 2 GM/r) - sqrt(GM/r) with r = 6778.1 km
  near(departureDv(3), 3.5827, 1e-3, 'delta-v for 3 km/s');
  const vc = Math.sqrt(3.986004e5 / 6778.1);
  near(departureDv(0), (Math.SQRT2 - 1) * vc, 1e-12, 'escape alone, (sqrt 2 - 1) times circular speed');
});

test("MSL's launch on 26 November 2011 is inside the 2011 window", () => {
  const w = searchWindow(Date.UTC(2011, 10, 15), { span: 60 });
  const msl = Date.UTC(2011, 10, 26);
  assert.ok(w.open <= msl && msl <= w.close, `window ${iso(w.open)} to ${iso(w.close)}`);
  // MSL arrived on 6 August 2012 after 254 days; our cheapest cruises bracket it
  assert.ok(w.std.tof < 254 && w.eco.tof > 254, `std ${w.std.tof} d, eco ${w.eco.tof} d`);
});

test('the 2026 window is open on 22 November 2026', () => {
  const w = searchWindow(Date.UTC(2026, 10, 10), { span: 60 });
  const today = Date.UTC(2026, 10, 22);
  assert.ok(w.open <= today && today <= w.close, `window ${iso(w.open)} to ${iso(w.close)}`);
  const t = transitsOn(today);
  assert.ok(t.fast.tof <= 150 && t.std.tof <= t.eco.tof && t.eco.tof <= 360, 'transit order');
  assert.ok(t.eco.c3 <= t.std.c3 && t.std.c3 <= t.fast.c3, 'faster costs more');
});

test('a transfer reports consistent speeds', () => {
  const x = transfer(Date.UTC(2003, 5, 7), 202);
  near(x.c3, x.vinfDep ** 2, 1e-12, 'C3');
  near(x.dv, departureDv(x.vinfDep), 1e-12, 'delta-v');
  assert.equal(x.arrMs - x.depMs, 202 * 86400000);
});
