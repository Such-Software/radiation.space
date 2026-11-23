/**
 * The dose-now history over the archive (history.mjs): which days it builds, in what order, that a
 * rebuilt day is what the live step writes, budgets and resumption, revisions, and the SEP
 * validation extract. The physics is a stand-in, so the harness is under test, not the dose.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS } from '../feeds.mjs';
import { dayFile } from '../store.mjs';
import { HEARTBEAT_MS } from '../derive.mjs';
import { derivedIndex } from '../index.mjs';
import { updateEvents } from '../events.mjs';
import {
  updateHistory,
  planHistory,
  refreshIndex,
  staleReason,
  dayStats,
  startOf,
  cachedArchive,
  snapshotAt,
  sepExtract,
  sourcesOf,
  STATE,
  GAP_MAX_MS,
} from '../history.mjs';
import { protonSeries, eventAt } from '../../../apps/shared/inputs/sepfit.js';

const MIN = 60e3,
  HOUR = 3600e3,
  DAY = 86400e3;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'history-'));
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const readJ = (dir, rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8'));
const lines = (file) => fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);
const PROTON_FIELDS = FEEDS.find((f) => f.id === 'protons').fields.map((f) => f.name);
const REV = 'r-000000000001';

/** Write archive day files of a feed from [t, ...values] rows. */
function writeArchive(out, feed, rows) {
  const byDay = new Map();
  for (const r of rows) {
    const d = r[0].slice(0, 10);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(JSON.stringify(r));
  }
  for (const [d, ls] of byDay) {
    fs.mkdirSync(path.dirname(dayFile(out, feed, d)), { recursive: true });
    fs.writeFileSync(dayFile(out, feed, d), ls.join('\n') + '\n');
  }
}

/** The >=10 MeV flux in an event: 100 pfu and up, different at every point. */
const flux = (t) => 100 + ((t / (5 * MIN)) % 50);

/**
 * An archive of days `from` to `to`: protons every five minutes, >=10 MeV at 100 pfu and up in the
 * events ([[startMs, endMs], ...]) and 1 pfu outside, and Kp every three hours, rising by a third
 * each interval.
 */
function archive(out, from, to, evs = []) {
  const t0 = Date.parse(`${from}T00:00:00Z`),
    t1 = Date.parse(`${to}T00:00:00Z`) + DAY;
  const p = [],
    k = [];
  for (let t = t0; t < t1; t += 5 * MIN) {
    const on = evs.some(([a, b]) => t >= a && t <= b);
    p.push([iso(t), 5, 2, on ? flux(t) : 1, 0.5, 0.3, 0.3, 0.2, 0.1]);
  }
  for (let t = t0, i = 0; t < t1; t += 3 * HOUR, i++) k.push([iso(t), ((i % 9) + 1) / 3]);
  writeArchive(out, 'protons', p);
  writeArchive(out, 'kp', k);
}

/**
 * A stand-in physics: Kp and the >=10 MeV flux as inputs, an event by NOAA's rule (sepfit.js), a
 * Band "fit" that follows the flux, and a carry that counts the steps since the event began.
 */
function stub({ failAt = null } = {}) {
  const calls = { doseNow: 0 };
  const newest = (feed, i, t) => {
    const r = feed ? feed.rows.findLast((x) => Date.parse(x[0]) <= t && x[i] != null) : null;
    return r ? r[i] : null;
  };
  return {
    calls,
    files: ['services/ingest/history.mjs'],
    fields: ['kp', 'J0', 'g1', 'g2', 'R0', 'event'],
    inputsAt(snap, ctx) {
      const t = Date.parse(snap.t);
      const kp = newest(snap.feeds.kp, 1, t);
      const rows = ctx.archive.rows('protons', t - 2 * DAY, t);
      const ev = rows.length ? eventAt(protonSeries(PROTON_FIELDS, rows), t) : null;
      const v = newest(snap.feeds.protons, 3, t);
      const band = ev ? [Math.round(4 * Math.PI * v), 0, 5, 0.1] : null;
      return {
        t: snap.t,
        kp: { value: kp, measured: true, basis: 'test' },
        sep: ev
          ? {
              since: iso(ev.start),
              band,
              table: null,
              spectrum: { kind: 'band', band },
              channels: { ge10: { J: band[0], point: true }, ge500: { J: 1, point: false } },
            }
          : null,
        flags: [],
      };
    },
    keyOf: (i) => ({ day: i.t.slice(0, 10), kp: i.kp.value, sep: i.sep && i.sep.band }),
    doseNow(inputs, ctx) {
      calls.doseNow++;
      assert.equal(ctx.history, true);
      if (failAt && inputs.t === failAt) throw new Error('no table for this');
      return { places: { iss: { mSv_day: 0.5 + inputs.kp.value / 100 } }, flags: [] };
    },
    carry(doc, prev) {
      const s = doc.inputs.sep;
      const c = s ? { since: s.since, n: prev && prev.since === s.since ? prev.n + 1 : 1 } : null;
      const places = structuredClone(doc.places);
      places.iss.event = c ? c.n : null;
      return { places, flags: doc.flags, carry: c };
    },
    row(doc) {
      const s = doc.inputs.sep;
      return [doc.inputs.kp.value, ...(s ? s.band : [null, null, null, null]), doc.places.iss.event];
    },
  };
}

const STORM = { id: '2003-10', title: 'A storm', from: '2003-10-27', to: '2003-10-28' };
const LIB = { storms: [STORM], requests: [{ storm: '2003-10', sources: [] }] };
const NOW = Date.parse('2026-11-18T12:00:00Z');
const EVENT = [Date.parse('2003-10-28T06:00:00Z'), Date.parse('2003-10-28T18:00:00Z')];
const opts = (o = {}) => ({ physics: stub(), rev: REV, library: LIB, status: () => 'complete', ...o });

test('a library storm is built once imported: hourly rows, every five minutes in an event', async () => {
  const out = tmp();
  archive(out, STORM.from, STORM.to, [EVENT]);
  const none = await updateHistory(
    { out, now: NOW },
    opts({ status: () => 'importing', budgetMs: Infinity }),
  );
  assert.deepEqual([none.built, none.pending, none.steps], [[], 0, 0]);

  const physics = stub();
  const r = await updateHistory({ out, now: NOW }, opts({ physics, budgetMs: Infinity }));
  assert.deepEqual(r.built, ['2003-10-27', '2003-10-28']);
  assert.deepEqual([r.pending, r.segment, r.steps], [0, null, 2 * 288]);

  const quiet = lines(path.join(out, 'derived/2003/2003-10-27.ndjson'));
  // A row each hour, the same row rule as the live step (Kp changes on the hour here).
  assert.deepEqual(
    quiet.map((x) => x[0]),
    Array.from({ length: 24 }, (_, h) => `2003-10-27T${String(h).padStart(2, '0')}:00:00Z`),
  );
  assert.ok(quiet.every((x) => x[1] === REV && x.length === 2 + 6));
  // Model evaluations only when the inputs change: once per Kp interval on the quiet day.
  assert.ok(physics.calls.doseNow < 8 + 1 + 8 + 2 + 12 * 12, `${physics.calls.doseNow} evaluations`);

  const storm = lines(path.join(out, 'derived/2003/2003-10-28.ndjson'));
  const inEvent = storm.filter((x) => x[7] != null);
  // NOAA's rule recognizes the event at its third point, 06:10, and it lasts to 18:00.
  assert.equal(inEvent[0][0], '2003-10-28T06:10:00Z');
  assert.equal(inEvent[inEvent.length - 1][0], '2003-10-28T18:00:00Z');
  assert.equal(inEvent.length, (18 * 60 - (6 * 60 + 10)) / 5 + 1);
  assert.deepEqual(
    inEvent.slice(0, 3).map((x) => x[7]),
    [1, 2, 3],
  );

  const idx = readJ(out, 'derived/2003/index.json').days;
  assert.deepEqual(Object.keys(idx), ['2003-10-27', '2003-10-28']);
  const e = idx['2003-10-28'];
  assert.deepEqual([e.n, e.rev, e.built, e.revs], [storm.length, REV, 'history', undefined]);
  assert.deepEqual(e.sources, sourcesOf(out, '2003-10-28'));
  assert.equal(e.bytes, fs.statSync(path.join(out, 'derived/2003/2003-10-28.ndjson')).size);
  assert.deepEqual(readJ(out, STATE).build, null);

  // The storm list and the archive index say how much of the storm the history covers.
  const ev = updateEvents({ out, now: NOW, library: LIB });
  assert.deepEqual(ev.storms[0].derived, { days: 2, of: 2, revs: [REV] });
  const di = derivedIndex(out);
  assert.deepEqual([di.index, di.days, di.pending], ['derived/YYYY/index.json', 2, 0]);

  // Nothing left: the next run evaluates nothing.
  const again = stub();
  const r2 = await updateHistory({ out, now: NOW + 5 * MIN }, opts({ physics: again }));
  assert.deepEqual([r2.built, r2.steps, again.calls.doseNow], [[], 0, 0]);
  fs.rmSync(out, { recursive: true });
});

test('a run stops at its budget and the next continues where it stopped, to the same rows', async () => {
  const whole = tmp(),
    parts = tmp();
  for (const o of [whole, parts]) archive(o, STORM.from, STORM.to, [EVENT]);
  await updateHistory({ out: whole }, opts({ budgetMs: Infinity }));
  let runs = 0,
    r;
  do {
    r = await updateHistory({ out: parts, now: NOW + runs * 5 * MIN }, opts({ budgetMs: 2 }));
    runs++;
  } while ((r.pending || r.segment) && runs < 2000);
  assert.ok(runs > 2, `${runs} runs`);
  for (const d of ['2003-10-27', '2003-10-28'])
    assert.equal(
      fs.readFileSync(path.join(parts, `derived/2003/${d}.ndjson`), 'utf8'),
      fs.readFileSync(path.join(whole, `derived/2003/${d}.ndjson`), 'utf8'),
      d,
    );
  for (const o of [whole, parts]) fs.rmSync(o, { recursive: true });
});

test('an event in progress at the first stale day: the build starts at its start, writes only that day', async () => {
  const out = tmp();
  const ev = [Date.parse('2003-10-27T20:00:00Z'), Date.parse('2003-10-28T04:00:00Z')];
  archive(out, STORM.from, STORM.to, [ev]);
  assert.equal(startOf(cachedArchive(out), '2003-10-28'), ev[0]);
  assert.equal(startOf(cachedArchive(out), '2003-10-27'), Date.parse('2003-10-27T00:00:00Z'));
  await updateHistory({ out, now: NOW }, opts({ budgetMs: Infinity }));
  const f27 = path.join(out, 'derived/2003/2003-10-27.ndjson'),
    f28 = path.join(out, 'derived/2003/2003-10-28.ndjson');
  const before = fs.readFileSync(f28, 'utf8');
  fs.rmSync(f28);
  fs.writeFileSync(f27, fs.readFileSync(f27, 'utf8')); // same bytes: still current
  const r = await updateHistory({ out, now: NOW }, opts({ budgetMs: Infinity }));
  assert.deepEqual(r.built, ['2003-10-28']);
  // The count since the event began runs on from the day before, as in the first build.
  assert.equal(fs.readFileSync(f28, 'utf8'), before);
  // Recognized at 20:10, the event's third point: 47 steps to midnight.
  assert.equal(lines(f28)[0][7], (3 * 60 + 50) / 5 + 1);
  fs.rmSync(out, { recursive: true });
});

test('stale days: a new revision, a live day with a gap, changed archive days; today is the live step’s', async () => {
  const out = tmp();
  archive(out, '2026-11-15', '2026-11-18');
  const live = (day, hours, rev = REV) => {
    const f = path.join(out, 'derived/2026', `${day}.ndjson`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, hours.map((h) => JSON.stringify([`${day}T${h}:00:00Z`, rev, 1])).join('\n') + '\n');
  };
  const all = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
  live('2026-11-17', all);
  live(
    '2026-11-16',
    all.filter((h) => h < '10' || h > '13'),
  );
  live('2026-11-18', ['00']);
  const entries = refreshIndex(out);
  assert.deepEqual(
    [entries.get('2026-11-17').built, entries.get('2026-11-17').gap_min, entries.get('2026-11-16').gap_min],
    ['live', 60, 300],
  );
  const plan = (rev) => planHistory({ out, rev, now: NOW, library: LIB, status: () => 'complete', entries });
  // 2026-11-15 has no history, 2026-11-16 a gap; 2026-11-18 is today.
  assert.deepEqual(plan(REV), [{ kind: 'record', storm: null, days: ['2026-11-15', '2026-11-16'] }]);
  // A new revision: every closed day, newest run first.
  assert.deepEqual(plan('r-000000000002')[0].days, ['2026-11-15', '2026-11-16', '2026-11-17']);

  await updateHistory({ out, now: NOW }, opts({ budgetMs: Infinity }));
  const idx = readJ(out, 'derived/2026/index.json').days;
  assert.deepEqual(
    ['2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18'].map((d) => idx[d].built),
    ['history', 'history', 'live', 'live'],
  );
  // The live step appends to today: the history step recounts it, and leaves it alone.
  fs.appendFileSync(
    path.join(out, 'derived/2026/2026-11-18.ndjson'),
    JSON.stringify(['2026-11-18T01:00:00Z', 'r-x', 1]) + '\n',
  );
  assert.deepEqual(refreshIndex(out).get('2026-11-18').revs, [REV, 'r-x']);
  // A changed archive day rebuilds the day built from it.
  fs.appendFileSync(dayFile(out, 'kp', '2026-11-15'), JSON.stringify(['2026-11-15T23:59:00Z', 9]) + '\n');
  const e2 = refreshIndex(out);
  assert.deepEqual(
    planHistory({ out, rev: REV, now: NOW, library: LIB, status: () => 'complete', entries: e2 }).map(
      (s) => s.days,
    ),
    [['2026-11-15']],
  );
  fs.rmSync(out, { recursive: true });
});

test('staleReason and dayStats', () => {
  const src = { protons: 10, kp: 2, kp1m: 0 };
  assert.equal(staleReason(undefined, REV, src), 'missing');
  assert.equal(staleReason({ n: 3, rev: 'r-x', built: 'live', gap_min: 60 }, REV, src), 'rev');
  assert.equal(
    staleReason({ n: 3, rev: REV, revs: ['r-x', REV], built: 'live', gap_min: 60 }, REV, src),
    'rev',
  );
  assert.equal(staleReason({ n: 3, rev: REV, built: 'live', gap_min: GAP_MAX_MS / MIN }, REV, src), null);
  assert.equal(
    staleReason({ n: 3, rev: REV, built: 'live', gap_min: GAP_MAX_MS / MIN + 1 }, REV, src),
    'gaps',
  );
  assert.equal(staleReason({ n: 3, rev: REV, built: 'history', gap_min: 999, sources: src }, REV, src), null);
  assert.equal(
    staleReason({ n: 3, rev: REV, built: 'history', sources: { ...src, kp: 3 } }, REV, src),
    'sources',
  );
  assert.ok(GAP_MAX_MS > HEARTBEAT_MS);
  const s = dayStats(
    [
      ['2026-11-17T00:30:00Z', 'r-a'],
      ['2026-11-17T22:00:00Z', 'r-b'],
    ],
    '2026-11-17',
  );
  assert.deepEqual(s, {
    n: 2,
    first: '2026-11-17T00:30:00Z',
    last: '2026-11-17T22:00:00Z',
    rev: 'r-b',
    revs: ['r-a', 'r-b'],
    gap_min: 21.5 * 60,
  });
});

test('the snapshot of a moment is each feed’s window from the archive', () => {
  const out = tmp();
  archive(out, '2026-11-16', '2026-11-17');
  const t = Date.parse('2026-11-17T06:00:00Z');
  const snap = snapshotAt(cachedArchive(out), t);
  assert.equal(snap.t, '2026-11-17T06:00:00Z');
  assert.deepEqual(Object.keys(snap.feeds), ['protons', 'kp']);
  // protons keep 24 hours, Kp a week (feeds.mjs keepHours).
  assert.equal(snap.feeds.protons.rows[0][0], '2026-11-16T06:00:00Z');
  assert.equal(snap.feeds.protons.newest, '2026-11-17T06:00:00Z');
  assert.equal(snap.feeds.kp.rows[0][0], '2026-11-16T00:00:00Z');
  assert.deepEqual(snap.feeds.protons.fields, PROTON_FIELDS);
  assert.equal(snap.feeds.kp.imported, undefined);
  // An imported day names its archive.
  fs.writeFileSync(
    path.join(out, 'archive/kp/provenance.json'),
    JSON.stringify({
      v: 1,
      ranges: [{ from: '2026-11-17', to: '2026-11-17', source: 'gfz_kp', product: 'p' }],
    }),
  );
  assert.deepEqual(snapshotAt(cachedArchive(out), t).feeds.kp.imported, {
    source: 'gfz_kp',
    product: 'p',
    satellite: undefined,
  });
  fs.rmSync(out, { recursive: true });
});

test('a failing step is recorded with its day, which is still written, and fails the run', async () => {
  const out = tmp();
  archive(out, STORM.from, STORM.to);
  const physics = stub({ failAt: '2003-10-27T03:00:00Z' });
  await assert.rejects(
    updateHistory({ out, now: NOW }, opts({ physics, budgetMs: Infinity })),
    /steps failed on 2003-10-27/,
  );
  const e = readJ(out, 'derived/2003/index.json').days['2003-10-27'];
  assert.equal(e.errors, 1);
  assert.match(e.error, /^2003-10-27T03:00:00Z: no table for this/);
  // Not retried under the same revision.
  const r = await updateHistory({ out, now: NOW }, opts({ physics, budgetMs: Infinity }));
  assert.deepEqual(r.built, []);
  fs.rmSync(out, { recursive: true });
});

test('the SEP validation extract: each event point, its spectrum and channels, checked against the history', async () => {
  const out = tmp();
  archive(out, STORM.from, STORM.to, [EVENT]);
  await assert.rejects(sepExtract(out, STORM, { physics: stub(), rev: REV }), /no history/);
  await updateHistory({ out, now: NOW }, opts({ budgetMs: Infinity }));
  const { header, rows } = await sepExtract(out, STORM, { physics: stub(), rev: REV });
  assert.deepEqual(header.events, [{ start: '2003-10-28T06:00:00Z', end: '2003-10-28T18:00:00Z' }]);
  assert.equal(rows.length, header.checked_against_history);
  assert.equal(rows.length, (18 * 60 - (6 * 60 + 10)) / 5 + 1);
  const band = Math.round(4 * Math.PI * flux(Date.parse('2003-10-28T06:10:00Z')));
  assert.deepEqual(rows[0], [
    '2003-10-28T06:10Z',
    '2003-10-28T06:00Z',
    [band, 0, 5, 0.1],
    null,
    [band, null, null, null, null],
  ]);
  // A history of another revision is refused.
  await assert.rejects(sepExtract(out, STORM, { physics: stub(), rev: 'r-other' }), /is not of r-other/);
  // A history that disagrees with the fit is refused.
  const f = path.join(out, 'derived/2003/2003-10-28.ndjson');
  const tampered = lines(f).map((x) =>
    x[0] === '2003-10-28T06:10:00Z' ? [...x.slice(0, 3), x[3] + 1, ...x.slice(4)] : x,
  );
  fs.writeFileSync(f, tampered.map((x) => JSON.stringify(x)).join('\n') + '\n');
  await assert.rejects(
    sepExtract(out, STORM, { physics: stub(), rev: REV }),
    /06:10:00Z: the spectrum differs/,
  );
  fs.rmSync(out, { recursive: true });
});
