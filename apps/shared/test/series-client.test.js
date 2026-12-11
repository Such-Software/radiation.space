// The series client against a live directory written by the ingest code (live-dir.js).
import { REQUEST_TIMEOUT_MS } from '../timed.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createSeries } from '../series/client.js';
import { snapshotOf } from '../../../services/ingest/derive.mjs';
import { FEEDS } from '../../../services/ingest/feeds.mjs';
import { appendArchive } from '../../../services/ingest/store.mjs';
import { updateIndex } from '../../../services/ingest/index.mjs';
import { buildLiveDir, folderFetch, memoryCaches, NOW, SPIKE, speedAt, BACKFILL } from './live-dir.js';
import { fresh } from '../../viz3d/src/live.js';

let dir;
before(async () => {
  dir = await buildLiveDir();
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const at = (s) => Date.parse(s);
const now = () => NOW;
const open = (opts = {}) => {
  const fetch = folderFetch(dir);
  const series = createSeries({ fetch, now, persistent: false, ...opts });
  return { series, fetch };
};
const latestDoc = (id) => JSON.parse(fs.readFileSync(path.join(dir, 'latest', `${id}.json`), 'utf8'));

test('ready loads the summary and the archive index, and nothing else', async () => {
  const { series, fetch } = open();
  await series.ready;
  assert.equal(series.summary.v, 1);
  assert.ok(series.index.feeds.wind);
  assert.deepEqual(fetch.log.sort(), ['live/archive/index.json', 'live/latest/summary.json']);
});

test('with no live directory, ready settles and every answer is empty', async () => {
  const fetch = folderFetch(path.join(dir, 'nothing-here'));
  const series = createSeries({ fetch, now, persistent: false });
  await series.ready;
  assert.equal(series.summary, null);
  assert.equal(await series.at('wind', NOW), null);
  assert.equal(series.peek('wind', NOW), null);
  assert.equal(series.summaryAt(NOW - 3600e3), null);
  assert.equal((await series.range('wind', NOW - 3600e3, NOW)).t.length, 0);
  assert.equal(fetch.log.length, 2);
});

test('near now, a value comes from the latest window, as the newest row at or before t', async () => {
  const { series, fetch } = open();
  const doc = latestDoc('wind');
  const last = doc.rows.at(-1);
  const s = await series.at('wind', NOW);
  assert.equal(s.tier, 'latest');
  assert.equal(s.t, at(last[0]));
  assert.deepEqual(s.values, { speed: last[1], density: last[2], temperature: last[3] });
  assert.equal(s.age, NOW - at(last[0]));
  assert.equal(s.stale, false);
  assert.equal(s.src, 'live');
  assert.equal(s.shifted, null);
  assert.equal(
    fetch.count((u) => u.endsWith('.ndjson')),
    0,
    'no day file for the present',
  );
});

test('older values come from day files; inside an outage the last value before it is stale, then gone', async () => {
  const { series, fetch } = open();
  const t = at('2026-11-16T06:30:30Z');
  const s = await series.at('wind', t);
  assert.equal(s.tier, 'day');
  assert.equal(s.t, at('2026-11-16T06:30:00Z'));
  assert.equal(s.values.speed, speedAt(s.t));
  assert.equal(s.age, 30e3);
  // The outage's first day: the 11th's last row still answers, flagged stale.
  const first = await series.at('wind', at('2026-11-12T12:00:00Z'));
  assert.equal(first.t, at('2026-11-11T23:59:00Z'));
  assert.equal(first.stale, true);
  assert.equal(await series.at('wind', at('2026-11-13T12:00:00Z')), null, 'inside the outage');
  // The 15th's first row is at midnight; just before it the 14th has nothing, so no data.
  assert.equal(await series.at('wind', at('2026-11-14T23:59:00Z')), null);
  // The half day: past its last row the value goes stale after staleMin, as the server says.
  const lastRow = at('2026-11-15T11:59:00Z');
  assert.equal((await series.at('wind', lastRow + 29 * 60e3)).stale, false);
  const late = await series.at('wind', lastRow + 31 * 60e3);
  assert.equal(late.stale, true);
  assert.equal(late.t, lastRow);
  // The outage days are not in the index: they cost no request.
  for (const d of ['2026-11-12', '2026-11-13', '2026-11-14'])
    assert.equal(
      fetch.count((u) => u.endsWith(`${d}.ndjson`)),
      0,
    );
  // The value just after midnight reads the day before when its own day has no row yet.
  const s0 = await series.at('wind', at('2026-11-17T00:00:00Z') - 1);
  assert.equal(s0.t, at('2026-11-16T23:59:00Z'));
});

test('a backfilled day says so, with the time shift its provenance records', async () => {
  const { series } = open();
  const s = await series.at('wind', at(`${BACKFILL.from}T12:00:00Z`));
  assert.equal(s.src, 'backfill');
  assert.equal(s.shifted, 'bow shock');
  assert.equal(series.provenanceAt('wind', s.t).source, 'omni_1min');
  assert.equal((await series.at('wind', at('2026-11-16T12:00:00Z'))).src, 'live');
});

test('peek answers from memory only: undefined while loading, then the sample', async () => {
  const { series } = open();
  await series.ready;
  const t = at('2026-11-17T08:00:00Z');
  assert.equal(series.peek('wind', t), undefined);
  await series.prefetch(t, 60, { feeds: ['wind'] });
  const s = series.peek('wind', t);
  assert.equal(s.values.speed, speedAt(t));
  assert.equal(series.peek('nope', t), null);
});

test('a day file cut inside a row is read up to its last complete line', async () => {
  const day = new Date(NOW).toISOString().slice(0, 10);
  const file = path.join(dir, 'archive/wind', day.slice(0, 4), `${day}.ndjson`);
  const before = fs.readFileSync(file, 'utf8');
  fs.appendFileSync(file, '["2026-11-18T23:59:00Z",9');
  try {
    const { series } = open();
    const r = await series.range('wind', at(`${day}T00:00:00Z`), NOW, { tier: 'day' });
    const lastLine = JSON.parse(before.trim().split('\n').at(-1));
    assert.equal(r.t.at(-1), at(lastLine[0]));
    assert.equal(r.cols[0].at(-1), lastLine[1]);
  } finally {
    fs.writeFileSync(file, before);
  }
});

test('a range of three days of minutes: decimated, every spike kept, outages listed', async () => {
  const { series } = open();
  const t0 = at('2026-11-15T00:00:00Z');
  const t1 = at('2026-11-17T23:59:00Z');
  const r = await series.range('wind', t0, t1, { maxPoints: 600 });
  assert.equal(r.tier, 'day');
  assert.deepEqual(r.fields, ['speed', 'density', 'temperature']);
  assert.deepEqual(r.units, ['km s-1', 'cm-3', 'K']);
  assert.ok(r.decimated);
  assert.ok(r.t.length <= 600);
  assert.equal(Math.max(...r.cols[0]), SPIKE.speed);
  assert.deepEqual(r.gaps, [[at('2026-11-15T11:59:00Z'), at('2026-11-16T00:00:00Z')]]);
  assert.equal(r.gapMs, 30 * 60e3);
  assert.deepEqual(r.src, ['live']);
});

test('a month reads the hourly rollup: one file, the spike still there', async () => {
  const { series, fetch } = open();
  const r = await series.range('wind', at('2026-11-01T00:00:00Z'), at('2026-11-18T00:00:00Z'));
  assert.equal(r.tier, '1h');
  assert.equal(r.bucketMs, 3600e3);
  assert.equal(Math.max(...r.cols[0]), SPIKE.speed);
  assert.equal(
    fetch.count((u) => u.includes('/archive/wind/')),
    2,
    'the year index and one month',
  );
  assert.ok(r.gaps.some(([a, b]) => a <= at('2026-11-12T12:00:00Z') && b >= at('2026-11-14T12:00:00Z')));
  assert.deepEqual(r.src.sort(), ['mixed']);
});

test('a fast replay clock reads at most three files a feed, whatever the rate', async () => {
  for (const rate of [60, 3600, 86400, 5 * 86400]) {
    const { series, fetch } = open();
    await series.prefetch(at('2026-11-16T12:00:00Z'), rate);
    for (const f of FEEDS) {
      const n = fetch.count((u) => u.includes(`/archive/${f.id}/`) && u.endsWith('.ndjson'));
      assert.ok(n <= 3, `${f.id} at ${rate}: ${n} files`);
    }
    const s = series.peek('wind', at('2026-11-16T12:00:00Z'));
    assert.ok(s, `a sample at rate ${rate}`);
    assert.equal(s.tier, rate <= 3600 ? 'day' : rate <= 86400 ? '1h' : '1d');
  }
});

test('a rollup sample is the last value of the bucket that ended before t, never one from after it', async () => {
  const { series } = open();
  const t = at('2026-11-16T12:20:00Z');
  const s = await series.at('wind', t, { tier: '1h' });
  assert.equal(s.t, at('2026-11-16T12:00:00Z'));
  assert.equal(s.values.speed, Number(speedAt(at('2026-11-16T11:59:00Z')).toPrecision(4)));
  assert.equal(s.stale, false, 'an hourly value is fresh for its bucket and staleMin');
  // A chart to t draws the same buckets: the 12:00 hour is still in progress at 12:20.
  const r = await series.range('wind', at('2026-11-16T06:00:00Z'), t, { tier: '1h' });
  assert.ok(Math.max(...r.t) < at('2026-11-16T12:00:00Z'));
  assert.ok(Math.max(...r.t) >= at('2026-11-16T11:00:00Z'));
});

test('nothing is fetched twice, a missing file is remembered, at most four requests run at once', async () => {
  const { series, fetch } = open();
  await series.at('wind', at('2026-11-16T03:00:00Z'));
  const n = fetch.log.length;
  await series.at('wind', at('2026-11-16T20:00:00Z'));
  assert.equal(fetch.log.length, n, 'the same day from memory');

  // A day the index lists but the server lost: one 404, then remembered.
  const file = path.join(dir, 'archive/wind/2026/2026-11-17.ndjson');
  const text = fs.readFileSync(file, 'utf8');
  fs.rmSync(file);
  try {
    // The last row at or before t is then the 16th's last, long stale.
    const s = await series.at('wind', at('2026-11-17T12:00:00Z'));
    assert.equal(s.t, at('2026-11-16T23:59:00Z'));
    assert.equal(s.stale, true);
    await series.at('wind', at('2026-11-17T13:00:00Z'));
    assert.equal(
      fetch.count((u) => u.endsWith('2026-11-17.ndjson')),
      1,
    );
  } finally {
    fs.writeFileSync(file, text);
  }

  const { series: s2, fetch: f2 } = open();
  await s2.ready;
  let release;
  f2.hold = new Promise((r) => (release = r));
  const calls = FEEDS.map((f) => s2.at(f.id, at('2026-11-17T12:00:00Z')));
  await new Promise((r) => setTimeout(r, 20));
  release();
  await Promise.all(calls);
  assert.ok(f2.peak <= 4, `peak ${f2.peak}`);
});

test('a network error is not remembered: the next request tries again', async () => {
  const { series, fetch } = open();
  await series.ready;
  fetch.fail.add('archive/wind/2026/2026-11-16.ndjson');
  await assert.rejects(series.range('wind', at('2026-11-16T00:00:00Z'), at('2026-11-16T12:00:00Z')));
  await assert.rejects(series.at('wind', at('2026-11-16T06:00:00Z')));
  fetch.fail.clear();
  const r = await series.range('wind', at('2026-11-16T00:00:00Z'), at('2026-11-16T12:00:00Z'));
  assert.ok(r.t.length > 0);
});

test('closed days are kept in Cache Storage under their byte count and used without a request', async () => {
  const caches = memoryCaches();
  const t = at('2026-11-16T12:00:00Z');
  const a = open({ persistent: true, caches });
  await a.series.at('wind', t);
  await new Promise((r) => setTimeout(r, 0));
  const b = open({ persistent: true, caches });
  assert.equal((await b.series.at('wind', t)).values.speed, speedAt(t));
  assert.equal(
    b.fetch.count((u) => u.endsWith('2026-11-16.ndjson')),
    0,
  );
  // The day changes on the server (a late append): its bytes no longer match, so it is fetched.
  const wind = FEEDS.find((f) => f.id === 'wind');
  const file = path.join(dir, 'archive/wind/2026/2026-11-16.ndjson');
  const text = fs.readFileSync(file, 'utf8');
  try {
    appendArchive(dir, wind, [['2026-11-16T23:59:30Z', 444, 5, 1e5]]);
    updateIndex({ out: dir, now: NOW });
    const c = open({ persistent: true, caches });
    await c.series.at('wind', t);
    assert.equal(
      c.fetch.count((u) => u.endsWith('2026-11-16.ndjson')),
      1,
    );
    assert.equal((await c.series.at('wind', at('2026-11-17T00:00:00Z') - 1)).values.speed, 444);
  } finally {
    fs.writeFileSync(file, text);
    updateIndex({ out: dir, now: NOW, rebuild: true });
  }
  // The open day is never stored.
  for (const s of caches.stores.values())
    for (const k of s.map.keys()) assert.ok(!k.includes('2026-11-18'), `${k} is open`);
});

test('Cache Storage keys are the absolute URLs of the files, whichever page reads them', async () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const caches = memoryCaches();
  const t = at('2026-11-16T12:00:00Z');
  try {
    for (const [page, base] of [
      ['https://example.org/', 'live/'],
      ['https://example.org/explorer/', '../live/'],
    ]) {
      Object.defineProperty(globalThis, 'location', { value: { href: page }, configurable: true });
      const fetch = folderFetch(dir, { base });
      const series = createSeries({ base, fetch, now, caches });
      await series.at('wind', t);
      await new Promise((r) => setTimeout(r, 0));
    }
    const keys = [...caches.stores.get('rs-archive-v1').map.keys()];
    assert.deepEqual(keys, ['https://example.org/live/archive/wind/2026/2026-11-16.ndjson']);
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had);
    else delete globalThis.location;
  }
});

test('summaryAt(t) is summary.json as it read at t, and fresh() from live.js works on it unchanged', async () => {
  const { series } = open();
  const t = at('2026-11-16T09:10:00Z');
  await series.prefetch(t, 60);
  const sum = series.summaryAt(t);
  assert.equal(sum.v, 1);
  assert.equal(sum.replay, true);
  const w = sum.feeds.wind;
  assert.equal(w.title, 'Solar wind plasma at L1');
  assert.equal(w.newest, '2026-11-16T09:10:00Z');
  assert.equal(w.valid_until, '2026-11-16T09:40:00Z');
  assert.equal(w.speed, speedAt(t));
  assert.ok(w.pressure > 0, 'the summary code of the ingest job computed it');
  assert.ok(fresh(sum, 'wind', t));
  assert.equal(fresh(sum, 'wind', t + 31 * 60e3), null);
  // At or after the newest run: the live summary itself.
  await series.ready;
  assert.equal(series.summaryAt(NOW), series.summary);
});

test('snapshotAt(t) has the shape of the server snapshot, and the same rows near now', async () => {
  const { series } = open();
  const t = NOW - 60e3;
  assert.equal(series.snapshotAt(t), null, 'nothing in memory yet');
  await series.prefetch(t, 1, { snapshot: true });
  const snap = series.snapshotAt(t);
  assert.ok(snap);
  const docs = Object.fromEntries(FEEDS.map((f) => [f.id, latestDoc(f.id)]));
  const server = snapshotOf(docs, t);
  // Wind has a week of history in the archive the window never held; the others only the run's rows.
  for (const id of ['protons', 'xrays', 'mag']) {
    const ours = snap.feeds[id];
    const theirs = server.feeds[id];
    assert.deepEqual(Object.keys(ours).sort(), Object.keys(theirs).sort());
    assert.deepEqual(ours.fields, theirs.fields);
    assert.deepEqual(ours.units, theirs.units);
    const want = theirs.rows.filter((r) => at(r[0]) <= t && at(r[0]) >= t - 86400e3);
    assert.deepEqual(ours.rows, want, id);
  }
});

test('coverage lists the outage and the backfilled range once the year indexes are read', async () => {
  const { series } = open();
  await series.ready;
  const quick = series.coverage('wind');
  assert.equal(quick.first, '2026-11-10');
  assert.equal(quick.complete, false);
  const c = await series.loadCoverage('wind');
  assert.equal(c.complete, true);
  assert.deepEqual(c.missing, ['2026-11-12', '2026-11-13', '2026-11-14']);
  assert.deepEqual(c.src.backfill, [[BACKFILL.from, BACKFILL.to]]);
  assert.deepEqual(c.src.live, ['2026-11-15', '2026-11-18']);
  assert.equal(c.cov['2026-11-15'], 0.5);
  assert.equal(series.coverage('nope'), null);
});

test('storms come from latest/storms.json; the catalog is the file the index names, read once in ten minutes', async () => {
  const { series, fetch } = open();
  const s = await series.storms();
  assert.equal(s.v, 1);
  assert.ok(Array.isArray(s.episodes));
  assert.equal(series.index.catalog, 'archive/events.json');
  const c = await series.catalog();
  assert.equal(c.v, 1);
  assert.ok(c.storms.some((x) => x.id === '2003-10'));
  await series.catalog();
  assert.equal(
    fetch.count((u) => u.endsWith('archive/events.json')),
    1,
  );
  assert.equal(
    fetch.count((u) => u.endsWith('catalog.json')),
    0,
  );
  // an index that names no catalog costs no request
  const bare = createSeries({
    fetch: async (u) => {
      const res = await folderFetch(dir)(u);
      if (!u.endsWith('archive/index.json')) return res;
      const { catalog: _none, ...doc } = JSON.parse(await res.text());
      return { ok: true, status: 200, text: async () => JSON.stringify(doc) };
    },
    now,
    persistent: false,
  });
  assert.equal(await bare.catalog(), null);
});

test('storms are fetched again after a minute, or sooner when a new summary arrives', async () => {
  let clock = NOW;
  const fetch = folderFetch(dir);
  const series = createSeries({ fetch, now: () => clock, persistent: false, poll: 0 });
  const stormsFile = path.join(dir, 'latest/storms.json');
  const summaryFile = path.join(dir, 'latest/summary.json');
  const stormsText = fs.readFileSync(stormsFile, 'utf8');
  const summaryText = fs.readFileSync(summaryFile, 'utf8');
  const requests = () => fetch.count((u) => u.endsWith('latest/storms.json'));
  const events = [];
  series.subscribe((e) => events.push(e.kind));
  try {
    const a = await series.storms();
    clock += 30e3;
    assert.equal(await series.storms(), a, 'within a minute, the copy in memory');
    assert.equal(requests(), 1);
    // A storm ends on the server; three hours later the page asks again and sees it.
    fs.writeFileSync(stormsFile, JSON.stringify({ ...a, generated: 'later', ongoing: ['G-x'] }));
    clock += 3 * 3600e3;
    const b = await series.storms();
    assert.equal(requests(), 2);
    assert.deepEqual(b.ongoing, ['G-x']);
    assert.ok(events.includes('storms'));
    // A new summary within the minute: fetched again at once.
    fs.writeFileSync(stormsFile, JSON.stringify({ ...a, generated: 'newer' }));
    fs.writeFileSync(
      summaryFile,
      JSON.stringify({ ...JSON.parse(summaryText), generated: new Date(clock).toISOString() }),
    );
    assert.equal(await series.refresh(), true);
    assert.equal((await series.storms()).generated, 'newer');
    assert.equal(requests(), 3);
  } finally {
    fs.writeFileSync(stormsFile, stormsText);
    fs.writeFileSync(summaryFile, summaryText);
  }
});

test('by default the summary is polled once a minute; poll: 0 leaves it to refresh()', async () => {
  const realSetTimeout = globalThis.setTimeout;
  const delays = [];
  globalThis.setTimeout = (fn, ms) => {
    delays.push(ms);
    return realSetTimeout(() => {}, 0);
  };
  try {
    // each request also sets its own timeout timer (timed.js); the poll is the 60 s one
    const polls = () => delays.filter((ms) => ms !== REQUEST_TIMEOUT_MS);
    await open().series.ready;
    assert.deepEqual(polls(), [60e3]);
    await open({ poll: 0 }).series.ready;
    assert.deepEqual(polls(), [60e3]);
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
});

test("on a rollup tier a summary peak comes from each bucket's max, not its last value", async () => {
  // A day of quiet X-rays with an X2 flare at 13:37 that is over before the hour ends.
  const xrays = FEEDS.find((f) => f.id === 'xrays');
  const day = '2026-11-16';
  const s0 = at(`${day}T00:00:00Z`);
  const flare = at(`${day}T13:37:00Z`);
  const flux = (ms) => (ms >= flare && ms < flare + 10 * 60e3 ? 2e-4 : 1e-6);
  appendArchive(
    dir,
    xrays,
    Array.from({ length: 1440 }, (_, i) => [
      new Date(s0 + i * 60e3).toISOString().replace('.000Z', 'Z'),
      flux(s0 + i * 60e3),
      1e-8,
    ]),
  );
  updateIndex({ out: dir, now: NOW });
  try {
    const { series } = open();
    // A day per second reads the hourly rollup.
    const t = at(`${day}T15:00:00Z`);
    await series.prefetch(t, 86400, { feeds: ['xrays'] });
    const x = series.summaryAt(t).feeds.xrays;
    assert.equal(x.tier, '1h');
    assert.equal(x.newest, `${day}T15:00:00Z`);
    assert.equal(x.class, 'C1.0', "the current value is the last bucket's last");
    assert.equal(x.peak6h.class, 'X2.0', "the flare, from the 13:00 bucket's max");
    assert.equal(x.peak6h.t, `${day}T14:00:00Z`, 'timed to the end of its bucket');
  } finally {
    fs.rmSync(path.join(dir, 'archive/xrays/2026', `${day}.ndjson`));
    updateIndex({ out: dir, now: NOW, rebuild: true });
  }
});

test('after a new summary the latest window is read again before it answers; peek keeps the old copy', async () => {
  let clock = NOW;
  const fetch = folderFetch(dir);
  const series = createSeries({ fetch, now: () => clock, persistent: false });
  const events = [];
  series.subscribe((e) => events.push(e.kind));
  await series.at('wind', clock);
  const summaryFile = path.join(dir, 'latest/summary.json');
  const windFile = path.join(dir, 'latest/wind.json');
  const text = fs.readFileSync(summaryFile, 'utf8');
  const windText = fs.readFileSync(windFile, 'utf8');
  try {
    // The next run: one more wind row, a new summary.
    const wind = JSON.parse(windText);
    const row = ['2026-01-01T00:00:00Z', 654.3, 7, 2e5];
    row[0] = new Date(Date.parse(wind.rows.at(-1)[0]) + 60e3).toISOString().replace('.000Z', 'Z');
    fs.writeFileSync(windFile, JSON.stringify({ ...wind, newest: row[0], rows: [...wind.rows, row] }));
    fs.writeFileSync(
      summaryFile,
      JSON.stringify({ ...JSON.parse(text), generated: new Date(clock + 300e3).toISOString() }),
    );
    clock += 300e3;
    assert.equal(await series.refresh(), true);
    assert.ok(events.includes('summary'));
    const n = fetch.count((u) => u.endsWith('latest/wind.json'));
    // In memory, the copy read before answers at once; a read waits for the window to be read again.
    assert.notEqual(series.peek('wind', clock).values.speed, 654.3);
    const s = await series.at('wind', clock);
    assert.equal(s.t, Date.parse(row[0]));
    assert.equal(s.values.speed, 654.3);
    assert.equal(
      fetch.count((u) => u.endsWith('latest/wind.json')),
      n + 1,
    );
    await series.at('wind', clock);
    assert.equal(
      fetch.count((u) => u.endsWith('latest/wind.json')),
      n + 1,
      'once read under the newest summary, it answers from memory',
    );
  } finally {
    fs.writeFileSync(summaryFile, text);
    fs.writeFileSync(windFile, windText);
  }
});
