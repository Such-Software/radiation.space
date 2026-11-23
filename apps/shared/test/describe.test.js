/** The text alternative: the structural sentence and the sampled data table. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { describe, dataTable, valueAt, samplePoints } from '../chart/describe.js';
import { fluenceSpectrum, loadFixture } from './fixture.js';
import { xExtent } from '../chart/series.js';
import { fmt } from '../format.js';

const spec = await fluenceSpectrum();
const axes = {
  x: { type: 'log', label: spec.x.label, domain: spec.x.domain },
  y: { type: 'log', domain: [1e-8, 1e10] },
};

test('a spectrum in fluence mode names both unit groups', () => {
  const text = describe(spec, { axes });
  assert.equal(
    text,
    'Protons, differential spectrum. Kinetic energy (MeV) from 10⁻⁷ to 10⁵, log scale; omni flux ' +
      '(cm⁻² s⁻¹ MeV⁻¹) from 10⁻⁸ to 10¹⁰, log scale. Lines in omni flux (cm⁻² s⁻¹ MeV⁻¹): GCR, ' +
      'Trapped (AP8/AE8), Secondary and Total. Line in event fluence (cm⁻² MeV⁻¹): SEP.',
  );
  // the event's own range, when the chart gives it a right axis
  const y2 = { type: 'log', label: 'event fluence (cm⁻² MeV⁻¹)', domain: [1e-2, 1e10] };
  assert.match(
    describe(spec, { axes: { ...axes, y2 } }),
    /log scale; on the right axis, event fluence \(cm⁻² MeV⁻¹\) from 0\.01 to 10¹⁰, log scale\./,
  );
});

test('hidden series are named as hidden and their group drops out', () => {
  const text = describe(
    { ...spec, summary: 'Total above 10 MeV 2.1 cm⁻² s⁻¹.' },
    { axes, hidden: new Set(['sep', 'secondary']) },
  );
  assert.match(text, /Lines in omni flux \(cm⁻² s⁻¹ MeV⁻¹\): GCR, Trapped \(AP8\/AE8\) and Total\./);
  assert.doesNotMatch(text, /Line in event fluence/);
  assert.match(text, /Hidden: SEP and Secondary\./);
  assert.ok(text.endsWith('Total above 10 MeV 2.1 cm⁻² s⁻¹.'), 'the app summary comes last');
});

test('an empty chart says so', () => {
  const text = describe({ title: 'Iron', series: [], empty: 'None at this location' }, {});
  assert.equal(text, 'Iron. None at this location.');
});

test('a live chart: time axis, reference lines tied to a visible series', () => {
  const { t, col } = loadFixture('protons-24h');
  const live = {
    title: 'GOES protons',
    y: { label: 'integral flux (pfu)' },
    series: [
      { id: 'ge10', label: '≥10 MeV', x: t, y: col.ge10 },
      { id: 'ge100', label: '≥100 MeV', x: t, y: col.ge100 },
    ],
    refLines: [
      { y: 10, label: 'S1', series: 'ge10' },
      { y: 100, label: 'S2', series: 'ge10' },
    ],
  };
  const ax = {
    x: { type: 'time', domain: [t[0], t.at(-1)] },
    y: { type: 'log', label: 'integral flux (pfu)', domain: [0.1, 1e3] },
  };
  const text = describe(live, { axes: ax });
  assert.match(
    text,
    /^GOES protons\. Time from 2026-11-\d\d \d\d:\d\d UTC to 2026-11-\d\d \d\d:\d\d UTC; integral flux/,
  );
  assert.match(text, /Lines: ≥10 MeV and ≥100 MeV\. Reference lines: S1 at 10\.0 and S2 at 100\./);
  assert.doesNotMatch(describe(live, { axes: ax, hidden: new Set(['ge10']) }), /Reference lines/);
});

test('the data table samples 1, 2 and 5 per decade with every series and its unit', () => {
  const tab = dataTable(spec, { xType: 'log', yType: 'log' });
  assert.deepEqual(
    tab.head.map((h) => h.id),
    ['x', 'gcr', 'sep', 'trapped', 'secondary', 'total'],
  );
  assert.equal(tab.head[2].unit, 'event fluence (cm⁻² MeV⁻¹)');
  assert.equal(tab.head[1].unit, 'omni flux (cm⁻² s⁻¹ MeV⁻¹)');
  // from the lowest energy where any series is above the floor to the top of the grid; the model's
  // numbers are not pinned here (they belong to the model's own tests)
  const [lo, hi] = xExtent(spec.series, { xType: 'log', yType: 'log', floor: spec.floor });
  assert.equal(tab.rows.length, samplePoints('log', [lo, hi]).length);
  assert.equal(tab.rows.at(-1)[0], '10⁵');
  for (const r of tab.rows) assert.equal(r.length, 6);
  const total = spec.series.at(-1);
  const at = tab.rows.findIndex((r) => r[0] === '10');
  assert.equal(tab.rows[at][5], fmt(valueAt(total, 10, { xType: 'log', yType: 'log' })));
  // a grid point is read exactly, not interpolated
  const E = spec.series[0].x;
  const i = E.findIndex((e) => Math.abs(e / 10 - 1) < 1e-9);
  if (i >= 0)
    assert.equal(valueAt(spec.series.at(-1), 10, { xType: 'log', yType: 'log' }), spec.series.at(-1).y[i]);
});

test('values between grid points interpolate in log-log, and held marks hold', () => {
  const s = { x: [1, 100], y: [1e4, 1] };
  assert.ok(Math.abs(valueAt(s, 10, { xType: 'log', yType: 'log' }) - 100) < 1e-9);
  assert.equal(valueAt(s, 1000, { xType: 'log', yType: 'log' }), null);
  const kp = { mark: 'bars', x: [0, 3, 6], y: [1, 2, 5] };
  assert.equal(valueAt(kp, 4), 2);
  assert.equal(valueAt(kp, 7, { gapMs: 3 }), 5);
  assert.equal(valueAt(kp, 9.5, { gapMs: 3 }), null);
  assert.deepEqual(samplePoints('log', [0.3, 30]), [0.5, 1, 2, 5, 10, 20]);
  const H = 3600e3;
  assert.deepEqual(samplePoints('time', [0.5 * H, 3 * H]), [H, 2 * H, 3 * H]);
});

test('the hourly table of the 24 h fixture', () => {
  const { t, col } = loadFixture('protons-24h');
  const tab = dataTable(
    { series: [{ id: 'ge10', label: '≥10 MeV', x: t, y: col.ge10 }], gapMs: 10 * 60e3 },
    { xType: 'time', yType: 'log' },
  );
  assert.ok(tab.rows.length >= 23 && tab.rows.length <= 25);
  assert.match(tab.rows[0][0], /^2026-11-\d\d \d\d:00 UTC$/);
  for (const r of tab.rows) assert.match(r[1], /^\d\.\d\d\d?|^0\.\d+/);
});
