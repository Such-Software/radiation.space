import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS } from '../feeds.mjs';
import { appendArchive, parseRows } from '../store.mjs';
import { updateIndex } from '../index.mjs';
import {
  updateStorms,
  track,
  settle,
  episodeId,
  measuredPeak,
  measuredSamples,
  mergeFrozen,
  peakPending,
  scaleSamples,
  THRESHOLD,
  DERIVED,
  SWPC_SCALES,
} from '../storms.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
/**
 * The scale thresholds come from the chart track's apps/shared/swpc-scales.js. Until it is in the
 * tree, the tests that level measurements use this stand-in with its API: levelOf(scaleDef, value)
 * over SCALES, level 0 for a missing value.
 */
const STANDIN = {
  SCALES: Object.fromEntries(
    Object.entries({
      S: [10, 1e2, 1e3, 1e4, 1e5],
      R: [1e-5, 5e-5, 1e-4, 1e-3, 2e-3],
      G: [5, 6, 7, 8, 9],
    }).map(([k, mins]) => [k, { scale: k, levels: mins.map((min, i) => ({ level: i + 1, min })) }]),
  ),
  levelOf(def, v) {
    if (v == null || !Number.isFinite(v)) return 0;
    let n = 0;
    for (const l of def.levels) if (v >= l.min) n = l.level;
    return n;
  },
};
const SCALES = SWPC_SCALES || STANDIN;
/**
 * Recorded by our ingest job from SWPC, 2026-11-18 to 2026-11-22: the scales feed (SWPC's own
 * current R, S and G every five minutes) and the planetary K index over the same days. It holds a
 * G1 on 2026-11-19 (Kp 5 for 00 to 03 UTC) and R1 flares, which are not storm episodes.
 */
const recorded = (id) =>
  parseRows(fs.readFileSync(path.join(HERE, 'fixtures', 'recorded', `${id}.ndjson`), 'utf8')).rows;
const feed = (id) => FEEDS.find((f) => f.id === id);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'live-storms-'));
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const GAP = feed('scales').staleMin * 60e3;
const opts = (scale) => ({ scale, threshold: THRESHOLD[scale], gapMs: GAP });
/** Scales rows [t, R, S, G] every five minutes from t0, with the given S levels. */
const sRows = (t0, levels) => levels.map((s, i) => [iso(Date.parse(t0) + i * 300e3), 0, s, 0]);

test('ids are the scale and start to the minute', () => {
  assert.equal(episodeId('S', '2026-11-20T03:10:00Z'), 'S-20261120T0310Z');
});

test('an episode runs while samples stay at or above the threshold and ends at the first below', () => {
  const rows = sRows('2026-11-20T03:00:00Z', [0, 1, 2, 1, 0, 0]);
  const { open, closed } = track(null, scaleSamples(rows, 'S'), opts('S'));
  assert.equal(open, null);
  assert.equal(closed.length, 1);
  const e = closed[0];
  assert.equal(e.id, 'S-20261120T0305Z');
  assert.equal(e.start, '2026-11-20T03:05:00Z');
  assert.equal(e.end, '2026-11-20T03:20:00Z');
  assert.equal(e.end_by, 'below');
  assert.equal(e.last, '2026-11-20T03:15:00Z');
  assert.deepEqual(e.peak, { level: 2, t: '2026-11-20T03:10:00Z', value: null });
  assert.equal(e.ongoing, false);
  assert.equal(e.level_now, 0);
});

test('missing samples neither end nor extend an episode; a gap past staleMin ends it', () => {
  const rows = [
    ...sRows('2026-11-20T00:00:00Z', [1, 1]),
    ['2026-11-20T01:00:00Z', 0, null, 0],
    ...sRows('2026-11-20T02:00:00Z', [1]),
    // 3 h 5 min later: the record broke off, so this is a new episode.
    ...sRows('2026-11-20T05:05:00Z', [1, 0]),
  ];
  const { closed } = track(null, scaleSamples(rows, 'S'), opts('S'));
  assert.deepEqual(
    closed.map((e) => [e.id, e.end, e.end_by]),
    [
      ['S-20261120T0000Z', '2026-11-20T02:00:00Z', 'gap'],
      ['S-20261120T0505Z', '2026-11-20T05:10:00Z', 'below'],
    ],
  );
});

test('R counts from R3 only; G and S from level 1', () => {
  assert.deepEqual(THRESHOLD, { S: 1, G: 1, R: 3 });
  const rows = [0, 1, 2, 3, 2].map((r, i) => [iso(Date.parse('2026-11-20T00:00:00Z') + i * 300e3), r, 0, 0]);
  const { open, closed } = track(null, scaleSamples(rows, 'R'), opts('R'));
  assert.equal(open, null);
  assert.deepEqual(
    closed.map((e) => [e.start, e.end]),
    [['2026-11-20T00:15:00Z', '2026-11-20T00:20:00Z']],
  );
});

test('an open episode is ongoing within staleMin of its last sample, then ends there', () => {
  const { open } = track(null, scaleSamples(sRows('2026-11-20T00:00:00Z', [1, 2]), 'S'), opts('S'));
  const last = Date.parse('2026-11-20T00:05:00Z');
  assert.equal(settle(open, last + GAP, GAP).open, open);
  const s = settle(open, last + GAP + 1, GAP);
  assert.equal(s.open, null);
  assert.equal(s.closed.end, '2026-11-20T00:05:00Z');
  assert.equal(s.closed.end_by, 'gap');
});

test('the peak value is the highest measurement inside the episode; Kp intervals overlapping it count', () => {
  const ep = { scale: 'S', start: '2026-11-20T03:05:00Z', end: '2026-11-20T03:20:00Z', peak: { level: 1 } };
  const rows = [
    ['2026-11-20T03:00:00Z', 0, 0, 50],
    ['2026-11-20T03:05:00Z', 0, 0, 12],
    ['2026-11-20T03:10:00Z', 0, 0, 41],
    ['2026-11-20T03:20:00Z', 0, 0, 60],
  ];
  assert.deepEqual(measuredPeak(ep, rows, 3, 0), { level: 1, t: '2026-11-20T03:10:00Z', value: 41 });
  const g = { scale: 'G', start: '2026-11-19T01:12:00Z', end: '2026-11-19T03:04:00Z', peak: { level: 1 } };
  const kp = [
    ['2026-11-18T21:00:00Z', 1.33],
    ['2026-11-19T00:00:00Z', 5],
    ['2026-11-19T03:00:00Z', 2.67],
    ['2026-11-19T06:00:00Z', 9],
  ];
  assert.deepEqual(measuredPeak(g, kp, 1, 0), { level: 1, t: '2026-11-19T00:00:00Z', value: 5 });
});

test(
  'Kp mapped to G agrees with the G that SWPC recorded over the same intervals',
  {
    skip: !SWPC_SCALES && 'apps/shared/swpc-scales.js (chart track) is not in the tree',
  },
  () => {
    const { SCALES: S, levelOf } = SWPC_SCALES;
    const scales = recorded('scales');
    const kp = recorded('kp');
    const first = Date.parse(scales[0][0]);
    const last = Date.parse(scales[scales.length - 1][0]);
    let compared = 0;
    let stormy = 0;
    for (const [t, v] of kp) {
      const a = Date.parse(t);
      const b = a + 3 * 3600e3;
      if (a < first || b > last) continue;
      const inside = scales.filter((r) => Date.parse(r[0]) >= a && Date.parse(r[0]) < b && r[3] != null);
      if (inside.length < 30) continue;
      const swpc = Math.max(...inside.map((r) => r[3]));
      assert.equal(levelOf(S.G, v), swpc, `Kp ${v} at ${t}: SWPC recorded G${swpc}`);
      compared++;
      if (swpc > 0) stormy++;
    }
    assert.ok(compared >= 25, `compared ${compared} intervals`);
    assert.ok(stormy >= 1);
  },
);

/** A live directory holding the recorded scales and Kp, split into day files. */
function recordedDir() {
  const out = tmp();
  appendArchive(out, feed('scales'), recorded('scales'));
  appendArchive(out, feed('kp'), recorded('kp'));
  return out;
}

test('the recorded week holds one G1 episode, closed, with Kp 5 as its peak', () => {
  const out = recordedDir();
  const { doc } = updateStorms({ out, now: Date.parse('2026-11-22T18:00:00Z') });
  assert.equal(doc.v, 1);
  assert.equal(doc.record_from, '2026-11-18');
  assert.equal(doc.through, '2026-11-22T17:56:00Z');
  assert.deepEqual(doc.ongoing, []);
  assert.equal(doc.episodes.length, 1);
  const e = doc.episodes[0];
  assert.equal(e.id, 'G-20261119T0112Z');
  assert.equal(e.scale, 'G');
  assert.equal(e.end_by, 'below');
  assert.ok(e.end > '2026-11-19T02:59:00Z' && e.end < '2026-11-19T03:10:00Z');
  assert.deepEqual(e.peak, { level: 1, t: '2026-11-19T00:00:00Z', value: 5 });
  assert.equal(e.src, 'live');
  assert.equal(e.derived, false);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'latest', 'storms.json'), 'utf8')), doc);
  fs.rmSync(out, { recursive: true });
});

test('runs every few minutes reach the same episodes as one pass, and ongoing ones keep their id', () => {
  const rows = recorded('scales').filter((r) => r[0] < '2026-11-19T12:00:00Z');
  const once = tmp();
  appendArchive(once, feed('scales'), rows);
  const end = Date.parse('2026-11-19T12:00:00Z');
  const whole = updateStorms({ out: once, now: end }).doc;

  const inc = tmp();
  let i = 0;
  let sawOngoing = null;
  for (let now = Date.parse(rows[0][0]); now <= end; now += 900e3) {
    const batch = [];
    while (i < rows.length && Date.parse(rows[i][0]) <= now) batch.push(rows[i++]);
    appendArchive(inc, feed('scales'), batch);
    const { doc } = updateStorms({ out: inc, now });
    if (doc.ongoing.length) {
      assert.ok(!sawOngoing || sawOngoing === doc.ongoing[0]);
      sawOngoing = doc.ongoing[0];
      assert.equal(doc.episodes.find((e) => e.id === sawOngoing).end, null);
    }
  }
  assert.equal(sawOngoing, 'G-20261119T0112Z');
  const final = JSON.parse(fs.readFileSync(path.join(inc, 'latest', 'storms.json'), 'utf8'));
  const strip = (d) => d.episodes;
  assert.deepEqual(strip(final), strip(whole));
  fs.rmSync(once, { recursive: true });
  fs.rmSync(inc, { recursive: true });
});

test('rebuild reports a difference and never renames a stored closed episode', () => {
  const out = recordedDir();
  const now = Date.parse('2026-11-22T18:00:00Z');
  const { doc } = updateStorms({ out, now });
  // Pretend the stored episode was written with an earlier start.
  const moved = { ...doc.episodes[0], id: 'G-20261119T0100Z', start: '2026-11-19T01:00:00Z' };
  fs.writeFileSync(path.join(out, 'latest', 'storms.json'), JSON.stringify({ ...doc, episodes: [moved] }));
  const { doc: again, report } = updateStorms({ out, now, rebuild: true });
  assert.deepEqual(
    again.episodes.map((e) => e.id),
    ['G-20261119T0100Z'],
  );
  assert.ok(report.some((l) => l.includes('G-20261119T0112Z') && l.includes('stored kept')));
  fs.rmSync(out, { recursive: true });
});

test('mergeFrozen keeps stored closed episodes and adds the new ones that overlap none', () => {
  const a = {
    id: 'S-1',
    scale: 'S',
    start: '2026-01-01T00:00:00Z',
    end: '2026-01-01T05:00:00Z',
    ongoing: false,
    peak: { level: 1 },
  };
  const b = {
    id: 'S-2',
    scale: 'S',
    start: '2026-02-01T00:00:00Z',
    end: '2026-02-01T05:00:00Z',
    ongoing: false,
    peak: { level: 1 },
  };
  const g = { ...a, id: 'G-1', scale: 'G' };
  const { episodes } = mergeFrozen([a], [{ ...a, id: 'S-0', start: '2025-12-31T23:00:00Z' }, b, g]);
  assert.deepEqual(
    episodes.map((e) => e.id),
    ['S-1', 'S-2', 'G-1'],
  );
});

test('backfilled days give derived episodes from the measurements', () => {
  const out = tmp();
  const t0 = Date.parse('2003-10-28T12:00:00Z');
  const p = (i, ge10) => [iso(t0 + i * 300e3), 100, 50, ge10, 10, 5, 5, 1, 0.1];
  appendArchive(out, feed('protons'), [p(0, 5), p(1, 12), p(2, 1500), p(3, 29500), p(4, 800), p(5, 9)]);
  fs.writeFileSync(
    path.join(out, 'archive/protons/provenance.json'),
    JSON.stringify({ ranges: [{ from: '2003-10-28', to: '2003-10-28' }] }),
  );
  updateIndex({ out, now: Date.parse('2026-11-22T00:00:00Z') });
  const { doc } = updateStorms({ out, now: Date.parse('2026-11-22T00:00:00Z'), scales: SCALES });
  assert.equal(doc.record_from, null);
  assert.equal(doc.episodes.length, 1);
  const e = doc.episodes[0];
  assert.equal(e.id, 'S-20031028T1205Z');
  assert.equal(e.src, 'backfill');
  assert.equal(e.derived, true);
  assert.equal(e.end, '2003-10-28T12:25:00Z');
  assert.deepEqual(e.peak, { level: 4, t: '2003-10-28T12:15:00Z', value: 29500 });
  assert.deepEqual(doc.backfill.protons.slice(0, 1), [1]);
  // Unchanged backfill: the next run keeps the derived episodes without reading them again.
  assert.deepEqual(
    updateStorms({ out, now: Date.parse('2026-11-22T00:05:00Z'), scales: SCALES }).doc.episodes,
    doc.episodes,
  );
  fs.rmSync(out, { recursive: true });
});

test('a missing measurement neither ends nor extends a derived episode', () => {
  const t0 = Date.parse('2003-10-28T12:00:00Z');
  const rows = [5, 12, null, 40, NaN, 3].map((v, i) => [iso(t0 + i * 300e3), v]);
  const samples = measuredSamples(rows, 'S', 1, SCALES);
  assert.deepEqual(
    samples.map((s) => s.level),
    [0, 1, null, 1, null, 0],
  );
  const { closed } = track(null, samples, opts('S'));
  assert.deepEqual(
    closed.map((e) => [e.start, e.end, e.peak.value]),
    [['2003-10-28T12:05:00Z', '2003-10-28T12:25:00Z', 40]],
  );
});

test('without the scales module, backfilled days are skipped until it is there', () => {
  const out = tmp();
  const t0 = Date.parse('2003-10-28T12:00:00Z');
  const p = (i, ge10) => [iso(t0 + i * 300e3), 100, 50, ge10, 10, 5, 5, 1, 0.1];
  appendArchive(out, feed('protons'), [p(0, 5), p(1, 1500), p(2, 9)]);
  fs.writeFileSync(
    path.join(out, 'archive/protons/provenance.json'),
    JSON.stringify({ ranges: [{ from: '2003-10-28', to: '2003-10-28' }] }),
  );
  const now = Date.parse('2026-11-22T00:00:00Z');
  updateIndex({ out, now });
  const without = updateStorms({ out, now, scales: null }).doc;
  assert.equal(without.backfill, null);
  assert.deepEqual(without.episodes, []);
  const lands = updateStorms({ out, now: now + 300e3, scales: SCALES }).doc;
  assert.deepEqual(
    lands.episodes.map((e) => e.id),
    ['S-20031028T1205Z'],
  );
  fs.rmSync(out, { recursive: true });
});

test('derived G is withheld until the recorded overlap shows how SWPC levels a Kp 5-', () => {
  // swpc-scales.js counts 5- (4.67) as G1, as SWPC's Kp legend names the levels; the plain reading
  // of the NOAA table (G1 from 5.00) differs only there. Once the recorded Kp holds a 5- inside the
  // SWPC overlap, the comparison test above confirms it and G may join DERIVED.
  const has5minus = recorded('kp').some((r) => Math.abs(r[1] - 14 / 3) < 0.01);
  assert.ok(has5minus || !DERIVED.includes('G'), 'derived G before a recorded 5- was compared');
  assert.ok(DERIVED.includes('S') && DERIVED.includes('R'));
  // Backfilled Kp gives G episodes only once G is derived.
  const out = tmp();
  appendArchive(out, feed('kp'), [
    ['2003-10-29T06:00:00Z', 9],
    ['2003-10-29T09:00:00Z', 8.67],
  ]);
  fs.writeFileSync(
    path.join(out, 'archive/kp/provenance.json'),
    JSON.stringify({ ranges: [{ from: '2003-10-29', to: '2003-10-29' }] }),
  );
  const now = Date.parse('2026-11-22T00:00:00Z');
  updateIndex({ out, now });
  const { doc } = updateStorms({ out, now, scales: SCALES });
  assert.equal(doc.episodes.filter((e) => e.scale === 'G').length, DERIVED.includes('G') ? 1 : 0);
  fs.rmSync(out, { recursive: true });
});

test('a Kp published after a G episode ends still sets its peak, as a rebuild does', () => {
  // G1 from 01:00, G2 from 03:30 to 05:00 (SWPC's real-time G drops mid-interval). Kp for the
  // 00:00 interval is 5, for the 03:00 interval 6.33, each published 10 minutes after its interval.
  const t0 = Date.parse('2026-11-20T00:00:00Z');
  const at = (h) => t0 + h * 3600e3;
  const scaleRows = [];
  for (let t = t0; t <= at(10); t += 300e3) {
    const g = t < at(1) ? 0 : t < at(3.5) ? 1 : t < at(5) ? 2 : 0;
    scaleRows.push([iso(t), 0, 0, g]);
  }
  const kpRows = [
    [at(-3), 2],
    [at(0), 5],
    [at(3), 6.33],
    [at(6), 3],
  ].map(([t, v]) => ({ row: [iso(t), v], published: t + 3 * 3600e3 + 600e3 }));

  const inc = tmp();
  let i = 0;
  const sent = new Set();
  let doc;
  for (let now = t0; now <= at(10); now += 300e3) {
    const batch = [];
    while (i < scaleRows.length && Date.parse(scaleRows[i][0]) <= now) batch.push(scaleRows[i++]);
    appendArchive(inc, feed('scales'), batch);
    const kp = kpRows.filter((k) => k.published <= now && !sent.has(k));
    for (const k of kp) sent.add(k);
    appendArchive(
      inc,
      feed('kp'),
      kp.map((k) => k.row),
    );
    doc = updateStorms({ out: inc, now }).doc;
    if (now === at(5)) {
      // Closed before the 03:00 Kp exists: the peak so far is the 00:00 interval.
      assert.deepEqual(doc.episodes[0].peak, { level: 2, t: '2026-11-20T00:00:00Z', value: 5 });
      assert.equal(peakPending(doc.episodes[0], now), true);
    }
  }
  const e = doc.episodes.find((x) => x.id === 'G-20261120T0100Z');
  assert.equal(e.end, '2026-11-20T05:00:00Z');
  assert.deepEqual(e.peak, { level: 2, t: '2026-11-20T03:00:00Z', value: 6.33 });

  // One pass over the whole record agrees, and a rebuild of the incremental file finds nothing.
  const whole = tmp();
  appendArchive(whole, feed('scales'), scaleRows);
  appendArchive(
    whole,
    feed('kp'),
    kpRows.map((k) => k.row),
  );
  const once = updateStorms({ out: whole, now: at(10), rebuild: true }).doc;
  assert.deepEqual(once.episodes, doc.episodes);
  const { report } = updateStorms({ out: inc, now: at(10), rebuild: true });
  assert.deepEqual(report, []);

  // A stored peak that a rebuild would set differently is reported, and kept.
  const stored = JSON.parse(fs.readFileSync(path.join(inc, 'latest', 'storms.json'), 'utf8'));
  stored.episodes[0].peak = { level: 2, t: '2026-11-20T00:00:00Z', value: 5 };
  fs.writeFileSync(path.join(inc, 'latest', 'storms.json'), JSON.stringify(stored));
  const again = updateStorms({ out: inc, now: at(10), rebuild: true });
  assert.ok(again.report.some((l) => l.startsWith('G-20261120T0100Z') && l.includes('6.33')));

  // A G episode's peak is looked up while upstream keeps Kp; other scales' for a day.
  const end = Date.parse(e.end);
  assert.equal(peakPending(e, end + 6 * 86400e3), true);
  assert.equal(peakPending(e, end + 7 * 86400e3), false);
  assert.equal(peakPending({ ...e, scale: 'S' }, end + 86400e3 - 1), true);
  assert.equal(peakPending({ ...e, scale: 'S' }, end + 86400e3), false);
  assert.equal(peakPending({ ...e, derived: true }, end), false);
  fs.rmSync(inc, { recursive: true });
  fs.rmSync(whole, { recursive: true });
});

test(
  'storms.mjs reads the shared scales module through its API',
  {
    skip: !SWPC_SCALES && 'apps/shared/swpc-scales.js (chart track) is not in the tree',
  },
  () => {
    const { SCALES: S, levelOf } = SWPC_SCALES;
    for (const k of ['S', 'R', 'G']) assert.ok(Array.isArray(S[k].levels), `${k} levels`);
    assert.equal(levelOf(S.S, 10), 1);
    assert.equal(levelOf(S.S, 29500), 4);
    assert.equal(levelOf(S.R, 1e-4), 3);
    assert.equal(levelOf(S.G, 9), 5);
    assert.equal(levelOf(S.G, 8.67), 4, '9- is G4');
  },
);

test('past 200 kB, episodes that ended over 400 days ago move to a yearly archive file', () => {
  const out = tmp();
  // 900 short S1 episodes an hour apart in 2020, then five in May 2024.
  const rows = [];
  const one = (t) => rows.push([iso(t), 0, 1, 0], [iso(t + 300e3), 0, 0, 0]);
  for (let h = 0; h < 900; h++) one(Date.parse('2020-01-01T00:00:00Z') + h * 3600e3);
  for (let d = 0; d < 5; d++) one(Date.parse('2024-05-01T00:00:00Z') + d * 86400e3);
  appendArchive(out, feed('scales'), rows);
  const now = Date.parse('2024-06-01T00:00:00Z');
  const { doc } = updateStorms({ out, now });
  const text = fs.readFileSync(path.join(out, 'latest', 'storms.json'), 'utf8');
  assert.ok(text.length <= 200e3, `latest is ${text.length} bytes`);
  assert.deepEqual(doc.archived, [2020]);
  const y2020 = JSON.parse(fs.readFileSync(path.join(out, 'archive', 'storms', '2020.json'), 'utf8'));
  assert.equal(y2020.episodes.length, 900);
  assert.equal(doc.episodes.length, 5);
  // A later run does not bring archived episodes back.
  const next = updateStorms({ out, now: now + 300e3 }).doc;
  assert.equal(next.episodes.length, doc.episodes.length);
  assert.deepEqual(next.archived, doc.archived);
  fs.rmSync(out, { recursive: true });
});
