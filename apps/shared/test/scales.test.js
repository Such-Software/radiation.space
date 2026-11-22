/**
 * NOAA scale thresholds: ascending, each tied to its channel and unit, the published values, and
 * the same flare classes as the ingest job, which writes the class into the live summary.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  S,
  R,
  G,
  SCALES,
  XRAY_CLASSES,
  levelOf,
  sLevel,
  rLevel,
  gLevel,
  xrayClass,
  refLines,
  classLabels,
} from '../swpc-scales.js';
import { kpText } from '../kp.js';
import { xrayClass as ingestClass } from '../../../services/ingest/feeds.mjs';
import { loadFixture } from './fixture.js';

test('the channels the scales name are field names of our live feeds', () => {
  const fields = (name) => loadFixture(name).fields.map((f) => f.name);
  assert.ok(fields('protons-24h').includes(S.channel));
  assert.ok(fields('xrays-24h').includes(R.channel));
  assert.ok(fields('kp-7d').includes(G.channel));
});

test('levels ascend, one to five, each named and tied to a channel and unit', () => {
  for (const [key, s] of Object.entries(SCALES)) {
    assert.equal(s.scale, key);
    assert.ok(s.channel, `${key} channel`);
    assert.equal(typeof s.unit, 'string', `${key} unit`);
    assert.ok(s.quantity, `${key} quantity`);
    assert.deepEqual(
      s.levels.map((l) => l.level),
      [1, 2, 3, 4, 5],
    );
    assert.deepEqual(
      s.levels.map((l) => l.label),
      ['Minor', 'Moderate', 'Strong', 'Severe', 'Extreme'],
    );
    for (let i = 1; i < s.levels.length; i++)
      assert.ok(s.levels[i].min > s.levels[i - 1].min, `${key}${i + 1} above ${key}${i}`);
    for (const l of s.levels) assert.equal(l.name, key + l.level);
  }
  assert.deepEqual(
    [S.channel, S.unit, S.unitLong],
    ['ge10', 'pfu', 'cm⁻² s⁻¹ sr⁻¹'],
    'S is on the >=10 MeV integral proton flux',
  );
  assert.deepEqual([R.channel, R.unit], ['long', 'W m⁻²'], 'R is on the 0.1 to 0.8 nm channel');
  assert.equal(G.channel, 'kp');
  for (let i = 1; i < XRAY_CLASSES.classes.length; i++)
    assert.ok(Math.abs(XRAY_CLASSES.classes[i].min / XRAY_CLASSES.classes[i - 1].min - 10) < 1e-9);
});

test('the published thresholds', () => {
  assert.deepEqual(
    S.levels.map((l) => l.min),
    [10, 100, 1000, 1e4, 1e5],
  );
  assert.deepEqual(
    R.levels.map((l) => [l.min, l.flare]),
    [
      [1e-5, 'M1'],
      [5e-5, 'M5'],
      [1e-4, 'X1'],
      [1e-3, 'X10'],
      [2e-3, 'X20'],
    ],
  );
  // G in thirds, as SWPC names them (Kp = 5 is 5-, 5 and 5+; 9- is G4, G5 is 9o).
  assert.deepEqual(
    G.levels.map((l) => [l.min, l.kp, kpText(l.min)]),
    [
      [14 / 3, '5-', '5-'],
      [17 / 3, '6-', '6-'],
      [20 / 3, '7-', '7-'],
      [23 / 3, '8-', '8-'],
      [9, '9', '9'],
    ],
  );
  // each R floor is the flare class it names
  for (const l of R.levels) assert.equal(xrayClass(l.min), l.flare + '.0');
});

test('levels of values', () => {
  assert.equal(sLevel(0.23), 0);
  assert.equal(sLevel(10), 1);
  assert.equal(sLevel(14), 1);
  assert.equal(sLevel(2.2e4), 4);
  assert.equal(sLevel(null), 0);
  assert.equal(rLevel(2.5e-7), 0);
  assert.equal(rLevel(4.9e-5), 1);
  assert.equal(rLevel(5e-5), 2);
  assert.equal(rLevel(1.3e-3), 4);
  assert.equal(rLevel(2.8e-3), 5);
  assert.equal(gLevel(0.33), 0);
  // Every published third, as SWPC's decimal feed writes it (two decimals) and as an exact third.
  const want = { 4.33: 0, 4.67: 1, 5: 1, 5.33: 1, 5.67: 2, 6.33: 2, 6.67: 3, 7.33: 3, 7.67: 4, 8: 4 };
  for (const [kp, g] of Object.entries(want)) {
    assert.equal(gLevel(+kp), g, `Kp ${kp}`);
    assert.equal(gLevel(Math.round(kp * 3) / 3), g, `Kp ${kp} as a third`);
  }
  assert.equal(gLevel(8.67), 4, '9- is G4');
  assert.equal(gLevel(26 / 3), 4, '9- is G4');
  assert.equal(gLevel(9), 5, '9o is G5');
  assert.equal(levelOf(G, NaN), 0);
});

test('flare classes agree with the ingest job', () => {
  const values = [
    3e-9,
    1e-8,
    2.5153e-7,
    9.96e-7,
    1e-6,
    4.4e-6,
    1e-5,
    9.99e-5,
    1e-4,
    1.34e-3,
    2.8e-3,
    0,
    -1,
    null,
  ];
  for (const v of values) assert.equal(xrayClass(v), ingestClass(v), `class of ${v}`);
  assert.equal(xrayClass(2.5153e-7), 'B2.5');
  assert.equal(xrayClass(1.34e-3), 'X13.4');
});

test('reference lines carry their series', () => {
  assert.deepEqual(refLines(S, 'ge10')[0], { y: 10, label: 'S1', series: 'ge10', level: 1 });
  assert.equal(refLines(R, 'long', { from: 3 }).length, 3);
  assert.deepEqual(classLabels('long')[3], { y: 1e-5, label: 'M', series: 'long', line: false });
});
