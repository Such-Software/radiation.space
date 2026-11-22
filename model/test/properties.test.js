/**
 * Physical properties the model must keep, whatever its constants are. These catch a broken port
 * or a mangled table without pinning any single number.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as SR from '../index.js';
import { ORBITS, SHIELD, PHI, orbit } from './helpers.js';

const DATE = Date.UTC(2025, 0, 1);
const quiet = (extra) => SR.evaluate({ where: 'ip', r_AU: 1, phi: 600, dateMs: DATE, ...extra });
const iss = (extra) =>
  SR.evaluate({
    where: 'orbit',
    orbit: orbit('c_400_51.6'),
    EP: ORBITS.EP,
    EE: ORBITS.EE,
    phi: 600,
    kp: 2,
    solar: 'min',
    dateMs: DATE,
    ...extra,
  });
const above = (res, sp, lo, comp) =>
  SR.integrate(res.E, comp ? res.data[sp][comp] : SR.total(res, sp), lo, 1e5);

test('every spectrum is finite, non-negative and on the shared grid', () => {
  for (const res of [
    quiet({ sep: 'sep2003_oct28', sepMode: 'peak', flare: 'X5', solarNeutrons: '1982jun03' }),
    iss({ geoWorst: true }),
  ]) {
    assert.equal(res.E.length, 601);
    for (const [sp, comps] of Object.entries(res.data))
      for (const [c, F] of Object.entries(comps)) {
        assert.equal(F.length, res.E.length, `${sp}/${c} length`);
        assert.ok(
          F.every((v) => Number.isFinite(v) && v >= 0),
          `${sp}/${c} has a negative or non-finite value`,
        );
      }
  }
});

test('rigidity and energy are inverse functions', () => {
  for (const Z of [1, 2, 8, 26])
    for (const E of [1, 100, 1e4]) {
      const back = SR.energyFromR(SR.rigidity(E, Z), Z);
      assert.ok(Math.abs(back / E - 1) < 1e-9, `Z=${Z}, E=${E}`);
    }
});

test('stronger solar modulation lowers the GCR intensity, most at low energy', () => {
  for (const Z of [1, 2, 26, -1]) {
    const lo = SR.forceField(Z, 100, 400) / SR.forceField(Z, 100, 1000);
    const hi = SR.forceField(Z, 1e4, 400) / SR.forceField(Z, 1e4, 1000);
    assert.ok(lo > 1 && hi > 1, `Z=${Z}: intensity must fall as phi rises`);
    assert.ok(lo > hi, `Z=${Z}: modulation must be stronger at 100 MeV/n than at 10 GeV/n`);
  }
});

test('modulation weakens outward and vanishes at the heliopause', () => {
  const rs = [0.3, 1, 5, 30, 80, 121];
  for (let i = 1; i < rs.length; i++)
    assert.ok(SR.phiAtR(600, rs[i]) < SR.phiAtR(600, rs[i - 1]), `r=${rs[i]} AU`);
  assert.equal(SR.phiAtR(600, 1), 600);
  assert.equal(SR.phiAtR(600, 122), 0);
  assert.ok(
    above(quiet({ r_AU: 5 }), 'H', 10, 'gcr') > above(quiet(), 'H', 10, 'gcr'),
    'more GCR at 5 AU than at 1 AU',
  );
});

test('the geomagnetic cutoff falls with L, and storms lower it', () => {
  const Ls = [1, 1.5, 2, 3, 4.9];
  for (let i = 1; i < Ls.length; i++)
    assert.ok(SR.cutoff(Ls[i], 0, true) < SR.cutoff(Ls[i - 1], 0, true), `L=${Ls[i]}`);
  assert.ok(SR.cutoff(1, 0, true) <= 14.5 + 1e-9, 'the equatorial cutoff cannot exceed the Stormer constant');
  assert.equal(SR.cutoff(6, 0, true), 0, 'open above L = 5');
  assert.ok(SR.cutoff(6, 0, false) > 0, 'Stormer cutoff kept above L = 5 on request');
  assert.ok(SR.cutoff(3, 6, true) < SR.cutoff(3, 0, true), 'a storm must lower the cutoff');
});

test('low Earth orbit is shielded from low-energy cosmic rays', () => {
  const free = quiet(),
    leo = iss();
  assert.ok(above(leo, 'H', 10, 'gcr') < 0.5 * above(free, 'H', 10, 'gcr'), 'GCR protons above 10 MeV');
  const top = (res) => SR.integrate(res.E, res.data.H.gcr, 5e4, 1e5);
  assert.ok(top(leo) > 0.5 * top(free), 'above 50 GeV only the shadow of the Earth is left');
});

test('integrals are additive across adjacent bins', () => {
  const res = quiet(),
    F = SR.total(res, 'H');
  const whole = SR.integrate(res.E, F, 1, 1000);
  const parts =
    SR.integrate(res.E, F, 1, 10) + SR.integrate(res.E, F, 10, 100) + SR.integrate(res.E, F, 100, 1000);
  assert.ok(Math.abs(parts / whole - 1) < 1e-3, `sum of parts ${parts} vs whole ${whole}`);
  assert.equal(SR.integrate(res.E, F, 10, 10), 0);
});

test('a species total is the sum of its components', () => {
  const res = iss(),
    t = SR.total(res, 'e-');
  const i = 400;
  const sum = Object.values(res.data['e-']).reduce((a, F) => a + F[i], 0);
  assert.ok(Math.abs(t[i] - sum) <= 1e-12 * Math.abs(sum));
});

test('the Jovian connection factor averages to one over longitude', () => {
  let mean = 0;
  const n = 360;
  for (let k = 0; k < n; k++) mean += SR.jovConn(DATE, 1, k) / n;
  assert.ok(Math.abs(mean - 1) < 1e-3, `mean ${mean}`);
  const lon = SR.helioLon('jupiter', DATE);
  assert.ok(lon >= 0 && lon < 360);
});

test('solar neutrons decay in flight: fewer survive to greater distance, and slow ones least', () => {
  const at = (E, r) => SR.solarNeutron(E, '1982jun03', r, 'fluence') * r * r;
  assert.ok(at(100, 1) < at(100, 0.5), 'fluence times r^2 must fall with distance');
  assert.ok(
    at(10, 1) / at(10, 0.5) < at(1000, 1) / at(1000, 0.5),
    '10 MeV neutrons are lost faster than 1 GeV ones',
  );
});

test('a thicker wall stops more of a solar particle event', () => {
  const storm = quiet({ sep: 'sep2003_oct28', sepMode: 'peak' });
  let last = above(storm, 'H', 10, 'sep');
  for (const t of SHIELD.thicknesses) {
    const now = above(SR.shield(storm, t, SHIELD), 'H', 10, 'sep');
    assert.ok(now < last, `${t} g/cm2: ${now} must be below ${last}`);
    last = now;
  }
});

test('dose is positive, its parts add up, and the mean quality factor is at least one', () => {
  for (const t of SHIELD.thicknesses) {
    const d = SR.dose(SR.shield(quiet(), t, SHIELD), SHIELD, [], false);
    assert.ok(d.mGy_day > 0 && d.mSv_day > 0, `${t} g/cm2`);
    assert.ok(d.Q >= 1, `${t} g/cm2: Q = ${d.Q}`);
    assert.ok(Math.abs(d.charged_mGy_day + d.neutral_mGy_day - d.mGy_day) < 1e-9 * d.mGy_day);
    const bySpecies = Object.values(d.by).reduce((a, x) => a + x.mGy_day, 0);
    assert.ok(Math.abs(bySpecies / d.mGy_day - 1) < 1e-6, 'per-species doses must sum to the total');
  }
});

test('the scenario flags name the caveats that apply', () => {
  assert.ok(
    quiet({ r_AU: 0.2 }).flags.some((f) => f.includes('0.3 AU')),
    'inside 0.3 AU',
  );
  assert.ok(
    quiet({ r_AU: 10 }).flags.some((f) => f.includes('5 AU')),
    'beyond 5 AU',
  );
  assert.ok(
    quiet({ sep: 'sep1989_sep29', sepMode: 'peak' }).flags.some((f) => f.includes('peak')),
    'event without a peak',
  );
});

test('the ISS interior sectors keep the published shielding distribution', () => {
  const s = SR.sectors(SR.ISS_INTERIOR);
  assert.ok(Math.abs(s.reduce((a, x) => a + x.w, 0) - 1) < 1e-12, 'sector weights sum to 1');
  const below = (t) => s.filter((x) => x.t < t).reduce((a, x) => a + x.w, 0);
  assert.ok(Math.abs(below(10) - 0.1) < 1e-9, '10 % of directions below 10 g/cm2');
  assert.ok(Math.abs(below(55) - 0.5) < 1e-9, 'median at 55 g/cm2');
  assert.ok(Math.abs(below(100) - 0.9) < 1e-9, '90 % below 100 g/cm2');
});

test('the solar wind thins with distance and ends at the termination shock', () => {
  const sw = (r) => {
    const res = quiet({ r_AU: r });
    return SR.integrate(res.E, res.data.H.solar_wind || new Float64Array(res.E.length), 1e-6, 1);
  };
  assert.ok(sw(1) > sw(5) && sw(5) > sw(50) && sw(50) > 0, 'falls with distance inside the shock');
  assert.equal(sw(SR.TERMINATION_SHOCK), 0, 'none at the shock');
  assert.equal(sw(172), 0, 'none in interstellar space');
  const far = quiet({ r_AU: 172 });
  assert.ok(
    far.flags.some((f) => /termination shock/.test(f)),
    'the omission is flagged',
  );
});

test('the phi table is one value per month, and phi for a date stays inside it or holds the newest month', () => {
  const [y0, m0] = PHI.first.split('-').map(Number),
    [y1, m1] = PHI.last.split('-').map(Number);
  assert.equal(PHI.mv.length, y1 * 12 + m1 - (y0 * 12 + m0) + 1, 'months from first to last');
  assert.ok(
    PHI.mv.every((v) => v > 200 && v < 2000),
    'every month is a plausible phi in MV',
  );
  const lo = Math.min(...PHI.mv),
    hi = Math.max(...PHI.mv);
  for (let y = y0 + 1; y <= y1; y += 3) {
    const p = SR.phiForDate(Date.UTC(y, 5, 1), PHI);
    assert.ok(p.phi >= lo && p.phi <= hi && p.ageDays === 0, `${y}: interpolated inside the table`);
    assert.equal(p.month, `${y}-06`);
  }
  const later = SR.phiForDate(Date.UTC(y1 + 1, m1 - 1, 1), PHI);
  assert.equal(later.phi, PHI.mv.at(-1), 'past the end the newest value is held');
  assert.equal(later.month, PHI.last);
  assert.equal(
    later.ageDays,
    (Date.UTC(y1 + 1, m1 - 1, 1) - Date.UTC(y1, m1, 1)) / 864e5,
    'age counts from the end of the newest month',
  );
  assert.throws(() => SR.phiForDate(Date.UTC(y0 - 1, 0, 1), PHI), RangeError);
});

test('a measured SEP spectrum in rate mode carries its integral intensity, scales inward and is flagged', () => {
  const band = { kind: 'band', band: [7.235e4, 1.572, 7.242, 0.1157] },
    table = {
      kind: 'table',
      table: [
        [5, 1.184e6],
        [10, 5.265e5],
        [30, 8.897e4],
        [100, 5768],
        [500, 12.22],
      ],
    };
  for (const sep of [band, table]) {
    const res = quiet({ sep, sepMode: 'rate' });
    const ratio = above(res, 'H', 10, 'sep') / SR.sepIntegral(sep, 10);
    assert.ok(Math.abs(ratio - 1) < 0.02, `${sep.kind}: model ${ratio.toFixed(3)} of J(>10 MeV)`);
    assert.ok(
      res.flags.some((f) => /Measured SEP spectrum/.test(f)),
      'the heavy-ion assumption is flagged',
    );
    const inner = above(quiet({ sep, sepMode: 'rate', r_AU: 0.5 }), 'H', 10, 'sep');
    assert.ok(
      Math.abs(inner / above(res, 'H', 10, 'sep') / Math.pow(0.5, -2.7) - 1) < 1e-9,
      'r^-2.7 inside 1 AU',
    );
  }
  assert.ok(Math.abs(SR.sepIntegral(table, 100) / 5768 - 1) < 1e-12, 'a table passes through its points');
  assert.ok(SR.sepIntegral(table, 700) < 12.22, 'and falls beyond the last one');
  assert.throws(() => quiet({ sep: band, sepMode: 'peak' }), /rate/);
  assert.throws(() => quiet({ sep: 'sep2003_oct28', sepMode: 'rate' }), /rate/);
  assert.throws(
    () => quiet({ sep: { kind: 'band', band: [1, 2, 1, 0.1] }, sepMode: 'rate' }),
    /SEP spectrum/,
  );
});
