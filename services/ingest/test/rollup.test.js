import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rollup, splice, rollupPath, round, TIERS, ROW, DIGITS } from '../rollup.mjs';

const H = TIERS['1h'];

test('a rollup row is the bucket start, n, then min, max, mean and last per field', () => {
  const rows = [
    ['2026-11-18T10:59:00Z', 3, 'x'],
    ['2026-11-18T10:00:00Z', 1, null],
    ['2026-11-18T10:30:00Z', 5, 2],
    ['2026-11-18T11:00:00Z', null, 7],
  ];
  assert.deepEqual(ROW, ['t', 'n', 'min', 'max', 'mean', 'last']);
  assert.deepEqual(rollup(rows, 2, H), [
    // Field 1: 1, 5, 3 (last by time is 3). Field 2: one number (2); the string does not count.
    ['2026-11-18T10:00:00Z', 3, 1, 2, 5, 2, 3, 2, 3, 2],
    // A field with no value in the bucket is null in every block.
    ['2026-11-18T11:00:00Z', 1, null, 7, null, 7, null, 7, null, 7],
  ]);
});

test('daily buckets are UTC days, and values keep their significant digits', () => {
  const rows = [
    ['2026-11-18T23:59:00Z', 0.123456789],
    ['2026-11-19T00:00:00Z', 2.5e-7],
  ];
  const out = rollup(rows, 1, TIERS['1d']);
  assert.deepEqual(
    out.map((r) => r[0]),
    ['2026-11-18T00:00:00Z', '2026-11-19T00:00:00Z'],
  );
  assert.equal(out[0][2], 0.1235);
  assert.equal(DIGITS, 4);
  assert.equal(round(123456), 123500);
  assert.equal(round(null), null);
});

test('splice replaces the rows of the given days and keeps time order', () => {
  const have = [
    ['2026-11-17T23:00:00Z', 1],
    ['2026-11-18T00:00:00Z', 1],
    ['2026-11-19T00:00:00Z', 1],
  ];
  const out = splice(have, new Set(['2026-11-18']), [
    ['2026-11-18T01:00:00Z', 2],
    ['2026-11-18T00:00:00Z', 2],
  ]);
  assert.deepEqual(
    out.map((r) => [r[0], r[1]]),
    [
      ['2026-11-17T23:00:00Z', 1],
      ['2026-11-18T00:00:00Z', 2],
      ['2026-11-18T01:00:00Z', 2],
      ['2026-11-19T00:00:00Z', 1],
    ],
  );
});

test('rollup files are monthly for hours and yearly for days', () => {
  assert.equal(rollupPath('1h', '2026-11-18'), 'rollup/1h/2026/2026-11.ndjson');
  assert.equal(rollupPath('1d', '2026-11-18'), 'rollup/1d/2026.ndjson');
  assert.throws(() => rollupPath('1m', '2026-11-18'));
});
