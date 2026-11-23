/**
 * Export: the CSV (units per column, event columns marked "not in total", every series over the
 * full range) and the composed PNG figure, checked on a recording context.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toCSV,
  unitsLine,
  unitInLabel,
  exportName,
  figureLayout,
  drawFigure,
  toPNG,
} from '../chart/export.js';
import { DEFAULT_THEME } from '../chart/render.js';
import { colorOf } from '../palette.js';
import { fluenceSpectrum, loadFixture, recordingContext } from './fixture.js';

const base = await fluenceSpectrum();
const spec = {
  ...base,
  x: { ...base.x, type: 'log', csvName: 'E' },
  y: { type: 'log' },
  caption: 'ISS orbit · φ = 600 MV · Kp 2 · AP8/AE8 MIN · 2003 Oct 28 (event fluence)',
  series: base.series.map((s) => ({ ...s, color: colorOf(s.id) })),
};

test('the spectrum CSV: header, units per column, every series on the model grid', () => {
  const csv = toCSV(spec, {
    header: [
      'radiation.space spectrum explorer v0.1.0 (abc1234), exported 2026-11-22T14:32Z',
      '# species H; E is kinetic energy in MeV',
    ],
  });
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], '# radiation.space spectrum explorer v0.1.0 (abc1234), exported 2026-11-22T14:32Z');
  assert.equal(lines[1], '# species H; E is kinetic energy in MeV');
  assert.equal(
    lines[2],
    '# units: E MeV; gcr, trapped, secondary, total cm^-2 s^-1 MeV^-1; sep cm^-2 MeV^-1 (event fluence, not in total)',
  );
  assert.equal(lines[3], 'E,gcr,sep,trapped,secondary,total');
  const E = spec.series[0].x;
  assert.equal(lines.length, 4 + E.length, 'the full grid, not the zoomed view');
  const row = lines[4 + 300].split(',');
  assert.equal(Number(row[0]), Number(E[300].toPrecision(6)));
  const total = spec.series.at(-1).y[300];
  assert.equal(row[5], total.toExponential(4));
  assert.ok(Math.abs(Number(row[5]) / total - 1) < 1e-4);
});

test('without a Total no column is marked; units come from labels when no csv unit is given', () => {
  const line = unitsLine(
    {
      units: { pfu: 'integral flux (cm⁻² s⁻¹ sr⁻¹)' },
      series: [
        { id: 'ge10', unit: 'pfu', x: [], y: [] },
        { id: 'ge100', unit: 'pfu', x: [], y: [] },
      ],
    },
    { xName: 'time', xUnit: 'UTC' },
  );
  assert.equal(line, '# units: time UTC; ge10, ge100 cm^-2 s^-1 sr^-1');
  assert.equal(unitInLabel('kinetic energy (MeV/n)'), 'MeV/n');
  assert.equal(unitInLabel('omni flux (cm⁻² s⁻¹ (MeV/n)⁻¹)'), 'cm⁻² s⁻¹ (MeV/n)⁻¹');
  assert.equal(unitInLabel('Kp'), null);
});

test('a live CSV: ISO times, the union of times when cadences differ, empty where missing', () => {
  const { t, col } = loadFixture('protons-24h');
  const live = {
    x: { type: 'time' },
    units: { pfu: 'integral flux (cm⁻² s⁻¹ sr⁻¹)' },
    series: [
      { id: 'ge10', unit: 'pfu', x: t, y: col.ge10 },
      {
        id: 'ge100',
        unit: 'pfu',
        x: t.filter((_, i) => i % 2 === 0),
        y: col.ge100.filter((_, i) => i % 2 === 0),
      },
    ],
  };
  const lines = toCSV(live).trimEnd().split('\n');
  assert.equal(lines[0], '# units: time UTC; ge10, ge100 cm^-2 s^-1 sr^-1');
  assert.equal(lines[1], 'time,ge10,ge100');
  assert.equal(lines.length, 2 + t.length);
  assert.match(lines[2], /^2026-11-\d\dT\d\d:\d\d:00Z,\d\.\d{4}e[-+]\d,\d\.\d{4}e[-+]\d$/);
  assert.match(
    lines[3],
    /^2026-11-\d\dT\d\d:\d\d:00Z,\d\.\d{4}e[-+]\d,$/,
    'the slower series is empty between its points',
  );
});

test('file names carry the slug and the UTC date', () => {
  assert.equal(
    exportName('H', 'png', Date.parse('2026-11-22T23:59:00Z')),
    'radiation-space-h-2026-11-22.png',
  );
  assert.equal(
    exportName('GOES protons', 'csv', Date.parse('2026-11-23T00:01:00Z')),
    'radiation-space-goes-protons-2026-11-23.csv',
  );
});

/** Every fillText of a recording. */
const texts = (ctx) => ctx.calls.filter((c) => c[0] === 'fillText').map((c) => c[1]);

test('the figure: background, title, caption, both unit titles, grouped legend, footer', () => {
  const ctx = recordingContext();
  const footer = 'radiation.space · v0.1.0 · 2026-11-22 UTC';
  const fig = figureLayout(ctx, spec, {}, { width: 960, footer });
  ctx.calls.length = 0;
  drawFigure(ctx, fig, spec, {});
  const first = ctx.calls.findIndex((c) => c[0] === 'fillRect');
  assert.deepEqual(ctx.calls[first].slice(1), [0, 0, fig.width, fig.height], 'the whole figure is filled');
  const fills = ctx.calls.filter((c) => c[0] === 'set' && c[1] === 'fillStyle');
  assert.equal(fills[0][2], DEFAULT_THEME.bg, 'with --chart-bg, never transparent');
  const t = texts(ctx);
  assert.ok(t.includes('Protons, differential spectrum'));
  assert.ok(t.includes(spec.caption));
  assert.ok(t.includes('omni flux (cm⁻² s⁻¹ MeV⁻¹)'), 'left unit title');
  assert.ok(t.includes('event fluence (cm⁻² MeV⁻¹)'), 'right unit title');
  assert.ok(
    t.includes('Event fluence (cm⁻² MeV⁻¹), right axis'),
    'legend group heading for the fluence series',
  );
  assert.ok(t.includes(footer));
  // legend: rate group first, Total last in it, then the heading, then SEP
  const order = [
    'GCR',
    'Trapped (AP8/AE8)',
    'Secondary',
    'Total',
    'Event fluence (cm⁻² MeV⁻¹), right axis',
    'SEP',
  ];
  const at = order.map((x) => t.lastIndexOf(x));
  for (let i = 1; i < at.length; i++) assert.ok(at[i] > at[i - 1], `${order[i]} after ${order[i - 1]}`);
  assert.ok(fig.height > 440 + 100);
});

test('hidden series stay hidden in the figure, and the zoom is kept', () => {
  const ctx = recordingContext();
  const state = { hidden: new Set(['sep']), view: { x: [1, 1000] } };
  const fig = figureLayout(ctx, spec, state, { width: 960 });
  ctx.calls.length = 0;
  drawFigure(ctx, fig, spec, state);
  const t = texts(ctx);
  assert.ok(!t.includes('SEP'));
  assert.ok(!t.includes('event fluence (cm⁻² MeV⁻¹)'));
  assert.ok(t.includes('10⁰') && t.includes('10³') && !t.includes('10⁵'), 'x from 1 to 1000 MeV');
});

test('toPNG composes at the scale asked and returns a PNG blob', async () => {
  const made = [];
  const canvas = (w, h) => {
    const ctx = recordingContext();
    const c = {
      width: w,
      height: h,
      getContext: () => ctx,
      convertToBlob: async ({ type }) => new Blob(['png'], { type }),
    };
    made.push(c);
    return c;
  };
  const blob = await toPNG(spec, {}, { scale: 2, canvas, footer: 'x' });
  assert.equal(blob.type, 'image/png');
  const c = made.at(-1);
  assert.equal(c.width, 960 * 2);
  assert.deepEqual(c.getContext().calls[0], ['setTransform', 2, 0, 0, 2, 0, 0]);
});
