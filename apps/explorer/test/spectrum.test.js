// What the spectrum explorer hands the chart and writes to its tables and files, on real model
// results: unit groups in fluence mode, the app's view, the bin table and both CSVs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chartSpec,
  binTable,
  binHeader,
  binUnitNote,
  binsCSV,
  spectrumCSV,
  parseEdges,
  totalOf,
  units,
  COMP,
} from '../src/spectrum.js';
import { colorOf } from '../../shared/palette.js';
import { issQuiet, issFluence, ip1AU, SR } from './scenarios.js';

const H_EDGES = parseEdges('1e-5, 0.1, 1, 10, 30, 100, 400, 1000, 10000, 100000');

test('ISS quiet: one rate group, Total last and thin, colors from the shared palette', () => {
  const res = issQuiet();
  const spec = chartSpec(res, 'H', { edges: H_EDGES });
  const ids = spec.series.map((s) => s.id);
  assert.equal(ids.at(-1), 'total');
  assert.ok(ids.includes('gcr') && ids.includes('trapped'));
  assert.ok(spec.series.every((s) => s.unit === 'rate'));
  const tot = spec.series.at(-1);
  assert.equal(tot.role, 'total');
  assert.equal(tot.width, 1);
  for (const s of spec.series) assert.equal(s.color, colorOf(s.id));
  // the app's view: y from 1e-12 of the largest value to half a decade above it
  const ymax = Math.max(...SR.total(res, 'H'));
  assert.ok(Math.abs(spec.y.domain[1] / ymax - 10 ** 0.5) < 1e-9);
  assert.ok(Math.abs(spec.floor / ymax - 1e-12) < 1e-15);
  assert.equal(spec.x.label, 'Energy (MeV)');
  assert.deepEqual(spec.units.rate.label, 'Particles per cm² per second per MeV');
  // bands for the bin table rows
  assert.equal(spec.bands.length, H_EDGES.length - 1);
  assert.deepEqual(spec.bands[3], { id: 'b3', x0: 10, x1: 30 });
});

test('nuclei are per nucleon, with the unit in parentheses', () => {
  const u = units('Fe');
  assert.equal(u.rate.label, 'Particles per cm² per second per MeV/n');
  assert.equal(u.rate.csv, 'cm^-2 s^-1 (MeV/n)^-1');
  assert.equal(u.fluence.csv, 'cm^-2 (MeV/n)^-1 (event fluence)');
  assert.equal(chartSpec(issQuiet(), 'Fe').x.label, 'Energy per nucleon (MeV/n)');
  assert.equal(units('H').rate.csv, 'cm^-2 s^-1 MeV^-1');
});

test('event fluence: SEP and solar neutrons in their own group, outside the Total', () => {
  const res = issFluence();
  const spec = chartSpec(res, 'H', { fluence: true });
  assert.equal(spec.series.find((s) => s.id === 'sep').unit, 'fluence');
  assert.ok(spec.series.filter((s) => s.id !== 'sep').every((s) => s.unit === 'rate'));
  const tot = spec.series.find((s) => s.id === 'total').y;
  const sum = totalOf(res, 'H', true);
  const model = SR.total(res, 'H');
  const i = res.E.findIndex((e) => e >= 10);
  assert.ok(Math.abs(sum[i] - (model[i] - res.data.H.sep[i])) <= 1e-12 * model[i]);
  assert.equal(tot[i], sum[i]);
  const n = chartSpec(res, 'n', { fluence: true });
  assert.equal(n.series.find((s) => s.id === 'solar_n').unit, 'fluence');
  // in rate mode the same event is a rate and part of the Total
  const rate = chartSpec(res, 'H', { fluence: false });
  assert.ok(rate.series.every((s) => s.unit === 'rate'));
});

test('photons are drawn from 1 keV; the CSV keeps the whole grid and every component', () => {
  const res = ip1AU();
  const spec = chartSpec(res, 'gamma');
  for (const s of spec.series) assert.ok(s.x[0] >= 1e-3 && s.x.length === s.y.length);
  assert.equal(spec.x.label, 'Energy (MeV)');
  const csv = spectrumCSV(res, 'gamma', { header: ['test'] });
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], '# test');
  assert.match(lines[1], /^# species gamma; E is photon energy in MeV/);
  const cols = lines.find((l) => l.startsWith('E,')).split(',');
  // every component the model gave, in legend order, then the Total
  assert.deepEqual(cols.slice(1), [...Object.keys(COMP).filter((c) => res.data.gamma[c]), 'total']);
  assert.ok(cols.includes('solar'));
  assert.equal(lines.filter((l) => !l.startsWith('#')).length - 1, res.E.length);
});

test('spectrum CSV in fluence mode: a unit per column, the event marked outside the total', () => {
  const csv = spectrumCSV(issFluence(), 'H', { fluence: true });
  assert.match(
    csv,
    /^# units: E MeV; gcr, trapped, secondary, total cm\^-2 s\^-1 MeV\^-1; sep cm\^-2 MeV\^-1 \(event fluence, not in total\)$/m,
  );
  // every component, on the whole grid
  assert.match(csv, /^E,gcr,sep,trapped,secondary,total$/m);
});

test('fluence mode: each unit group has its own range, so the event never clips the rates', () => {
  const res = issFluence();
  const spec = chartSpec(res, 'H', { fluence: true });
  const quiet = chartSpec(res, 'H', { fluence: false });
  const rateMax = Math.max(...totalOf(res, 'H', true));
  const sepMax = Math.max(...res.data.H.sep);
  // the left axis is the rates' alone: GCR and the Total stay on the chart beside a 1e9 fluence
  assert.ok(Math.abs(spec.y.domain[1] / rateMax - 10 ** 0.5) < 1e-9);
  assert.ok(Math.abs(spec.floor / rateMax - 1e-12) < 1e-15);
  for (const id of ['gcr', 'trapped', 'secondary', 'total', 'sep'])
    assert.ok(
      spec.series.some((s) => s.id === id),
      `${id} is drawn`,
    );
  assert.ok(quiet.series.length <= spec.series.length);
  // the right axis: the same span moved by whole decades, holding the largest fluence
  const f = spec.units.fluence;
  const shift = Math.log10(f.domain[0] / spec.y.domain[0]);
  assert.ok(Math.abs(shift - Math.round(shift)) < 1e-9, 'whole decades, one grid');
  assert.ok(Math.abs(Math.log10(f.domain[1] / f.domain[0]) - 12.5) < 1e-9);
  assert.ok(f.domain[1] >= sepMax * 10 ** 0.5 && f.domain[1] < sepMax * 10 ** 1.5);
  assert.equal(f.floor, f.domain[0]);
  // in rate mode there is one group and no second range
  assert.equal(quiet.units.fluence.domain, undefined);
});

test('bin table and its CSV name the event columns as fluence', () => {
  const res = issFluence();
  const t = binTable(res, 'H', H_EDGES, { fluence: true });
  assert.deepEqual(t.comps, ['gcr', 'sep', 'trapped', 'secondary']);
  assert.equal(binHeader('sep', true), 'Solar storm, whole event (cm⁻²)');
  assert.equal(binHeader('sep', false), 'Solar storm');
  assert.equal(binHeader('total', true), 'Total (rates)');
  assert.equal(
    binUnitNote('H', t.comps, true),
    'Protons per cm² per second in each energy range. Solar storm: per cm² over the whole event',
  );
  assert.equal(binUnitNote('H', t.comps, false), 'Protons per cm² per second in each energy range');
  // Total of a bin is the rates only
  const r = t.rows[3];
  assert.ok(Math.abs(r.total - (r.gcr + r.trapped + r.secondary)) <= 1e-3 * r.total);
  const csv = binsCSV(t, { fluence: true, header: ['radiation.space spectrum explorer'] });
  const lines = csv.trim().split('\n');
  assert.deepEqual(lines.slice(0, 3), [
    '# radiation.space spectrum explorer',
    '# species H; E_lo and E_hi are kinetic energy in MeV; omnidirectional flux integrated over each bin',
    '# units: E_lo, E_hi MeV; gcr, trapped, secondary, total cm^-2 s^-1; sep cm^-2 (event fluence, not in total)',
  ]);
  // column names stay the plain ids, so scripts that read the old file keep working
  assert.equal(lines[3], 'E_lo,E_hi,gcr,sep,trapped,secondary,total');
  assert.equal(lines.length, 4 + H_EDGES.length - 1);
  assert.match(lines[4], /^1\.0000e-5,1\.0000e-1,/);
  const he = binsCSV(binTable(res, 'He', [1, 10, 100]), {});
  assert.match(he, /^# units: E_lo, E_hi MeV\/n; /m);
});
