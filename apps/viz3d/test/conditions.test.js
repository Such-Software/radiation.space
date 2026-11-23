/**
 * Replay (architecture 6.8, live-ux 7.6): the conditions at the clock's time, read through the
 * series client from a live directory the ingest job wrote (tools/visual/fixtures/live and its
 * S1 variant, tools/visual/live-fixture.mjs), and the card's rows off live.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createSeries,
  chunkKeys,
  chunkPath,
  tierFor,
  tierForSpan,
  parseLines,
  gapsOf,
  toChunk,
} from '../src/live/series.js';
import { conditionsAt, reasonAt, windInputs, RECORD_FEEDS } from '../src/live/conditions.js';
import { offRows, whenText, dayText, headline, REPLAY_NOTE } from '../src/now/model.js';
import { FIXTURE_NOW } from '../../../tools/visual/views.mjs';

const ROOT = new URL('../../../', import.meta.url).pathname;
const QUIET = path.join(ROOT, 'tools/visual/fixtures/live');
const S1 = path.join(ROOT, 'tools/visual/fixtures/live-s1');
const NOW = Date.parse(FIXTURE_NOW);
const HOUR = 3600e3;

/** A fetch over live directories (the first that has the file wins), counting requests. */
function dirFetch(dirs) {
  const log = [];
  const fetch = async (url) => {
    log.push(url);
    const rel = url.replace(/^live\//, '');
    for (const d of dirs) {
      const f = path.join(d, rel);
      if (fs.existsSync(f)) return { ok: true, status: 200, text: async () => fs.readFileSync(f, 'utf8') };
    }
    return { ok: false, status: 404, text: async () => '' };
  };
  return { fetch, log };
}
const series = (dirs) => {
  const f = dirFetch(dirs);
  return { s: createSeries({ fetch: f.fetch, now: () => NOW, poll: 0 }), log: f.log };
};

test('tiers, files and lines', () => {
  assert.equal(tierFor(1), 'day');
  assert.equal(tierFor(3600), 'day');
  assert.equal(tierFor(21600), '1h');
  assert.equal(tierFor(432000), '1d');
  assert.equal(tierFor(432000, []), 'day', 'Kp has no rollups');
  assert.equal(tierForSpan(2 * 86400e3), 'day');
  assert.equal(tierForSpan(30 * 86400e3), '1h');
  assert.equal(tierForSpan(400 * 86400e3), '1d');
  assert.deepEqual(chunkKeys('day', Date.UTC(2026, 10, 30, 22), Date.UTC(2026, 11, 1, 1)), [
    '2026-11-30',
    '2026-12-01',
  ]);
  assert.deepEqual(chunkKeys('1h', Date.UTC(2026, 10, 20), Date.UTC(2027, 0, 2)), [
    '2026-11',
    '2026-12',
    '2027-01',
  ]);
  assert.equal(chunkPath('wind', '1h', '2026-11'), 'archive/wind/rollup/1h/2026/2026-11.ndjson');
  assert.equal(chunkPath('kp', 'day', '2026-11-20'), 'archive/kp/2026/2026-11-20.ndjson');
  // a day file cut inside a row keeps its complete lines only
  assert.deepEqual(parseLines('["2026-11-20T00:00:00Z",1]\n["2026-11-20T00:01:00Z",2]\n["2026-11-2'), [
    ['2026-11-20T00:00:00Z', 1],
    ['2026-11-20T00:01:00Z', 2],
  ]);
  assert.deepEqual(parseLines('not json\n["2026-11-20T00:00:00Z",1]\n'), [['2026-11-20T00:00:00Z', 1]]);
  // a rollup row reads as its last values at the end of its hour, its maxima kept for charts
  const c = toChunk([['2026-11-20T03:00:00Z', 12, 1, 4, 2.5, 3]], 1, HOUR);
  assert.deepEqual(c.rows, [['2026-11-20T04:00:00Z', 3]]);
  assert.deepEqual(c.max, [[4]]);
  assert.deepEqual(gapsOf([0, 10, 50, 60], 0, 100, 20), [
    [10, 50],
    [60, 100],
  ]);
});

test('ranges read the rollups over a week, with the outage of the S1 variant as a gap', async () => {
  const { s } = series([S1, QUIET]);
  const r = await s.range('protons', NOW - 7 * 86400e3, NOW, { maxPoints: 600 });
  assert.equal(r.tier, '1h');
  assert.ok(r.t.length > 100);
  const ge10 = r.cols[r.fields.indexOf('ge10')];
  assert.ok(Math.max(...ge10.filter(Number.isFinite)) > 30, 'the storm peak survives the rollup');
  // the four hours without GOES data, two days before the fixture time
  const out = r.gaps.find(([a, z]) => a < NOW - 50 * HOUR && z > NOW - 54 * HOUR);
  assert.ok(out, 'the outage is a gap');
  // wind is recorded for a shorter time: the start of the week is a gap too
  const w = await s.range('wind', NOW - 7 * 86400e3, NOW, { maxPoints: 600 });
  assert.ok(w.gaps[0][0] === NOW - 7 * 86400e3, 'no wind record at the start');
});

test('conditions off live: recorded inside the storm, gaps and the time before a feed', async () => {
  const { s } = series([S1, QUIET]);
  await s.ready;
  await Promise.all(RECORD_FEEDS.map((f) => s.loadCoverage(f)));
  const st = { live: false };
  const t = NOW - 4 * HOUR;
  let c = conditionsAt({ st, series: s, now: NOW }, t);
  assert.equal(c.loading, true, 'nothing in memory yet');
  await s.prefetch(t, 0);
  c = conditionsAt({ st, series: s, now: NOW }, t);
  assert.equal(c.mode, 'recorded');
  assert.equal(c.loading, false);
  assert.equal(c.archival, false);
  const hl = headline(c.summary, t);
  assert.equal(hl.title, 'S1 minor solar radiation storm');
  assert.equal(hl.levels.src.S, 'noaa', "SWPC's own level, recorded then");
  const rows = offRows(c);
  assert.equal(rows.find((r) => r.id === 'protons').note, undefined);
  assert.ok(+rows.find((r) => r.id === 'protons').value > 30);
  assert.ok(REPLAY_NOTE.includes('does not draw measured solar protons'));

  // the outage, read on the hourly rollups (a clock at 6 h/s): the GOES rows say so
  const tg = NOW - 50.5 * HOUR; // late in the outage: X-rays look back six hours
  await s.prefetch(NOW - 46 * HOUR, 21600);
  c = conditionsAt({ st, series: s, now: NOW }, NOW - 46 * HOUR);
  assert.equal(c.reasons.protons, null, 'after the outage the record is back');
  assert.equal(c.summary.feeds.protons.tier, '1h');
  await s.prefetch(tg, 21600);
  c = conditionsAt({ st, series: s, now: NOW }, tg);
  assert.equal(c.reasons.protons, 'gap');
  assert.equal(c.reasons.xrays, 'gap');
  assert.equal(c.reasons.wind, 'before_first', 'wind starts later than GOES in this record');
  assert.equal(c.mode, 'recorded', 'Kp still has a value');
  const r2 = offRows(c);
  assert.equal(r2.find((r) => r.id === 'protons').note, 'No record at this time');
  assert.match(r2.find((r) => r.id === 'speed').note, /^Not recorded before \d+ Nov$/);
  assert.equal(r2.find((r) => r.id === 'protons').value, '–', 'no value stands in for a missing one');

  // before every feed and in the future: modeled
  assert.equal(conditionsAt({ st, series: s, now: NOW }, Date.UTC(2003, 9, 29)).mode, 'modeled');
  assert.equal(conditionsAt({ st, series: s, now: NOW }, NOW + 86400e3).mode, 'modeled');
  assert.equal(conditionsAt({ st: { live: true }, series: s, now: NOW }, NOW).mode, 'live');
});

test('the magnetopause reads the recorded wind; defaults where there is none', () => {
  const sum = {
    feeds: {
      wind: { newest: '2026-11-22T22:00:00Z', valid_until: '2026-11-22T22:30:00Z', pressure: 3.14 },
      mag: { newest: '2026-11-22T22:00:00Z', valid_until: '2026-11-22T22:30:00Z', bz: -7.26 },
    },
  };
  const t = Date.parse('2026-11-22T22:10:00Z');
  assert.deepEqual(windInputs(sum, t), { dp: 3.1, bz: -7.3, wind: true, mag: true });
  assert.deepEqual(windInputs(sum, t + HOUR), { dp: 2, bz: 0, wind: false, mag: false });
  assert.equal(reasonAt(sum, 'wind', t, '2026-11-22'), null);
  assert.equal(reasonAt(sum, 'wind', t + HOUR, '2026-11-22'), 'gap');
  assert.equal(reasonAt(sum, 'wind', Date.UTC(2026, 10, 21), '2026-11-22'), 'before_first');
  assert.equal(reasonAt({ feeds: { wind: { loading: true } } }, 'wind', t), 'loading');
});

test('the card titles a recorded time', () => {
  assert.equal(whenText(Date.UTC(2026, 10, 20, 3, 10)), '20 Nov 2026, 03:10 UTC');
  assert.equal(whenText(Date.UTC(2026, 10, 20, 3, 10), { year: false }), '20 Nov, 03:10 UTC');
  assert.equal(dayText('2026-11-17', 2026), '17 Nov');
  assert.equal(dayText('2003-10-28', 2026), '28 Oct 2003');
});

test('a summary near now is the summary itself, and unread files cost no request', async () => {
  const { s, log } = series([QUIET]);
  await s.ready;
  assert.equal(s.summaryAt(NOW + 60e3), s.summary);
  assert.deepEqual(log.sort(), ['live/archive/index.json', 'live/latest/summary.json']);
  // a day the per-year index does not list is never asked for
  const before = log.length;
  await s.range('protons', Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 2));
  assert.ok(
    log.slice(before).every((u) => u.endsWith('/index.json')),
    'only the per-year index',
  );
  const storms = await s.storms();
  assert.equal(storms.v, 1);
});

test("a new summary reads the open month's and year's rollups again, not only today's file", async () => {
  let now = Date.parse('2026-11-22T12:00:00Z');
  let gen = 1;
  const log = [];
  const row = (t, i) => JSON.stringify([t, 1, i, i, i, i]);
  const files = () => ({
    'latest/summary.json': JSON.stringify({ v: 1, generated: new Date(now).toISOString(), feeds: {}, gen }),
    'archive/index.json': JSON.stringify({
      feeds: {
        kp: {
          fields: ['kp'],
          units: [''],
          cadence_s: 10800,
          staleMin: 240,
          first: '2026-10-31',
          years: [2026],
          rollups: ['1h', '1d'],
        },
      },
    }),
    'archive/kp/2026/index.json': JSON.stringify({ days: { '2026-10-31': {}, '2026-11-22': {} } }),
    'archive/kp/rollup/1h/2026/2026-10.ndjson': row('2026-10-31T00:00:00Z', 1) + '\n',
    'archive/kp/rollup/1h/2026/2026-11.ndjson':
      Array.from({ length: gen + 1 }, (_, i) => row(`2026-11-22T0${i}:00:00Z`, i)).join('\n') + '\n',
    'archive/kp/rollup/1d/2026.ndjson':
      Array.from({ length: gen }, (_, i) => row(`2026-11-${20 + i}T00:00:00Z`, i)).join('\n') + '\n',
  });
  const fetch = async (url) => {
    const p = url.replace(/^live\//, '');
    log.push(p);
    const f = files()[p];
    return f == null
      ? { ok: false, status: 404, text: async () => '' }
      : { ok: true, status: 200, text: async () => f };
  };
  const s = createSeries({ fetch, now: () => now, poll: 0 });
  await s.ready;
  const t0 = Date.parse('2026-10-30T00:00:00Z');
  assert.equal((await s.range('kp', t0, now, { tier: '1h' })).t.length, 3);
  assert.equal((await s.range('kp', t0, now, { tier: '1d' })).t.length, 1);
  gen = 2;
  now += HOUR;
  assert.equal(await s.refresh(), true);
  const before = log.length;
  assert.equal((await s.range('kp', t0, now, { tier: '1h' })).t.length, 4, 'the open month grew');
  assert.equal((await s.range('kp', t0, now, { tier: '1d' })).t.length, 2, 'the open year grew');
  const again = log.slice(before);
  assert.ok(again.includes('archive/kp/rollup/1h/2026/2026-11.ndjson'));
  assert.ok(!again.includes('archive/kp/rollup/1h/2026/2026-10.ndjson'), 'a closed month stays');
});

test("with the page's poll the client never fetches summary.json, and the catalog is read once", async () => {
  const f = dirFetch([QUIET]);
  const subs = new Set();
  const doc = JSON.parse(fs.readFileSync(path.join(QUIET, 'latest/summary.json'), 'utf8'));
  const live = {
    subscribe(fn) {
      subs.add(fn);
    },
    onStatus(fn) {
      fn('pending');
    },
  };
  const s = createSeries({ fetch: f.fetch, now: () => NOW, poll: 0, live });
  for (const fn of subs) fn(doc);
  await s.ready;
  assert.equal(s.summary, doc);
  let heard = 0;
  s.subscribe((ev) => ev.kind === 'summary' && heard++);
  for (const fn of subs) fn({ ...doc, generated: '2026-11-23T02:30:00Z' });
  assert.equal(heard, 1);
  await s.catalog();
  await s.catalog();
  assert.equal(f.log.filter((u) => u.endsWith('summary.json')).length, 0);
  assert.equal(f.log.filter((u) => u.endsWith('catalog.json')).length, 1);
});
