/** Series: gaps, nearest point on the uneven model grid, extents, decimation that keeps spikes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { segments, nearestIndex, yExtent, xExtent, decimate, unitGroups, valid } from '../chart/series.js';
import { makeScale } from '../chart/scale.js';
import { loadFixture } from './fixture.js';
import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };

test('a line breaks at null, NaN, non-finite and floor values', () => {
  const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const y = [1, 2, null, 4, NaN, 6, Infinity, 8, 1e-15, 10];
  assert.deepEqual(segments(x, y, { yType: 'log' }), [
    [0, 1],
    [3, 3],
    [5, 5],
    [7, 9],
  ]);
  assert.deepEqual(segments(x, y, { yType: 'log', floor: 1e-12 }), [
    [0, 1],
    [3, 3],
    [5, 5],
    [7, 7],
    [9, 9],
  ]);
  assert.deepEqual(
    segments([1, 2, 3], [0, 1, 2], { yType: 'log' }),
    [[1, 2]],
    'zero has no place on a log axis',
  );
  assert.deepEqual(
    segments([1, 2, 3], [0, 1, 2], { yType: 'linear' }),
    [[0, 2]],
    'but is a value on a linear one',
  );
  assert.deepEqual(segments(Float64Array.of(1, 2), Float64Array.of(3, 4)), [[0, 1]], 'typed arrays');
  assert.deepEqual(segments([], []), []);
});

test('a time gap longer than gapMs breaks the line: real missing samples in the archive', () => {
  const { t, col } = loadFixture('protons-archive');
  const cadence = 5 * 60e3;
  const missing = [];
  for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] > cadence) missing.push(i);
  assert.ok(missing.length > 0, 'the recorded archive has at least one missing 5-minute sample');
  const runs = segments(t, col.ge10, { xType: 'time', yType: 'log', gapMs: 1.5 * cadence });
  assert.equal(runs.length, missing.length + 1, 'one break per missing sample');
  for (const i of missing)
    assert.ok(
      runs.some(([a]) => a === i),
      `a run starts after the gap at ${i}`,
    );
  // without gapMs the line is drawn straight across
  assert.equal(segments(t, col.ge10, { xType: 'time', yType: 'log' }).length, 1);
});

test('an hour removed from the 24 h fixture is a gap, not a straight line', () => {
  const { t, col } = loadFixture('protons-24h');
  const cut = t[0] + 6 * 3600e3;
  const keep = [...t.keys()].filter((i) => t[i] < cut || t[i] >= cut + 3600e3);
  const tx = keep.map((i) => t[i]);
  const ty = keep.map((i) => col.ge10[i]);
  const runs = segments(tx, ty, { xType: 'time', yType: 'log', gapMs: 10 * 60e3 });
  assert.equal(runs.length, 2);
  assert.ok(tx[runs[1][0]] - tx[runs[0][1]] > 3600e3);
});

test('nearest index on the uneven model energy grid, in log space', () => {
  const E = ORBITS.EP; // the trapped proton grid: uneven steps
  assert.ok(E.length > 10);
  for (let i = 1; i < E.length; i++) {
    const a = E[i - 1];
    const b = E[i];
    const geoMid = Math.sqrt(a * b);
    assert.equal(nearestIndex(E, geoMid * 0.999, 'log'), i - 1, `just below the log midpoint of ${a}, ${b}`);
    assert.equal(nearestIndex(E, geoMid * 1.001, 'log'), i, `just above it`);
    assert.equal(nearestIndex(E, b, 'log'), i);
  }
  assert.equal(nearestIndex(E, E[0] / 100, 'log'), 0);
  assert.equal(nearestIndex(E, E.at(-1) * 100, 'log'), E.length - 1);
  assert.equal(nearestIndex([], 1), -1);
  // linear compares linearly
  assert.equal(nearestIndex([1, 10], 5, 'linear'), 0);
  assert.equal(nearestIndex([1, 10], 5, 'log'), 1);
});

test('extents skip hidden series, invalid points, and points outside an x range', () => {
  const series = [
    { id: 'a', x: [1, 2, 3, 4], y: [5, null, 0.5, 50] },
    { id: 'b', x: [1, 2, 3, 4], y: [1e3, 2e3, 3e3, 4e3] },
  ];
  assert.deepEqual(yExtent(series, { yType: 'log' }), [0.5, 4e3]);
  assert.deepEqual(yExtent(series, { yType: 'log', hidden: new Set(['b']) }), [0.5, 50]);
  assert.deepEqual(yExtent(series, { yType: 'log', xRange: [1.5, 3], hidden: new Set(['b']) }), [0.5, 0.5]);
  assert.equal(yExtent(series, { hidden: new Set(['a', 'b']) }), null);
  assert.deepEqual(xExtent([{ id: 'a', x: [1, 2, 3], y: [null, 1, null] }], {}), [2, 2]);
  assert.equal(valid(1, 1e-13, { floor: 1e-12 }), false);
});

test('decimating the 7-day archive keeps every per-pixel min and max', () => {
  const { t, col } = loadFixture('protons-archive');
  const width = 300;
  const sx = makeScale('time', [t[0], t.at(-1)], [0, width]);
  const sy = makeScale('log', [0.1, 1], [200, 0]);
  const px = Float64Array.from(t, (v) => sx.fwd(v));
  const py = Float64Array.from(col.ge10, (v) => sy.fwd(v));
  const d = decimate(px, py);
  assert.ok(d.n < px.length, `decimated ${px.length} to ${d.n}`);
  assert.ok(d.n <= 4 * (width + 1));
  // per column: the kept points include the min and the max
  const cols = new Map();
  for (let i = 0; i < px.length; i++) {
    const c = Math.floor(px[i]);
    const m = cols.get(c) ?? { lo: Infinity, hi: -Infinity, first: i, last: i };
    m.lo = Math.min(m.lo, py[i]);
    m.hi = Math.max(m.hi, py[i]);
    m.last = i;
    cols.set(c, m);
  }
  const kept = new Map();
  for (let i = 0; i < d.n; i++) {
    const c = Math.floor(d.x[i]);
    (kept.get(c) ?? kept.set(c, []).get(c)).push(d.y[i]);
  }
  for (const [c, m] of cols) {
    const k = kept.get(c);
    assert.ok(k.includes(m.lo) && k.includes(m.hi), `column ${c}`);
    assert.equal(k[0], py[m.first], `column ${c} enters where it did`);
    assert.equal(k.at(-1), py[m.last], `column ${c} leaves where it did`);
  }
  // x stays in order
  for (let i = 1; i < d.n; i++) assert.ok(d.x[i] >= d.x[i - 1]);
});

test('unit groups: the Total group first, others after, labels from units', () => {
  const spec = {
    units: {
      rate: 'omni flux (cm⁻² s⁻¹ MeV⁻¹)',
      fluence: { label: 'event fluence (cm⁻² MeV⁻¹)', csv: 'cm^-2 MeV^-1 (event fluence)' },
    },
    series: [
      { id: 'sep', unit: 'fluence', x: [], y: [] },
      { id: 'gcr', unit: 'rate', x: [], y: [] },
      { id: 'total', unit: 'rate', role: 'total', x: [], y: [] },
    ],
  };
  const g = unitGroups(spec);
  assert.deepEqual(
    g.map((x) => [x.key, x.primary, x.series.map((s) => s.id)]),
    [
      ['rate', true, ['gcr', 'total']],
      ['fluence', false, ['sep']],
    ],
  );
  assert.equal(g[1].csv, 'cm^-2 MeV^-1 (event fluence)');
  assert.equal(
    unitGroups(spec, new Set(['sep'])).length,
    1,
    'a group whose series are all hidden is dropped',
  );
  assert.deepEqual(unitGroups({ series: [{ id: 'a' }] })[0].key, null);
});
