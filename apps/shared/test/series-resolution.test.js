import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  tierFor,
  tierForSpan,
  chunkKey,
  chunkKeys,
  chunkPath,
  chunkSpan,
  stepKey,
  daysOf,
  DAY_MS,
} from '../series/resolution.js';
import { rollupPath } from '../../../services/ingest/rollup.mjs';
import { dayFile } from '../../../services/ingest/store.mjs';

test('a replay rate picks day files up to an hour per second, then hours, then days', () => {
  assert.equal(tierFor(1), 'day');
  assert.equal(tierFor(60), 'day');
  assert.equal(tierFor(3600), 'day');
  assert.equal(tierFor(6 * 3600), '1h');
  assert.equal(tierFor(86400), '1h');
  assert.equal(tierFor(5 * 86400), '1d');
  assert.equal(tierFor(-5 * 86400), '1d', 'a clock running back reads the same tier');
  assert.equal(tierFor(0), 'day');
  // Kp, scales and alerts have no rollups: their day files serve every rate.
  assert.equal(tierFor(5 * 86400, []), 'day');
  assert.equal(tierFor(5 * 86400, ['1h']), '1h');
});

test('a chart span picks day files up to 3 days, hours up to 90 days, then days', () => {
  assert.equal(tierForSpan(6 * 3600e3), 'day');
  assert.equal(tierForSpan(3 * DAY_MS), 'day');
  assert.equal(tierForSpan(3.5 * DAY_MS), '1h');
  assert.equal(tierForSpan(90 * DAY_MS), '1h');
  assert.equal(tierForSpan(365 * DAY_MS), '1d');
  // A chart wide enough for every hour of the span reads hours.
  assert.equal(tierForSpan(120 * DAY_MS, 3000), '1h');
  assert.equal(tierForSpan(365 * DAY_MS, 2000, []), 'day');
});

test('chunk keys and spans follow UTC days, months and years', () => {
  const t = Date.parse('2026-12-31T23:59:00Z');
  assert.equal(chunkKey('day', t), '2026-12-31');
  assert.equal(chunkKey('1h', t), '2026-12');
  assert.equal(chunkKey('1d', t), '2026');
  assert.deepEqual(chunkSpan('1h', '2026-02'), [
    Date.parse('2026-02-01T00:00:00Z'),
    Date.parse('2026-03-01T00:00:00Z'),
  ]);
  assert.equal(stepKey('day', '2026-12-31'), '2027-01-01');
  assert.equal(stepKey('1h', '2026-01', -1), '2025-12');
  assert.equal(stepKey('1d', '2026'), '2027');
  assert.deepEqual(chunkKeys('day', Date.parse('2026-11-29T12:00:00Z'), Date.parse('2026-12-01T01:00:00Z')), [
    '2026-11-29',
    '2026-11-30',
    '2026-12-01',
  ]);
  assert.deepEqual(chunkKeys('1h', Date.parse('2026-11-29T00:00:00Z'), Date.parse('2027-01-02T00:00:00Z')), [
    '2026-11',
    '2026-12',
    '2027-01',
  ]);
  assert.deepEqual(chunkKeys('day', 10, 5), []);
  assert.equal(daysOf('1h', '2026-02').length, 28);
  assert.equal(daysOf('1d', '2028').length, 366);
});

test('chunk paths are the paths the ingest job writes', () => {
  assert.equal(
    chunkPath('wind', 'day', '2026-11-22'),
    path.relative('/out', dayFile('/out', 'wind', '2026-11-22')),
  );
  assert.equal(chunkPath('wind', '1h', '2026-11'), `archive/wind/${rollupPath('1h', '2026-11-22')}`);
  assert.equal(chunkPath('wind', '1d', '2026'), `archive/wind/${rollupPath('1d', '2026-11-22')}`);
});
