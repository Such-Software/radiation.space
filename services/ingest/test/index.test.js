import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS } from '../feeds.mjs';
import { appendArchive, parseRows, dayFile } from '../store.mjs';
import { updateIndex, backfillRanges } from '../index.mjs';
import { runPost, stepAlertAction } from '../post.mjs';

const feed = (id) => FEEDS.find((f) => f.id === id);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'live-index-'));
const json = (out, rel) => JSON.parse(fs.readFileSync(path.join(out, rel), 'utf8'));
const lines = (out, rel) => parseRows(fs.readFileSync(path.join(out, rel), 'utf8')).rows;
const NOW = Date.parse('2026-11-19T12:00:00Z');

/** One wind row a minute from t0 for n minutes. */
function windRows(t0, n, speed = 400) {
  const s = Date.parse(t0);
  return Array.from({ length: n }, (_, i) => [
    new Date(s + i * 60e3).toISOString().replace('.000Z', 'Z'),
    speed + i,
    5,
    1e5,
  ]);
}

test('appendArchive reports the rows it appended per day', () => {
  const out = tmp();
  const counts = appendArchive(out, feed('wind'), windRows('2026-11-18T23:58:00Z', 4));
  assert.deepEqual(counts, { '2026-11-18': 2, '2026-11-19': 2 });
  fs.rmSync(out, { recursive: true });
});

test('readers keep complete lines only and count lines that do not parse', () => {
  assert.deepEqual(parseRows('["a",1]\n["b",2]\n["c",'), {
    rows: [
      ['a', 1],
      ['b', 2],
    ],
    bad: 0,
  });
  assert.deepEqual(parseRows('["a",1]\nnot json\n{"x":1}\n'), { rows: [['a', 1]], bad: 2 });
  assert.deepEqual(parseRows('["half'), { rows: [], bad: 0 });
});

test('the index counts each day, its bytes, times and coverage, and marks closed days', () => {
  const out = tmp();
  appendArchive(out, feed('wind'), windRows('2026-11-18T00:00:00Z', 1440));
  appendArchive(out, feed('wind'), windRows('2026-11-19T00:00:00Z', 720));
  appendArchive(out, feed('alerts'), [['2026-11-18T10:00:00Z', 'A', 'x', 'm']]);
  const { index } = updateIndex({ out, now: NOW });

  const year = json(out, 'archive/wind/2026/index.json');
  const d18 = year.days['2026-11-18'];
  assert.equal(d18.n, 1440);
  assert.equal(d18.bytes, fs.statSync(dayFile(out, 'wind', '2026-11-18')).size);
  assert.equal(d18.first, '2026-11-18T00:00:00Z');
  assert.equal(d18.last, '2026-11-18T23:59:00Z');
  assert.equal(d18.cov, 1);
  assert.equal(d18.src, 'live');
  assert.equal(d18.closed, true);
  assert.equal(year.days['2026-11-19'].cov, 0.5);
  assert.equal(year.days['2026-11-19'].closed, false);
  // Event feeds have no cadence: a day with any row is covered.
  assert.equal(json(out, 'archive/alerts/2026/index.json').days['2026-11-18'].cov, 1);

  const w = index.feeds.wind;
  assert.deepEqual(w.fields, ['speed', 'density', 'temperature']);
  assert.deepEqual(w.units, ['km s-1', 'cm-3', 'K']);
  assert.equal(w.cadence_s, 60);
  assert.equal(w.staleMin, 30);
  assert.equal(w.first, '2026-11-18');
  assert.equal(w.last, '2026-11-19');
  assert.deepEqual(w.years, [2026]);
  assert.deepEqual(w.rollups, ['1h', '1d']);
  assert.deepEqual(index.feeds.alerts.rollups, []);
  assert.equal(index.feeds.protons.first, null);
  assert.equal(index.storms, 'latest/storms.json');
  assert.deepEqual(index.rollup.row, ['t', 'n', 'min', 'max', 'mean', 'last']);
  assert.equal(index.rollup.tiers['1h'], 'archive/<feed>/rollup/1h/YYYY/YYYY-MM.ndjson');
  assert.deepEqual(json(out, 'archive/index.json'), index);
  fs.rmSync(out, { recursive: true });
});

test('rollups follow the days a run appended to, and only those', () => {
  const out = tmp();
  appendArchive(out, feed('wind'), windRows('2026-11-18T00:00:00Z', 1440));
  updateIndex({ out, now: NOW });
  const hourly = 'archive/wind/rollup/1h/2026/2026-11.ndjson';
  const daily = 'archive/wind/rollup/1d/2026.ndjson';
  assert.equal(lines(out, hourly).length, 24);
  assert.deepEqual(lines(out, hourly)[0].slice(0, 3), ['2026-11-18T00:00:00Z', 60, 400]);
  assert.equal(lines(out, daily).length, 1);

  // A later run appends half an hour of the next day.
  const touched = { wind: appendArchive(out, feed('wind'), windRows('2026-11-19T00:00:00Z', 30, 600)) };
  const before = fs.readFileSync(path.join(out, 'archive/wind/2026/index.json'), 'utf8');
  const { report } = updateIndex({ out, now: NOW, touched });
  assert.deepEqual(report.wind.changed, ['2026-11-19']);
  assert.equal(report.protons.recounted, 0);
  const h = lines(out, hourly);
  assert.equal(h.length, 25);
  assert.deepEqual(h[24].slice(0, 3), ['2026-11-19T00:00:00Z', 30, 600]);
  assert.equal(lines(out, daily).length, 2);
  assert.notEqual(fs.readFileSync(path.join(out, 'archive/wind/2026/index.json'), 'utf8'), before);

  // The same day grows: its rows are replaced, not added.
  const more = { wind: appendArchive(out, feed('wind'), windRows('2026-11-19T00:30:00Z', 30, 700)) };
  updateIndex({ out, now: NOW, touched: more });
  const h2 = lines(out, hourly);
  assert.equal(h2.length, 25);
  assert.equal(h2[24][1], 60);
  assert.equal(lines(out, daily)[1][1], 60);
  fs.rmSync(out, { recursive: true });
});

test('a day whose file changed behind the index is recounted; a removed day leaves index and rollups', () => {
  const out = tmp();
  appendArchive(out, feed('wind'), windRows('2026-11-17T00:00:00Z', 60));
  appendArchive(out, feed('wind'), windRows('2026-11-18T00:00:00Z', 60));
  updateIndex({ out, now: NOW });
  // A restore or a manual edit: the day file changes size, no run touched it.
  fs.appendFileSync(
    dayFile(out, 'wind', '2026-11-17'),
    JSON.stringify(windRows('2026-11-17T05:00:00Z', 1)[0]) + '\n',
  );
  fs.rmSync(dayFile(out, 'wind', '2026-11-18'));
  const { report, index } = updateIndex({ out, now: NOW });
  assert.equal(report.wind.recounted, 1);
  assert.equal(report.wind.removed, 1);
  const year = json(out, 'archive/wind/2026/index.json');
  assert.equal(year.days['2026-11-17'].n, 61);
  assert.equal(year.days['2026-11-18'], undefined);
  assert.equal(index.feeds.wind.last, '2026-11-17');
  const hourly = lines(out, 'archive/wind/rollup/1h/2026/2026-11.ndjson');
  assert.deepEqual(
    hourly.map((r) => r[0]),
    ['2026-11-17T00:00:00Z', '2026-11-17T05:00:00Z'],
  );
  fs.rmSync(out, { recursive: true });
});

test('a partial last line is not counted; a broken line is counted as bad', () => {
  const out = tmp();
  appendArchive(out, feed('wind'), windRows('2026-11-18T00:00:00Z', 3));
  fs.appendFileSync(dayFile(out, 'wind', '2026-11-18'), 'garbage\n["2026-11-18T00:03:00Z",4');
  updateIndex({ out, now: NOW });
  const e = json(out, 'archive/wind/2026/index.json').days['2026-11-18'];
  assert.equal(e.n, 3);
  assert.equal(e.bad, 1);
  fs.rmSync(out, { recursive: true });
});

test('backfilled days are marked from provenance; a range can be reindexed alone; rebuild agrees', () => {
  const out = tmp();
  const kp = feed('kp');
  appendArchive(out, kp, [
    ['2003-10-29T06:00:00Z', 9],
    ['2003-10-30T18:00:00Z', 9],
    ['2026-11-18T00:00:00Z', 2],
  ]);
  fs.writeFileSync(
    path.join(out, 'archive/kp/provenance.json'),
    JSON.stringify({ ranges: [{ from: '2003-10-28', to: '2003-11-01', source: 'gfz_kp' }] }),
  );
  updateIndex({ out, now: NOW });
  const y2003 = json(out, 'archive/kp/2003/index.json');
  assert.equal(y2003.days['2003-10-29'].src, 'backfill');
  assert.equal(y2003.days['2003-10-29'].cov, 0.125);
  assert.equal(json(out, 'archive/kp/2026/index.json').days['2026-11-18'].src, 'live');
  const idx = json(out, 'archive/index.json').feeds.kp;
  assert.deepEqual(idx.years, [2003, 2026]);
  assert.equal(idx.first, '2003-10-29');
  assert.equal(idx.live_from, '2026-11-18');
  assert.equal(idx.provenance, 'archive/kp/provenance.json');

  // The backfill tool writes another day without a run noticing, then reindexes its range.
  appendArchive(out, kp, [['2003-10-31T00:00:00Z', 8.67]]);
  const { report } = updateIndex({ out, now: NOW, feed: 'kp', from: '2003-10-28', to: '2003-11-01' });
  assert.deepEqual(report.kp.changed, ['2003-10-29', '2003-10-30', '2003-10-31']);
  assert.equal(report.wind.recounted, 0);
  // Kp's day files serve every rate: no rollups (architecture 6.4).
  assert.ok(!fs.existsSync(path.join(out, 'archive/kp/rollup')));
  assert.deepEqual(json(out, 'archive/index.json').feeds.kp.rollups, []);

  const snapshot = () =>
    fs
      .readdirSync(path.join(out, 'archive'), { recursive: true })
      .filter((p) => /\.(json|ndjson)$/.test(p) && p !== 'index.json')
      .sort()
      .map((p) => [p, fs.readFileSync(path.join(out, 'archive', p), 'utf8')]);
  const incremental = snapshot();
  updateIndex({ out, now: NOW, rebuild: true });
  assert.deepEqual(snapshot(), incremental);
  assert.throws(() => updateIndex({ out, feed: 'nope' }), /unknown feed/);
  assert.throws(() => updateIndex({ out, feed: 'kp', from: '2003-10' }), /not a day/);
  fs.rmSync(out, { recursive: true });
});

test('provenance ranges accept a list or { ranges }, and ignore entries without days', () => {
  assert.deepEqual(backfillRanges([{ from: '2003-10-28', to: '2003-11-01T00:00:00Z' }]), [
    { from: '2003-10-28', to: '2003-11-01' },
  ]);
  assert.deepEqual(backfillRanges({ ranges: [{ from: 'x' }] }), []);
  assert.deepEqual(backfillRanges(null), []);
});

test('a failing post step is recorded and alerted, and the next step still runs', async () => {
  const st = {};
  const ran = [];
  const steps = [
    {
      id: 'a',
      run: () => {
        throw new Error('disk full');
      },
    },
    { id: 'b', run: () => ran.push('b') },
  ];
  await runPost({ now: NOW, log: () => {} }, st, steps);
  assert.equal(st.a.error, 'disk full');
  assert.equal(st.b.error, null);
  assert.equal(st.b.ok, new Date(NOW).toISOString());
  assert.deepEqual(ran, ['b']);
  assert.equal(stepAlertAction(st.a, NOW, 3600e3), 'fire');
  assert.equal(stepAlertAction({ ...st.a, alerting: new Date(NOW - 60e3).toISOString() }, NOW, 3600e3), null);
  assert.equal(stepAlertAction({ ...st.b, alerting: new Date(NOW).toISOString() }, NOW, 3600e3), 'resolve');
});
