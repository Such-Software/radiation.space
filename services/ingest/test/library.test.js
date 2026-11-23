import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS } from '../feeds.mjs';
import { checkRows, readDay, dayFile } from '../store.mjs';
import * as sem from '../library/ncei_sem.mjs';
import { kpRows } from '../library/gfz_kp.mjs';
import { omniRows, urlFor } from '../library/omni.mjs';
import {
  runLibrary,
  planJobs,
  monthsOf,
  nceiUrl,
  runsOf,
  fixtureFetcher,
  loadLibrary,
  IMPORTERS,
} from '../library/run.mjs';
import { verifyStorm } from '../library/verify.mjs';
import { updateIndex } from '../index.mjs';
import { updateStorms, withStorm } from '../storms.mjs';
import { buildEvents, updateEvents } from '../events.mjs';
import { run } from '../run.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const LIB = path.join(HERE, 'fixtures', 'library');
const REPO = path.join(HERE, '..', '..', '..');
const text = (name) => fs.readFileSync(path.join(LIB, name), 'utf8');
const file = (name) => sem.parseSem(text(name));
const feed = (id) => FEEDS.find((f) => f.id === id);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'live-library-'));
const at = (rows, t) => rows.find((r) => r[0] === t);
const NOW = Date.parse('2026-11-22T12:00:00Z');

// The upstream fixtures are NOAA NCEI, GFZ and NASA SPDF files read on 2026-11-22, trimmed to a
// few hours of rows around each storm's peak, headers kept whole.

test('EPS and HEPAD (GOES-11, 2003) give the protons feed, matching the SWPC event list peak', () => {
  const rows = sem.epsProtons(
    file('g11_eps_5m_20031001_20031031.csv'),
    file('g11_hepad_5m_20031001_20031031.csv'),
  );
  checkRows(feed('protons'), rows);
  const peak = rows.reduce((a, r) => (r[3] > a[3] ? r : a));
  // SWPC lists 29,500 pfu at 29 Oct 06:15 [ref:swpc_sep_list].
  assert.deepEqual([peak[0], peak[3]], ['2003-10-29T06:15:00Z', 29500]);
  assert.deepEqual(
    at(rows, '2003-10-29T06:15:00Z').slice(1, 8),
    [229000, 60300, 29500, 5580, 1330, 525, 72.9],
  );
  // >=500 MeV from HEPAD: P10 over 510 to 700 MeV, P11 above 700, and the 500 to 510 slice.
  assert.equal(at(rows, '2003-10-29T06:15:00Z')[8], 0.2112);
});

test('the >=500 MeV derivation from HEPAD', () => {
  // A flat P9 and P10: the slice is P9 times 10 MeV.
  assert.equal(sem.geHepad(1e-3, 1e-3, 1e-4, 700), sem.sig4(1e-3 * 190 + 1e-4 + 1e-3 * 10));
  // No P9: P10 and P11 only. No P10 or P11: missing.
  assert.equal(sem.geHepad(null, 1e-3, 1e-4, 685), sem.sig4(1e-3 * 175 + 1e-4));
  assert.equal(sem.geHepad(1e-3, null, 1e-4, 700), null);
  assert.equal(sem.geHepad(1e-3, 1e-3, null, 700), null);
  // The P11 threshold comes from the file: GOES-6 says >685 MeV, GOES-11 >700 MeV.
  assert.equal(sem.hepadGe500(file('g06_hepad_5m_19891001_19891031.csv')).e11, 685);
  assert.equal(sem.hepadGe500(file('g11_hepad_5m_20031001_20031031.csv')).e11, 700);
  assert.equal(sem.thresholdOf('P11 Proton integral > 685 MeV'), 685);
});

test('GOES-7 EPS with GOES-6 HEPAD (1989) peaks in the five minutes the SWPC list gives', () => {
  const rows = sem.epsProtons(
    file('g07_eps_5m_19891001_19891031.csv'),
    file('g06_hepad_5m_19891001_19891031.csv'),
  );
  checkRows(feed('protons'), rows);
  const peak = rows.reduce((a, r) => (r[3] > a[3] ? r : a));
  // The list rounds: 40,000 pfu at 20 Oct 16:00 [ref:swpc_sep_list]; GOES-7 recorded 42,200.
  assert.deepEqual([peak[0], peak[3]], ['1989-10-20T16:00:00Z', 42200]);
  assert.ok(rows.every((r) => r[8] === null || r[8] > 0));
});

test('EPEAD (GOES-13, 2017) reads the east detector, which reproduces the SWPC list', () => {
  const cp = file('g13_epead_cpflux_5m_20170901_20170930.csv');
  const rows = sem.epeadProtons(cp, file('g13_hepad_ap_5m_20170901_20170930.csv'));
  checkRows(feed('protons'), rows);
  const peak = rows.reduce((a, r) => (r[3] > a[3] ? r : a));
  // 1,490 pfu at 11 Sep 11:45 [ref:swpc_sep_list]; the west detector peaked lower and earlier.
  assert.deepEqual([peak[0], peak[3]], ['2017-09-11T11:45:00Z', 1493.5]);
  const west = sem.epeadProtons(cp, null, { detector: 'W' });
  assert.ok(at(west, '2017-09-11T11:45:00Z')[3] < 1400);
  assert.ok(at(rows, '2017-09-11T11:45:00Z')[8] > 0);
});

test('X-rays: SWPC scaling divided out for GOES-8 to -15, GOES-7 as archived', () => {
  const g12 = sem.xrsRows(file('g12_xrs_1m_20031001_20031031.csv'));
  checkRows(feed('xrays'), g12.rows);
  // Reported X17.2 at 28 Oct 11:10 [ref:ngdc_goes_xrs_flares]: 1.72e-3 operational, / 0.7 true.
  assert.deepEqual(at(g12.rows, '2003-10-28T11:10:00Z').slice(0, 2), ['2003-10-28T11:10:00Z', 0.002457]);
  assert.match(g12.convention, /0\.7/);
  const g15 = sem.xrsRows(file('g15_xrs_1m_20170901_20170930.csv'));
  const p15 = g15.rows.reduce((a, r) => (r[1] > a[1] ? r : a));
  // X9.3 operational (9.33e-4) at 6 Sep 12:02.
  assert.deepEqual(p15.slice(0, 2), ['2017-09-06T12:02:00Z', 0.001333]);
  const g07 = sem.xrsRows(file('g07_xrs_1m_19891001_19891031.csv'));
  assert.match(g07.convention, /as archived/);
  const p07 = g07.rows.reduce((a, r) => (r[1] > a[1] ? r : a));
  assert.deepEqual(p07.slice(0, 2), ['1989-10-19T12:57:00Z', 0.00116]);
});

test('a file that is not an NCEI SEM CSV fails loudly', () => {
  assert.throws(() => sem.parseSem('time_tag,a\n1,2\n'), /no data: line/);
  assert.throws(() => sem.parseSem('data:\nfoo,bar\n'), /time_tag/);
  assert.throws(() => sem.parseSem('data:\ntime_tag,a\n2003-10-01 00:00:00.000,1,2\n'), /values/);
  assert.throws(() => sem.semTime('yesterday'), /not a time/);
});

test('GFZ Kp: definitive intervals of the window only', () => {
  const t = text('Kp_ap_since_1932.txt');
  const rows = kpRows(t, '2003-10-29', '2003-10-30');
  checkRows(feed('kp'), rows);
  assert.equal(rows.length, 16);
  assert.deepEqual(at(rows, '2003-10-29T06:00:00Z'), ['2003-10-29T06:00:00Z', 9]);
  assert.deepEqual(at(rows, '2003-10-30T18:00:00Z'), ['2003-10-30T18:00:00Z', 9]);
  // The newest lines are preliminary (D = 0) and are not imported.
  assert.deepEqual(kpRows(t, '2026-11-22', '2026-11-22'), []);
  assert.throws(
    () => kpRows('2003 10 29 06.0 07.50 0 0 9.000 400 1\n', '2003-10-29', '2003-10-29'),
    /header/,
  );
});

test('OMNI 1-minute: wind and field by column, fill to null', () => {
  const { wind, mag } = omniRows(text('omni_min202405.asc'), '2024-05-10', '2024-05-10');
  checkRows(feed('wind'), wind);
  checkRows(feed('mag'), mag);
  // 17:00 has no plasma; 17:01 has both.
  assert.deepEqual(at(wind, '2024-05-10T17:00:00Z'), ['2024-05-10T17:00:00Z', null, null, null]);
  assert.deepEqual(at(wind, '2024-05-10T17:01:00Z'), ['2024-05-10T17:01:00Z', 447.4, 14.88, 45156]);
  assert.deepEqual(at(mag, '2024-05-10T17:01:00Z'), ['2024-05-10T17:01:00Z', 4.19, 3.69]);
  // The whole of 29 Oct 2003 06:00 to 06:20 is fill (the L1 plasma instruments were degraded).
  const y2003 = omniRows(text('omni_min200310.asc'), '2003-10-29', '2003-10-29');
  assert.ok(y2003.wind.every((r) => r.slice(1).every((v) => v === null)));
  assert.deepEqual(omniRows(text('omni_min200310.asc'), '2003-10-30', '2003-10-30').wind, []);
  assert.equal(
    urlFor('2003-10'),
    'https://spdf.gsfc.nasa.gov/pub/data/omni/high_res_omni/monthly_1min/omni_min200310.asc',
  );
  assert.throws(() => omniRows('', '2003-10-29', '2003-10-29'), /no OMNI/);
});

test('jobs: one per importer and month, in request order', () => {
  assert.deepEqual(monthsOf('2003-10-19', '2003-11-08'), [
    { ym: '2003-10', from: '2003-10-19', to: '2003-10-31' },
    { ym: '2003-11', from: '2003-11-01', to: '2003-11-08' },
  ]);
  assert.equal(
    nceiUrl(7, 'eps_5m', '1989-11'),
    'https://www.ncei.noaa.gov/data/goes-space-environment-monitor/access/avg/1989/11/goes07/csv/g07_eps_5m_19891101_19891130.csv',
  );
  const lib = loadLibrary();
  const jobs = planJobs(lib.requests, lib.storms);
  assert.equal(new Set(jobs.map((j) => j.key)).size, jobs.length);
  assert.equal(jobs[0].key, '2003-10:ncei_eps:protons:2003-10');
  assert.ok(jobs.some((j) => j.key === '2024-05:seed:protons+dprotons+xrays'));
  assert.equal(jobs.length, 24);
  assert.throws(() => planJobs([{ storm: 'nope', sources: [] }], lib.storms), /does not hold/);
  assert.throws(
    () => planJobs([{ storm: '2003-10', sources: [{ importer: 'ftp' }] }], lib.storms),
    /unknown importer/,
  );
  assert.deepEqual(runsOf(['2003-10-30', '2003-10-28', '2003-10-29', '2003-11-02']), [
    ['2003-10-28', '2003-10-30'],
    ['2003-11-02', '2003-11-02'],
  ]);
});

test('the curated storms and requests are complete and cite catalog entries', () => {
  const { storms, requests } = loadLibrary();
  const refs = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'references.json'), 'utf8'));
  // DECISIONS D10: the four storms of the first release.
  assert.deepEqual(storms.map((s) => s.id).sort(), ['1989-10', '2003-10', '2017-09', '2024-05']);
  for (const s of storms) {
    assert.ok(s.title && s.summary, s.id);
    assert.ok(s.from <= s.to, s.id);
    assert.ok(s.share_t.slice(0, 10) >= s.from && s.share_t.slice(0, 10) <= s.to, `${s.id} share_t`);
    const cited = [...s.refs, ...s.flares.map((f) => f.ref), ...s.protons.map((p) => p.ref), s.kp_max.ref];
    for (const id of cited) assert.ok(refs[id], `${s.id} cites ${id}, which data/references.json lacks`);
    for (const x of [...s.flares, ...s.protons])
      assert.ok(x.t.slice(0, 10) >= s.from && x.t.slice(0, 10) <= s.to);
    assert.ok(
      requests.some((r) => r.storm === s.id),
      `${s.id} is never requested`,
    );
  }
});

/** A small library over the fixtures: one storm of two days, every text importer. */
const SMALL = {
  storms: [
    { id: 't2003', title: 'Test storm', from: '2003-10-28', to: '2003-10-29', protons: [], kp_max: null },
  ],
  requests: [
    {
      storm: 't2003',
      sources: [
        { importer: 'ncei_eps', satellite: 11, hepad: 11 },
        { importer: 'ncei_xrs', satellite: 12 },
        { importer: 'gfz_kp' },
        { importer: 'omni_1min' },
      ],
    },
  ],
};

test('a run imports the days, records provenance, and never writes a day twice', async () => {
  const out = tmp();
  // Our own record of a day wins: a protons day already there is left as it is.
  fs.mkdirSync(path.dirname(dayFile(out, 'protons', '2003-10-28')), { recursive: true });
  fs.writeFileSync(dayFile(out, 'protons', '2003-10-28'), '["2003-10-28T00:00:00Z",1,1,1,1,1,1,1,1]\n');
  const touched = {};
  const r = await runLibrary({ out, now: NOW, touched }, { getText: fixtureFetcher(LIB), library: SMALL });
  assert.deepEqual(r.failed, []);
  assert.equal(r.done.length, 4);
  assert.deepEqual(Object.keys(touched).sort(), ['kp', 'mag', 'protons', 'wind', 'xrays']);
  assert.deepEqual(Object.keys(touched.protons), ['2003-10-29']);
  assert.equal(readDay(out, 'protons', '2003-10-28').length, 1);
  assert.equal(readDay(out, 'protons', '2003-10-29').length, 30);
  assert.equal(readDay(out, 'kp', '2003-10-29').length, 8);

  const prov = JSON.parse(fs.readFileSync(path.join(out, 'archive/protons/provenance.json'), 'utf8'));
  assert.equal(prov.ranges.length, 1);
  const p = prov.ranges[0];
  assert.deepEqual(
    [p.from, p.to, p.storm, p.source, p.satellite],
    ['2003-10-29', '2003-10-29', 't2003', 'ncei_goes_sem', 'GOES-11'],
  );
  assert.equal(p.files.length, 2);
  assert.match(p.files[0].sha256, /^[0-9a-f]{64}$/);
  assert.ok(p.derived.ge500);
  const wind = JSON.parse(fs.readFileSync(path.join(out, 'archive/wind/provenance.json'), 'utf8'));
  assert.equal(wind.ranges[0].shifted_to, 'bow shock');
  const kp = JSON.parse(fs.readFileSync(path.join(out, 'archive/kp/provenance.json'), 'utf8'));
  assert.match(kp.ranges[0].license, /CC BY 4\.0/);

  const state = JSON.parse(fs.readFileSync(path.join(out, 'library/state.json'), 'utf8'));
  assert.equal(state.jobs_done, 4);
  // A second run has nothing to do.
  const again = await runLibrary(
    { out, now: NOW + 300e3, touched: {} },
    { getText: fixtureFetcher(LIB), library: SMALL },
  );
  assert.deepEqual([again.done, again.failed, again.pending], [[], [], 0]);

  // The index marks the imported days, the storm step finds the S4 event, the events file lists it.
  updateIndex({ out, now: NOW, touched });
  const y = JSON.parse(fs.readFileSync(path.join(out, 'archive/protons/2003/index.json'), 'utf8'));
  assert.equal(y.days['2003-10-29'].src, 'backfill');
  assert.equal(y.days['2003-10-28'].src, 'live');
  const { doc } = updateStorms({ out, now: NOW, storms: SMALL.storms });
  const s = doc.episodes.find((e) => e.scale === 'S');
  assert.deepEqual([s.peak.level, s.peak.value, s.storm, s.title], [4, 29500, 't2003', 'Test storm']);
  const events = buildEvents(out, { now: NOW, library: SMALL });
  const ev = events.storms[0];
  assert.equal(ev.status, 'importing');
  assert.deepEqual([ev.feeds.protons.days, ev.feeds.protons.of, ev.feeds.protons.src], [2, 2, 'mixed']);
  assert.equal(ev.feeds.wind.shifted_to, 'bow shock');
  assert.equal(ev.max.S, 4);
  fs.rmSync(out, { recursive: true });
});

test('a failed job waits, doubling, and alerts only after three tries', async () => {
  const out = tmp();
  const lib = {
    storms: SMALL.storms,
    requests: [{ storm: 't2003', sources: [{ importer: 'ncei_xrs', satellite: 99 }] }],
  };
  const go = (now) => runLibrary({ out, now, touched: {} }, { getText: fixtureFetcher(LIB), library: lib });
  const first = await go(NOW);
  assert.equal(first.failed[0].tries, 1);
  assert.match(first.failed[0].error, /HTTP 404/);
  // Within the wait the job is not tried.
  assert.deepEqual((await go(NOW + 60e3)).failed, []);
  const state = () => JSON.parse(fs.readFileSync(path.join(out, 'library/state.json'), 'utf8')).jobs;
  assert.equal(state()['t2003:ncei_xrs:xrays:2003-10'].next, '2026-11-22T12:05:00Z');
  await go(NOW + 300e3);
  assert.equal(state()['t2003:ncei_xrs:xrays:2003-10'].next, '2026-11-22T12:15:00Z');
  await assert.rejects(go(NOW + 900e3), /ncei_xrs.*HTTP 404/);
  // Waiting out its backoff, the job is still failing: the step keeps failing, so the alert does
  // not resolve between tries.
  await assert.rejects(go(NOW + 960e3), /ncei_xrs.*HTTP 404/);
  fs.rmSync(out, { recursive: true });
});

test('on the network a run starts one fetching job, and none past the memory limit', async () => {
  const out = tmp();
  const one = await runLibrary(
    { out, now: NOW, touched: {} },
    { getText: fixtureFetcher(LIB), library: SMALL, networkJobs: 1 },
  );
  assert.deepEqual([one.done.length, one.pending], [1, 3]);
  const none = await runLibrary(
    { out, now: NOW, touched: {} },
    { getText: fixtureFetcher(LIB), library: SMALL, rssLimit: 0 },
  );
  assert.deepEqual([none.done.length, none.pending], [0, 3]);
  fs.rmSync(out, { recursive: true });
});

test('the budget: past it, no further job starts in the same run', async () => {
  const out = tmp();
  const r = await runLibrary(
    { out, now: NOW, touched: {} },
    { getText: fixtureFetcher(LIB), library: SMALL, budgetMs: 0 },
  );
  assert.equal(r.done.length, 1);
  assert.equal(r.pending, 3);
  fs.rmSync(out, { recursive: true });
});

test('an offline run of the job reads <fixtures>/library or leaves the library alone', async () => {
  const empty = tmp();
  const out = tmp();
  const r = await runLibrary({ out, now: NOW, fixtures: empty }, { library: SMALL });
  assert.equal(r.skipped, 'offline');
  assert.equal(fs.existsSync(path.join(out, 'library')), false);
  const r2 = await runLibrary(
    { out, now: NOW, fixtures: path.dirname(LIB), touched: {} },
    { library: SMALL },
  );
  assert.equal(r2.done.length, 4);
  fs.rmSync(out, { recursive: true });
  fs.rmSync(empty, { recursive: true });
});

test('the seed installs the GOES-R days it holds, checked against the manifest', async () => {
  const out = tmp();
  const lib = loadLibrary();
  const only24 = { storms: lib.storms, requests: lib.requests.filter((q) => q.storm === '2024-05') };
  only24.requests = [
    { storm: '2024-05', sources: [{ importer: 'seed', feeds: ['protons', 'dprotons', 'xrays'] }] },
  ];
  const touched = {};
  const r = await runLibrary(
    { out, now: NOW, touched },
    { library: only24, getText: () => assert.fail('no network') },
  );
  assert.deepEqual(r.failed, []);
  assert.equal(Object.keys(touched.dprotons).length, 14);
  const prov = JSON.parse(fs.readFileSync(path.join(out, 'archive/protons/provenance.json'), 'utf8'));
  assert.equal(prov.ranges[0].satellite, 'GOES-16');
  assert.equal(prov.ranges[0].from, '2024-05-03');
  assert.equal(prov.ranges[0].to, '2024-05-16');
  assert.match(prov.ranges[0].files[0].upstream[0].url, /sci_sgps-l2-avg5m_g16_d20240503/);

  // A seed file that does not match its manifest is refused.
  const seed = tmp();
  fs.cpSync(path.join(REPO, 'services/ingest/library/seed'), seed, { recursive: true });
  fs.writeFileSync(path.join(seed, 'xrays/2024/2024-05-11.ndjson.gz'), 'not gzip');
  const out2 = tmp();
  const bad = await runLibrary({ out: out2, now: NOW, touched: {} }, { library: only24, seedDir: seed });
  assert.match(bad.failed[0].error, /sha256/);
  for (const d of [out, out2, seed]) fs.rmSync(d, { recursive: true });
});

test('checks against the curated numbers pass on the imported fixtures', async () => {
  const out = tmp();
  await runLibrary({ out, now: NOW, touched: {} }, { getText: fixtureFetcher(LIB), library: SMALL });
  const storm = loadLibrary().storms.find((s) => s.id === '2003-10');
  const checks = verifyStorm(out, {
    ...storm,
    kp_max: { value: 9, t: ['2003-10-29T06:00:00Z'], ref: 'gfz_kp' },
    to: '2003-10-29',
  });
  assert.deepEqual(
    checks.map((c) => c.ok),
    [true, true],
  );
  // A listed peak the record does not reproduce fails.
  const wrong = verifyStorm(out, {
    ...storm,
    protons: [{ ...storm.protons[0], ge10_pfu: 20000 }],
    kp_max: null,
  });
  assert.equal(wrong[0].ok, false);
  fs.rmSync(out, { recursive: true });
});

test('episodes inside a curated window are named after it; others are not', () => {
  const storms = [{ id: '2003-10', title: 'Halloween storms, 2003', from: '2003-10-19', to: '2003-11-08' }];
  const ep = { id: 'S-20031028T1215Z', start: '2003-10-28T12:15:00Z' };
  assert.deepEqual(withStorm(ep, storms), { ...ep, storm: '2003-10', title: 'Halloween storms, 2003' });
  const live = { id: 'G-20261119T0000Z', start: '2026-11-19T00:00:00Z', storm: 'old', title: 'old' };
  assert.deepEqual(withStorm(live, storms), { id: live.id, start: live.start });
});

test('events.json is rewritten only when something but its time changed; the job writes it', async () => {
  const out = tmp();
  const a = updateEvents({ out, now: NOW, library: SMALL });
  const b = updateEvents({ out, now: NOW + 300e3, library: SMALL });
  assert.equal(b.generated, a.generated);
  assert.equal(a.storms[0].status, 'pending');
  fs.rmSync(out, { recursive: true });
  // An offline run of the whole job over fixtures without a library leaves it pending.
  const up = tmp();
  for (const f of FEEDS)
    fs.copyFileSync(path.join(HERE, 'fixtures', `${f.id}.json`), path.join(up, `${f.id}.json`));
  const out2 = tmp();
  // Without the history step, which has its own tests and would spend its 30 s here.
  const steps = (await import('../post.mjs')).POST_STEPS.filter((s) => s.id !== 'history');
  const { status } = await run({ out: out2, fixtures: up, now: NOW, steps });
  assert.equal(status.steps.library.error, null);
  const ev = JSON.parse(fs.readFileSync(path.join(out2, 'archive/events.json'), 'utf8'));
  assert.deepEqual(
    ev.storms.map((s) => s.status),
    ['pending', 'pending', 'pending', 'pending'],
  );
  assert.equal(Object.keys(IMPORTERS).length, 6);
  for (const d of [up, out2]) fs.rmSync(d, { recursive: true });
});
