/**
 * Parity with the Python reference engine.
 *
 * The reference values in fixtures/python_reference.json are produced by
 * engine/scripts/build_parity_fixture.py from identical inputs. The scenarios below must stay in
 * step with the `cases` recorded in that file.
 *
 * Tolerances: 5 % in free space. Trapped particles carry the interpolation of the precomputed
 * orbit tables; shielded cases carry the 0.06 dex quantization of the packed response matrices,
 * so they get 3 %. Doses inside a habitat fold the same matrices sector by sector (Python
 * spacerad.habitat, model/src/targets.js), so they get 3 % too.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as SR from '../index.js';
import { ORBITS, SHIELD, MOON, PHI, orbit, fixture } from './helpers.js';

const REF = fixture('python_reference.json');
const DATE = Date.UTC(2025, 0, 1);
const onOrbit = (key, extra) =>
  SR.evaluate({
    where: 'orbit',
    orbit: orbit(key),
    EP: ORBITS.EP,
    EE: ORBITS.EE,
    kp: 2,
    openL5: true,
    dateMs: DATE,
    ...extra,
  });
const quiet1AU = () => SR.evaluate({ where: 'ip', r_AU: 1.0, phi: 450, dateMs: DATE });
const T2003 = Date.UTC(2003, 9, 29, 6, 15),
  T1989 = Date.UTC(1989, 9, 20, 16, 5);
const spectrum = (key) => {
  assert.ok(REF.spectra?.[key], `measured spectrum "${key}" is missing from the fixture`);
  return REF.spectra[key].spec;
};
const measured1989 = (key, r_AU) =>
  SR.evaluate({
    where: 'ip',
    r_AU,
    phi: SR.phiForDate(T1989, PHI).phi,
    sep: spectrum(key),
    sepMode: 'rate',
    dateMs: T1989,
  });

const CASES = {
  r1: () => onOrbit('c_400_51.6', { phi: 600, solar: 'min', sep: 'sep2003_oct28', sepMode: 'peak' }),
  r2: () =>
    SR.evaluate({
      where: 'ip',
      r_AU: 1.5,
      phi: 600,
      sep: 'sep2003_oct28',
      sepMode: 'peak',
      flare: 'X1',
      dateMs: DATE,
    }),
  r3: () => SR.evaluate({ where: 'ip', r_AU: 5.2, phi: 480, dateMs: DATE }),
  r4: () => onOrbit('c_600_65', { phi: 480, solar: 'min' }),
  r5: () =>
    SR.evaluate({
      where: 'ip',
      r_AU: 1.0,
      phi: 450,
      flare: 'X5',
      solarNeutrons: '1982jun03',
      sepMode: 'peak',
      dateMs: DATE,
    }),
  r6: () => SR.shield(quiet1AU(), 10, SHIELD),
  r7: () => SR.shield(quiet1AU(), 1, SHIELD),
  r8: () => SR.shield(quiet1AU(), 30, SHIELD),
  r9: () => {
    const dateMs = Date.UTC(2009, 8, 15);
    return SR.evaluate({ where: 'ip', r_AU: 1.0, phi: SR.phiForDate(dateMs, PHI).phi, dateMs });
  },
  r10: () =>
    onOrbit('c_400_51.6', {
      phi: SR.phiForDate(T2003, PHI).phi,
      kp: 9,
      solar: 'min',
      sep: spectrum('2003-10-29T06:15'),
      sepMode: 'rate',
    }),
  r11: () => measured1989('1989-10-20T16:05', 1.0),
  r12: () => SR.shield(measured1989('1989-10-20T16:05 table', 0.72), 10, SHIELD),
  r13: () => quiet1AU(),
  r14: () => onOrbit('c_400_51.6', { phi: 600, solar: 'min' }),
  r15: () => SR.shield(quiet1AU(), 60, SHIELD),
  r16: () => SR.shield(quiet1AU(), 100, SHIELD),
  r17: () => onOrbit('gto', { phi: 1000, kp: 4, solar: 'max' }),
  r18: () =>
    SR.evaluate({ where: 'ip', r_AU: 1.0, phi: 900, sep: 'sep1989_sep29', sepMode: 'fluence', dateMs: DATE }),
  r19: () => SR.moonSurface(quiet1AU(), MOON),
  r20: () => SR.moonSurface(run('r18'), MOON),
  r21: () => SR.shield(run('r19'), 10, SHIELD),
  r22: () => SR.shield(ionsOnly(quiet1AU()), 170, MOON.under),
};
/** What the ground transports: nuclei, without the solar wind (spacerad.moon.ions). */
function ionsOnly(res) {
  const data = {};
  for (const sp of Object.keys(res.data))
    if (!['e-', 'e+', 'gamma', 'n'].includes(sp)) {
      data[sp] = { ...res.data[sp] };
      delete data[sp].solar_wind;
    }
  return { ...res, data };
}
const SHIELDED = new Set(['r6', 'r7', 'r8', 'r12', 'r15', 'r16', 'r19', 'r20', 'r21', 'r22']);
const cache = {};
const run = (id) => {
  assert.ok(CASES[id], `fixture case "${id}" has no scenario in this test; add it to CASES`);
  return (cache[id] ??= CASES[id]());
};
const within = (value, ref, tol, what) =>
  assert.ok(
    Math.abs(value / ref - 1) < tol,
    `${what}: model ${value.toPrecision(4)} vs Python ${ref.toPrecision(4)} (${((value / ref - 1) * 100).toFixed(1)} %, limit ${tol * 100} %)`,
  );

test('the fixture records its generator and engine version', () => {
  assert.equal(REF.meta.generator, 'engine/scripts/build_parity_fixture.py');
  assert.ok(REF.meta.engine_version, 'engine_version missing');
  assert.ok(REF.integrals.length > 0, 'no integrals in the fixture');
});

for (const c of REF.integrals) {
  test(`integral flux: ${c.name}`, () => {
    const res = run(c.case);
    const F = c.component ? res.data[c.species]?.[c.component] : SR.total(res, c.species);
    assert.ok(F, `${c.species}/${c.component} is missing from the model result`);
    const value = SR.integrate(res.E, F, c.lo, c.hi);
    within(value, c.value, SHIELDED.has(c.case) ? 0.03 : 0.05, c.name);
  });
}

for (const p of REF.phi) {
  test(`phi for a date: ${p.when}`, () => {
    const got = SR.phiForDate(Date.parse(p.when), PHI);
    assert.equal(got.month, p.month);
    assert.ok(Math.abs(got.ageDays - p.age_days) < 1e-6, `age ${got.ageDays} vs Python ${p.age_days}`);
    within(got.phi, p.phi, 1e-9, `phi on ${p.when}`);
  });
}

for (const d of REF.dose) {
  test(`dose: ${d.name}`, () => {
    const got = SR.dose(run(d.case), SHIELD, ['sep', 'solar_n'], false);
    within(got.mGy_day, d.mGy_day, 0.03, `${d.name} absorbed dose`);
    within(got.mSv_day, d.mSv_day, 0.03, `${d.name} dose equivalent`);
  });
}

test('habitat sectors: the same depth distribution and sectors in both engines', () => {
  const ref = REF.habitats?.[SR.ISS_INTERIOR.id];
  assert.ok(ref, 'the ISS interior is missing from the fixture');
  assert.deepEqual(SR.ISS_INTERIOR.points, ref.points);
  const S = SR.sectors(SR.ISS_INTERIOR);
  assert.equal(S.length, ref.sectors.length);
  S.forEach(({ t, w }, i) => {
    within(t, ref.sectors[i][0], 1e-12, `sector ${i} depth`);
    within(w, ref.sectors[i][1], 1e-12, `sector ${i} weight`);
  });
});

for (const h of REF.habitat ?? []) {
  test(`habitat dose: ${h.name}`, () => {
    const by = SR.doseBehind(run(h.case), h.habitat, SHIELD, h.extra),
      tol = 0.03;
    const sum = (k) => Object.values(by).reduce((a, d) => a + d[k], 0);
    within(sum('mGy_day'), h.mGy_day, tol, `${h.name} absorbed dose`);
    within(sum('mSv_day'), h.mSv_day, tol, `${h.name} dose equivalent`);
  });
}

// Planet positions: the same Standish & Williams elements on both sides, so they agree to rounding.
for (const p of REF.positions) {
  test(`position: ${p.planet} on ${p.date}`, () => {
    const got = SR.helioXYZ(p.planet, Date.parse(`${p.date}T00:00:00Z`));
    const miss = Math.hypot(...got.map((v, k) => v - p.xyz_AU[k]));
    assert.ok(miss < 1e-9, `${p.planet} ${p.date}: ${miss.toExponential(2)} AU from the Python position`);
  });
}
