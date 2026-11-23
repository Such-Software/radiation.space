import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLines,
  parseChunk,
  fromRows,
  indexAt,
  indexFrom,
  valuesAt,
  rowsOf,
  join,
  decimate,
  gapsOf,
} from '../series/chunks.js';
import { parseRows } from '../../../services/ingest/store.mjs';
import { rollup, TIERS } from '../../../services/ingest/rollup.mjs';

const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const T0 = Date.parse('2026-11-20T00:00:00Z');

test('a file still being appended to: complete lines only, bad lines counted, as the server reads it', () => {
  const text =
    '["2026-11-20T00:00:00Z",1]\nnot json\n{"x":1}\n\n["2026-11-20T00:01:00Z",2]\n["2026-11-20T00:02';
  const ours = parseLines(text);
  assert.deepEqual(ours.rows, parseRows(text).rows);
  assert.equal(ours.bad, 2);
  assert.equal(ours.rows.length, 2);
  assert.deepEqual(parseLines('["2026-11-20T00:00:00Z",1]'), { rows: [], bad: 0 });
  assert.deepEqual(parseLines(''), { rows: [], bad: 0 });
  // A row whose time does not parse is not a row.
  assert.equal(parseLines('["yesterday",1]\n').bad, 1);
});

test('rows become sorted columns, null as NaN, text kept as text', () => {
  const c = fromRows(
    [
      ['2026-11-20T00:02:00Z', 3, 'b'],
      ['2026-11-20T00:00:00Z', null, 'a'],
      ['2026-11-20T00:01:00Z', 2, null],
    ],
    2,
  );
  assert.deepEqual([...c.t], [T0, T0 + 60e3, T0 + 120e3]);
  assert.ok(c.cols[0] instanceof Float64Array);
  assert.ok(Number.isNaN(c.cols[0][0]));
  assert.deepEqual(c.cols[1], ['a', null, 'b']);
  assert.deepEqual(valuesAt(c, 0, ['v', 's']), { v: null, s: 'a' });
  assert.deepEqual(rowsOf(c, T0 + 30e3), [
    ['2026-11-20T00:01:00Z', 2, null],
    ['2026-11-20T00:02:00Z', 3, 'b'],
  ]);
  assert.ok(c.bytes > 0);
});

test('a rollup file reads back as the ingest job wrote it: last as the columns, min and max beside', () => {
  const rows = Array.from({ length: 180 }, (_, i) => [iso(T0 + i * 60e3), i === 70 ? 900 : 400 + i, 5]);
  const hourly = rollup(rows, 2, TIERS['1h']);
  const c = parseChunk(hourly.map((r) => JSON.stringify(r)).join('\n') + '\n', 2, { tier: '1h' });
  assert.equal(c.n, 3);
  assert.deepEqual([...c.t], [T0, T0 + 3600e3, T0 + 7200e3]);
  assert.equal(c.max[0][1], 900, 'the spike is the second hour maximum');
  assert.equal(c.min[0][0], 400);
  assert.equal(c.cols[0][0], 459, 'last of the first hour');
  assert.deepEqual([...c.count], [60, 60, 60]);
});

test('binary search finds the last row at or before a time and the first at or after', () => {
  const t = Float64Array.from([10, 20, 20, 30]);
  assert.equal(indexAt(t, 5), -1);
  assert.equal(indexAt(t, 10), 0);
  assert.equal(indexAt(t, 25), 2);
  assert.equal(indexAt(t, 99), 3);
  assert.equal(indexFrom(t, 20), 1);
  assert.equal(indexFrom(t, 31), 4);
});

test('decimation keeps every spike and dip in time order, on one time axis, within maxPoints', () => {
  const n = 4320;
  const rows = Array.from({ length: n }, (_, i) => [
    iso(T0 + i * 60e3),
    i === 1234 ? 999 : i === 3000 ? -50 : Math.sin(i / 50),
    i % 7,
  ]);
  const c = fromRows(rows, 2);
  const j = join([{ chunk: c, i0: 0, i1: c.n }], 2);
  const d = decimate(j, T0, T0 + n * 60e3, 500);
  assert.ok(d.decimated);
  assert.ok(d.t.length <= 500);
  for (let i = 1; i < d.t.length; i++) assert.ok(d.t[i] >= d.t[i - 1]);
  assert.equal(Math.max(...d.cols[0]), 999);
  assert.equal(Math.min(...d.cols[0]), -50);
  // The spike sits at a time of its bucket, never moved into an empty one.
  const k = d.cols[0].indexOf(999);
  assert.ok(Math.abs(d.t[k] - (T0 + 1234 * 60e3)) <= (n * 60e3) / 250);
  // Few rows: returned as they are.
  assert.equal(decimate(j, T0, T0 + n * 60e3, 10000).t, j.t);
});

test('rollup rows draw as their min and max, so an hour spike survives a year chart', () => {
  const rows = Array.from({ length: 48 }, (_, i) => [
    iso(T0 + i * 3600e3),
    60,
    1,
    i === 30 ? 50 : 2,
    1.5,
    1.2,
  ]);
  const c = parseChunk(rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 1, { tier: '1h' });
  const j = join([{ chunk: c, i0: 0, i1: c.n }], 1);
  const full = decimate(j, T0, T0 + 48 * 3600e3, 2000, 3600e3);
  assert.equal(full.t.length, 96);
  assert.equal(Math.max(...full.cols[0]), 50);
  const small = decimate(j, T0, T0 + 48 * 3600e3, 20, 3600e3);
  assert.ok(small.t.length <= 20);
  assert.equal(Math.max(...small.cols[0]), 50);
  assert.equal(Math.min(...small.cols[0]), 1);
});

test('gaps: before the first point, between points too far apart, and after the last up to now', () => {
  const t = Float64Array.from([100, 110, 120, 500, 510]);
  assert.deepEqual(gapsOf(t, 0, 1000, 50), [
    [0, 100],
    [120, 500],
    [510, 1000],
  ]);
  assert.deepEqual(gapsOf(t, 100, 1000, 50, 520), [[120, 500]], 'nothing missing after now');
  assert.deepEqual(gapsOf(new Float64Array(0), 0, 10, 5), [[0, 10]]);
  assert.deepEqual(gapsOf(t, 0, 1000, null), [], 'event feeds have no outages');
});
