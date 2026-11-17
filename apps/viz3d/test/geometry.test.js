/**
 * The 3D explorer's own geometry and instantaneous models, checked against the Python reference
 * engine and against measurements. Reference values come from engine/spacerad (planets.py,
 * geomag.py) evaluated with the same inputs. Only modules that need no browser are loaded.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { helio, shue, SPIRAL_A, gmst, R_E_AU } from '../src/astro.js';
import * as OR from '../src/orbits.js';
import { computeDoses } from '../src/dose.js';
import * as SR from '../../../model/index.js';

const read = (rel) => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));
const TRAPPED = read('../../../data/trapped.json');
const ORBITS = read('../../../data/orbit_data.json');
const near = (value, ref, tol, what) =>
  assert.ok(Math.abs(value - ref) <= tol, `${what}: ${value} vs reference ${ref} (tolerance ${tol})`);

test('planet positions match the reference engine', () => {
  // spacerad.planets.heliocentric, AU, J2000 ecliptic
  const cases = [
    ['earth', Date.UTC(2026, 10, 14), [0.61938, 0.77167, -0.00005]],
    ['jupiter', Date.UTC(2026, 10, 14), [-3.73781, 3.78334, 0.06791]],
    ['mars', Date.UTC(2026, 10, 14), [-0.4581, 1.5405, 0.04352]],
    ['earth', Date.UTC(2003, 9, 28, 12), [0.81783, 0.56426, -0.00001]],
    ['jupiter', Date.UTC(2003, 9, 28, 12), [-4.8461, 2.35412, 0.09875]],
  ];
  for (const [planet, t, ref] of cases) {
    const p = helio(planet, t);
    ref.forEach((r, k) =>
      near(p[k], r, 2e-5, `${planet} ${'xyz'[k]} on ${new Date(t).toISOString().slice(0, 10)}`),
    );
  }
});

test('the Parker spiral winds about one radian per AU for a 400 km/s wind', () => {
  // Omega AU / V with a 25.38 day sidereal rotation
  near(SPIRAL_A, 1.0712, 0.002, 'winding, rad/AU');
});

test('the magnetopause matches the reference engine (Shue et al. 1997)', () => {
  // spacerad.geomag.magnetopause_r(theta, Dp, Bz), Earth radii
  const cases = [
    [2, 0, 0, 10.26347067866454],
    [2, 0, 90, 15.466198911794539],
    [4, -5, 0, 8.67286461202164],
    [4, -5, 90, 13.658324292056056],
    [10, 5, 60, 9.565291090483695],
  ];
  for (const [Dp, Bz, deg, ref] of cases)
    near(shue(Dp, Bz).r((deg * Math.PI) / 180), ref, 1e-9, `r(${deg} deg) at Dp ${Dp} nPa, Bz ${Bz} nT`);
  assert.ok(shue(8, 0).r0 < shue(2, 0).r0, 'higher pressure must push the magnetopause in');
  assert.ok(shue(2, -10).r0 < shue(2, 0).r0, 'southward field must erode the dayside magnetopause');
});

test('Earth orientation and scale constants', () => {
  near(
    (gmst(Date.UTC(2000, 0, 1, 12)) * 180) / Math.PI,
    280.46061837,
    1e-6,
    'sidereal time at J2000.0, degrees',
  );
  near(R_E_AU * 1e5, 4.2589, 0.001, 'Earth radius, 1e-5 AU');
});

test('the belt tables put the inner and outer belts where they are', () => {
  const peakL = (key) => TRAPPED[key].L[TRAPPED[key].jeq.indexOf(Math.max(...TRAPPED[key].jeq))];
  near(peakL('p_min_10_100'), 1.7, 0.25, 'L of the 10 to 100 MeV proton peak');
  near(peakL('e_min_0.5_2'), 4.6, 0.6, 'L of the 0.5 to 2 MeV electron peak');
});

test('reference orbits: period, ground track and magnetic shell', () => {
  const t = Date.UTC(2026, 10, 14);
  const iss = OR.ORBIT_BY_KEY['c_400_51.6'],
    geo = OR.ORBIT_BY_KEY.geo;
  near(OR.period(iss) / 60, 92.42, 0.05, 'period of a 400 km orbit, minutes');
  near(OR.stateAt(TRAPPED, geo, t, 'min').glon, -75, 0.01, 'geostationary longitude, degrees');
  near(OR.stateAt(TRAPPED, geo, t, 'min').L, 6.6, 0.4, 'dipole L at geostationary orbit');
  for (const def of OR.ORBIT_DEFS) {
    assert.ok(
      ORBITS.orbits.some((o) => o.key === def.key),
      `orbit "${def.key}" has no entry in data/orbit_data.json`,
    );
    assert.ok(OR.ORBIT_CLASSES[def.cls], `orbit "${def.key}" has no known orbit class`);
  }
});

test('a point spectrum rebuilt from the belt bands returns the band integral', () => {
  const t = Date.UTC(2026, 10, 14);
  const s = OR.stateAt(TRAPPED, OR.ORBIT_BY_KEY['c_1400_51.6'], t, 'min');
  const EP = Array.from({ length: 401 }, (_, i) => 10 * Math.pow(40, i / 400));
  const j = OR.pointEntry(TRAPPED, { ...s, L: 1.6, bb0: 1.2 }, 'min', EP, EP.slice(0, 2)).p_min;
  let integral = 0;
  for (let i = 0; i < 400; i++) integral += 0.5 * (j[i] + j[i + 1]) * (EP[i + 1] - EP[i]);
  const bands =
    OR.trappedFlux(TRAPPED, 'p_min_10_100', 1.6, 1.2) + OR.trappedFlux(TRAPPED, 'p_min_100_400', 1.6, 1.2);
  near(integral / bands, 1, 0.03, 'protons above 10 MeV, spectrum over bands');
});

test('the dose ladder is anchored to the MSL/RAD cruise measurement', () => {
  // Zeitlin et al. (2013): 1.84 +- 0.33 mSv/day and 0.332 +- 0.023 mGy/day in silicon, behind a
  // spread of shielding mostly below 10 to 20 g/cm2. Our crew value sits lower because it adds
  // 5 g/cm2 of body in front of the organ. The model is good to a factor 2 to 3; the bounds
  // below are tighter than that.
  const raw = SR.evaluate({ where: 'ip', r_AU: 1, phi: 600, dateMs: Date.UTC(2026, 10, 14) });
  const doses = computeDoses(raw, 10);
  const crew = doses.find((d) => d.id === 'crew').perDay * 1e3; // mSv/day
  const chip = doses.find((d) => d.id === 'chipin').perDay * 1e3; // mrad(Si)/day
  assert.ok(
    crew > 1.84 / 2 && crew < 1.84,
    `crew dose equivalent ${crew.toFixed(2)} mSv/day against 1.84 measured`,
  );
  assert.ok(
    Math.abs(chip / 33.2 - 1) < 0.3,
    `silicon dose ${chip.toFixed(1)} mrad/day against 33.2 measured`,
  );
  const bare = doses.find((d) => d.id === 'eva').perDay,
    inside = doses.find((d) => d.id === 'crew').perDay;
  assert.ok(bare > inside, 'a wall must lower the quiet-time dose equivalent');
});
