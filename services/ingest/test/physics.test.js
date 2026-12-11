/**
 * Dose now: the physics derive.mjs runs (physics.mjs), on the recorded feeds and on a recorded
 * solar particle event.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FEEDS } from '../feeds.mjs';
import { run, fixtureFile } from '../run.mjs';
import { appendArchive } from '../store.mjs';
import { updateDerived, revOf, LATEST } from '../derive.mjs';
import { POST_STEPS } from '../post.mjs';
import { updateHistory } from '../history.mjs';
import {
  createPhysics,
  physicsFiles,
  PLACES,
  DOSE_FLAGS,
  ACR_FLAG_PHI,
  sig,
  sepEnvelope,
  protonRows,
} from '../physics.mjs';
import { scenarioInputs } from '../../../apps/shared/inputs/inputs.js';
import { FLAGS } from '../../../apps/shared/inputs/flags.js';
import * as SR from '../../../model/index.js';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../../..');
const FIX = path.join(HERE, 'fixtures');
const readRepo = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const readJ = (dir, rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8'));
const SHIELD = readRepo('data/shield_data.json');
const ORBITS = readRepo('data/orbit_data.json');
const MODELS = readRepo('data/models.json');
const REFS = readRepo('data/references.json');
const G2003 = readRepo('apps/shared/test/fixtures/goes-2003-10.json');
const PROTONS = FEEDS.find((f) => f.id === 'protons');
/** The recorded wind fixture ends at 18:19 on 2026-11-18; the job runs two minutes later. */
const NOW = Date.parse('2026-11-18T18:21:00Z');
const MIN = 60e3,
  HOUR = 3600e3;

const physics = createPhysics();
/** The job's steps, with the history step held to one five-minute step a run instead of 30 s. */
const STEPS = POST_STEPS.map((s) =>
  s.id === 'history' ? { ...s, run: (ctx) => updateHistory(ctx, { budgetMs: 0 }) } : s,
);
const INPUT_KEYS = ['phi', 'kp', 'protons', 'solar', 'wind'];

test('the job runs offline on the recorded fixtures as they are named, and publishes dose now', async () => {
  const out = tmp('physics-run-');
  // The recorded set is named by feed id; --fixtures reads it without renaming.
  const { summary, status } = await run({ out, fixtures: FIX, now: NOW, steps: STEPS });
  assert.ok(Object.values(status.feeds).every((s) => !s.error));
  assert.equal(status.steps.derive.error, null);
  assert.equal(status.steps.history.error, null);

  const doc = readJ(out, LATEST);
  // Every input says what it is.
  for (const k of INPUT_KEYS) {
    const i = doc.inputs[k];
    assert.ok(i, `input ${k}`);
    assert.ok('value' in i && typeof i.measured === 'boolean' && typeof i.basis === 'string', k);
  }
  assert.deepEqual(
    [doc.inputs.phi.value, doc.inputs.phi.measured, doc.inputs.phi.month],
    [908, false, '2025-12'],
  );
  // The newest 1-minute estimate (17:41 to 18:20), which is later than the last 3-hour index.
  assert.deepEqual([doc.inputs.kp.value, doc.inputs.kp.measured], [0.67, true]);
  assert.deepEqual([doc.inputs.solar.value, doc.inputs.solar.measured], ['min', false]);
  assert.equal(doc.inputs.protons.measured, true);
  assert.equal(doc.inputs.sep, null);
  // The newest wind row with a speed.
  assert.equal(doc.inputs.wind.t, '2026-11-18T18:18:00Z');
  assert.equal(typeof doc.inputs.wind.value, 'number');

  assert.deepEqual(Object.keys(doc.places), ['iss', 'deep', 'geo']);
  for (const [id, p] of Object.entries(doc.places)) {
    assert.ok(p.mGy_day > 0 && p.mSv_day > 0, id);
    assert.ok(p.range.mGy[0] <= p.mGy_day && p.mGy_day <= p.range.mGy[1], `${id} mGy range`);
    assert.ok(p.range.mSv[0] <= p.mSv_day && p.mSv_day <= p.range.mSv[1], `${id} mSv range`);
    // The comparisons point both ways (data/models.json dose_now): no bias is claimed.
    assert.equal(p.bias, null);
    assert.equal(p.sep, null);
    for (const f of p.flags) assert.ok(FLAGS[f], `${id}: flag ${f} has words`);
  }
  // The measurements beside the ISS value, each with its own source.
  assert.deepEqual(doc.places.iss.measured.refs, ['berger_2016', 'berger_2017']);
  for (const f of doc.flags) assert.ok(FLAGS[f], `flag ${f} has words`);
  assert.ok(doc.flags.includes('acr_uncertain'), 'phi 908 MV is above the ACR flag');
  assert.equal(doc.expect.dose_now, MODELS.models.find((m) => m.id === 'dose_now').expect);
  for (const r of doc.refs) assert.ok(REFS.refs?.[r] ?? REFS[r], `reference ${r}`);

  // The summary carries the card's places and the inputs the browser's live scenario needs.
  const d = summary.derived;
  assert.deepEqual(Object.keys(d), ['t', 'valid_until', 'rev', 'iss', 'deep', 'inputs', 'flags']);
  assert.deepEqual(d.iss, [
    doc.places.iss.mGy_day,
    doc.places.iss.mSv_day,
    null,
    null,
    doc.places.iss.range.mSv,
  ]);
  assert.deepEqual(d.inputs, {
    phi: [908, 'monthly', '2025-12'],
    kp: [0.67, 'swpc_1m_estimate', '2026-11-18T18:20:00Z'],
    sep: null,
    solar: 'min',
  });
  assert.ok(JSON.stringify(d).length < 600, 'the summary entry stays small');

  // One history row, as wide as its declared fields.
  const rows = fs
    .readFileSync(path.join(out, 'derived/2026/2026-11-18.ndjson'), 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].length, doc.history.fields.length);
  assert.deepEqual(rows[0].slice(2, 8), [908, 'monthly', 0.67, 'swpc_1m_estimate', 0, null]);

  // The archive index points at dose now and lists its history days on the next run.
  await run({ out, fixtures: FIX, now: NOW + 5 * MIN, steps: STEPS });
  const index = readJ(out, 'archive/index.json');
  assert.equal(index.catalog, 'archive/events.json');
  assert.equal(index.derived.latest, LATEST);
  assert.deepEqual(index.derived.fields, doc.history.fields);
  assert.deepEqual(
    [index.derived.first, index.derived.last, index.derived.days],
    ['2026-11-18', '2026-11-18', 1],
  );
  // The history step indexes the live day under its revision, and has the closed days to build.
  assert.equal(index.derived.rev, doc.model.rev);
  assert.ok(index.derived.pending > 0);
  const day = readJ(out, 'derived/2026/index.json').days['2026-11-18'];
  assert.deepEqual([day.n, day.rev, day.built], [1, doc.model.rev, 'live']);
  fs.rmSync(out, { recursive: true });
});

test('a fixture file stands for an upstream file by its upstream name, else by its feed id', () => {
  const dir = tmp('physics-fix-');
  const url = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
  assert.equal(fixtureFile(dir, url, 'kp'), path.join(dir, 'kp.json'));
  fs.writeFileSync(path.join(dir, 'noaa-planetary-k-index.json'), '[]');
  assert.equal(fixtureFile(dir, url, 'kp'), path.join(dir, 'noaa-planetary-k-index.json'));
  fs.rmSync(dir, { recursive: true });
});

test("at the explorer's defaults the places are the 3D view's dose strip numbers", () => {
  // architecture.md 7.1: phi 600 MV, Kp 2, solar minimum; ISS interior, GEO and 1 AU behind 10 g/cm².
  const inputs = {
    t: '2026-11-22T21:00:00Z',
    phi: { value: 600 },
    kp: { value: 2 },
    solar: { value: 'min' },
    sep: null,
    flags: [],
  };
  const { places } = physics.doseNow(inputs);
  assert.deepEqual(
    PLACES.map((p) => [p.id, places[p.id].mGy_day, places[p.id].mSv_day]),
    [
      ['iss', 0.314, 0.528],
      ['deep', 0.368, 1.21],
      ['geo', 1.28, 1.81],
    ],
  );
});

/** Feed documents during the October 2003 event at t: the protons of the last 24 hours, Kp 9. */
function eventDocs(t) {
  const rows = G2003.rows.filter((r) => Date.parse(r[0]) <= t && Date.parse(r[0]) > t - 24 * HOUR);
  return {
    protons: { fields: PROTONS.fields, rows, newest: rows[rows.length - 1][0] },
    kp: { fields: [{ name: 'kp', unit: '1' }], rows: [['2003-10-29T06:00:00Z', 9]] },
  };
}

/** A live directory whose archive holds the recorded October 2003 protons. */
function eventArchive() {
  const out = tmp('physics-2003-');
  appendArchive(out, PROTONS, G2003.rows);
  return out;
}

test('during an event the start and its quiet day come from the archive, past the window', () => {
  assert.deepEqual(
    PROTONS.fields.map((f) => f.name),
    G2003.fields,
  );
  const t = Date.parse('2003-10-29T06:15:00Z');
  const docs = eventDocs(t);
  const snap = {
    t: '2003-10-29T06:15:00Z',
    feeds: {
      protons: { fields: G2003.fields, rows: docs.protons.rows },
      kp: { fields: ['kp'], rows: docs.kp.rows },
    },
  };
  const archive = {
    rows: (feed, from, to) =>
      G2003.rows.filter((r) => feed === 'protons' && Date.parse(r[0]) >= from && Date.parse(r[0]) <= to),
  };
  const withArchive = physics.inputsAt(snap, { archive });
  // NOAA's start for this event is 2003-10-28 12:15; the window began after the day before it.
  assert.equal(withArchive.sep.since, '2003-10-28T12:15:00Z');
  assert.ok(!withArchive.flags.some((f) => /background_partial|no_background/.test(f)));
  assert.ok(protonRows(snap, { archive }, t).rows.length > docs.protons.rows.length);
  // Without the archive the quiet day is missing, and the flags say so.
  const windowOnly = physics.inputsAt(snap, {});
  assert.ok(windowOnly.flags.some((f) => /background_partial|no_background/.test(f)));
});

test('Kp of an imported day is named as GFZ definitive', () => {
  const snap = (imported) => ({
    t: '2003-10-29T07:00:00Z',
    feeds: { kp: { fields: ['kp'], rows: [['2003-10-29T06:00:00Z', 9]], ...(imported ? { imported } : {}) } },
  });
  const own = physics.inputsAt(snap(null), {}).kp;
  assert.deepEqual([own.value, own.src, own.basis], [9, 'swpc_3h', 'SWPC planetary Kp']);
  const gfz = physics.inputsAt(snap({ source: 'gfz_kp' }), {}).kp;
  assert.deepEqual(
    [gfz.value, gfz.src, gfz.basis, gfz.license],
    [9, 'gfz_definitive', 'GFZ Potsdam definitive Kp', 'cite'],
  );
});

test("the server's event dose is the model's for the same scenario, as the browser would build it", () => {
  const t = Date.parse('2003-10-29T06:15:00Z');
  const snap = {
    t: '2003-10-29T06:15:00Z',
    feeds: {
      protons: { fields: G2003.fields, rows: G2003.rows },
      kp: { fields: ['kp'], rows: [['2003-10-29T06:00:00Z', 9]] },
    },
  };
  const inputs = physics.inputsAt(snap, {});
  assert.ok(inputs.sep && inputs.sep.band, 'a Band fit');
  const { places, flags } = physics.doseNow(inputs);
  for (const f of ['sep_unvalidated', 'storm_cutoffs', 'sep_ge500_limit']) assert.ok(flags.includes(f), f);

  // The 3D view's probe at the ISS (apps/viz3d/src/probe.js) with the server's inputs.
  const day = Math.floor(t / 86400e3) * 86400e3 + 43200e3;
  const sc = {
    ...scenarioInputs(inputs),
    where: 'orbit',
    orbit: ORBITS.orbits.find((o) => o.key === 'c_400_51.6'),
    EP: ORBITS.EP,
    EE: ORBITS.EE,
    openL5: true,
    acr: true,
    trappedCorr: false,
    neutronModel: 'ogo6',
    jovian: true,
    dateMs: day,
  };
  const total = SR.orbitDose(SR.evaluate(sc), SR.ISS_INTERIOR.id, SHIELD);
  const iss = places.iss;
  const sum = (steady, perH) => steady + (perH * 24) / 1000;
  assert.ok(Math.abs(sum(iss.mSv_day, iss.sep.uSv_h) / total.mSv - 1) < 0.005, 'dose equivalent');
  assert.ok(Math.abs(sum(iss.mGy_day, iss.sep.uGy_h) / total.mGy - 1) < 0.005, 'absorbed dose');

  // The SEP range spans the spectra the measurement allows, then the registry's factors.
  assert.equal(iss.sep.spectra, 1 + sepEnvelope(inputs.sep).length);
  assert.ok(iss.sep.range.uSv_h[0] <= iss.sep.uSv_h && iss.sep.uSv_h <= iss.sep.range.uSv_h[1]);
  // Deep space is far above the ISS during an event: no geomagnetic shield, no Earth shadow.
  assert.ok(places.deep.sep.uSv_h > 10 * iss.sep.uSv_h);

  // For the history (history.mjs) the other spectra are skipped: the row is the same.
  const hist = physics.doseNow(inputs, { history: true });
  assert.equal(hist.places.iss.sep.spectra, 1);
  const rowOf = (res) => physics.row({ inputs, places: res.places, flags: res.flags });
  assert.deepEqual(rowOf(hist), rowOf({ places, flags }));
  const r = rowOf(hist);
  assert.equal(r.length, physics.fields.length);
  assert.deepEqual(r.slice(-2), ['2003-10-28T12:15:00Z', null]);
});

test('the dose since the event began: trapezoids over the runs, a gap left out and flagged', async () => {
  const out = eventArchive();
  const rev = revOf(physics.files);
  const t0 = Date.parse('2003-10-29T06:15:00Z');
  const step = (t) => updateDerived({ out, now: t, docs: eventDocs(t), revision: 'test' }, { physics, rev });

  await step(t0);
  let doc = readJ(out, LATEST);
  const first = doc.places.deep.sep;
  assert.equal(first.since, '2003-10-28T12:15:00Z');
  assert.equal(first.event_mSv, 0);
  assert.equal(first.counted_from, '2003-10-29T06:15:00Z');
  // The record began 18 hours into the event: the early part is missing, and the flag says so.
  assert.ok(doc.flags.includes('sep_event_partial'));

  await step(t0 + 5 * MIN);
  doc = readJ(out, LATEST);
  const second = doc.places.deep.sep;
  const want = (((first.uSv_h + second.uSv_h) / 2) * (5 / 60)) / 1000;
  assert.ok(Math.abs(second.event_mSv / want - 1) < 0.01, `${second.event_mSv} vs ${want}`);
  assert.ok(!doc.flags.includes('sep_event_gap'));

  // The job misses half an hour: those minutes are not counted.
  await step(t0 + 35 * MIN);
  doc = readJ(out, LATEST);
  assert.equal(doc.places.deep.sep.event_mSv, second.event_mSv);
  assert.ok(doc.flags.includes('sep_event_gap'));

  const summary = (await import('../post.mjs')).POST_STEPS.find((s) => s.id === 'derive').summary;
  const d = summary({ out, now: t0 + 36 * MIN }).derived;
  assert.deepEqual(d.deep, [
    doc.places.deep.mGy_day,
    doc.places.deep.mSv_day,
    doc.places.deep.sep.uSv_h,
    doc.places.deep.sep.event_mSv,
    doc.places.deep.range.mSv,
  ]);
  // From when the card says the event dose is counted.
  assert.equal(d.inputs.sep.counted_from, doc.places.deep.sep.counted_from);
  assert.deepEqual(Object.keys(d.inputs.sep), ['since', 'counted_from', 'band', 'tail']);
  assert.deepEqual(d.inputs.sep.band, doc.inputs.sep.band);
  fs.rmSync(out, { recursive: true });
});

test('a run with the event on but no spectrum carries the count over; it does not restart it', () => {
  const t0 = Date.parse('2003-10-29T06:15:00Z');
  const snap = {
    t: '2003-10-29T06:15:00Z',
    feeds: {
      protons: { fields: G2003.fields, rows: eventDocs(t0).protons.rows },
      kp: { fields: ['kp'], rows: [['2003-10-29T06:00:00Z', 9]] },
    },
  };
  const archive = {
    rows: (feed, from, to) =>
      G2003.rows.filter((r) => feed === 'protons' && Date.parse(r[0]) >= from && Date.parse(r[0]) <= to),
  };
  const inputs = physics.inputsAt(snap, { archive });
  const res = physics.doseNow(inputs, { history: true });
  // A modeled run, and the same run as one whose channels did not describe a spectrum.
  const modeled = (since) => ({
    inputs: { ...inputs, sep: { ...inputs.sep, since } },
    places: res.places,
    flags: res.flags,
  });
  const unmodeled = (since) => {
    const places = structuredClone(res.places);
    for (const p of Object.values(places)) p.sep = null;
    return {
      inputs: { ...inputs, sep: { ...inputs.sep, since, spectrum: null } },
      places,
      flags: [...res.flags, 'sep_not_modeled'],
    };
  };
  const since = inputs.sep.since;
  const deep = (c) => c.places.deep.sep;

  const a = physics.carry(modeled(since), null, t0);
  const b = physics.carry(modeled(since), a.carry, t0 + 5 * MIN);
  assert.ok(deep(b).event_mSv > 0);
  // Five minutes without a spectrum: no rate now, and the count is carried, not dropped.
  const c = physics.carry(unmodeled(since), b.carry, t0 + 10 * MIN);
  assert.equal(c.places.deep.sep, null);
  assert.deepEqual(c.carry, b.carry);
  // The next modeled run integrates across it from the last modeled run, ten minutes.
  const d = physics.carry(modeled(since), c.carry, t0 + 15 * MIN);
  const rate = deep(b).uSv_h;
  const want = deep(b).event_mSv + (rate * (10 / 60)) / 1000;
  assert.ok(Math.abs(deep(d).event_mSv / want - 1) < 0.01, `${deep(d).event_mSv} vs ${want}`);
  assert.equal(deep(d).counted_from, '2003-10-29T06:15:00Z');
  assert.ok(!d.flags.includes('sep_event_gap'));

  // Half an hour without a spectrum is a gap: not counted, flagged, and still not a restart.
  let carried = d.carry;
  for (let m = 20; m <= 45; m += 5) carried = physics.carry(unmodeled(since), carried, t0 + m * MIN).carry;
  const e = physics.carry(modeled(since), carried, t0 + 50 * MIN);
  assert.equal(deep(e).event_mSv, deep(d).event_mSv);
  assert.equal(deep(e).counted_from, '2003-10-29T06:15:00Z');
  assert.ok(e.flags.includes('sep_event_gap'));

  // An event first seen without a spectrum: the record starts at that run, so a spectrum that
  // comes 35 minutes later is a gap in the count, not a record that began late.
  const s2 = '2003-10-29T06:05:00Z';
  const f = physics.carry(unmodeled(s2), null, t0);
  assert.equal(f.carry.from, '2003-10-29T06:15:00Z');
  const g = physics.carry(modeled(s2), f.carry, t0 + 35 * MIN);
  assert.equal(deep(g).event_mSv, 0);
  assert.equal(deep(g).counted_from, '2003-10-29T06:15:00Z');
  assert.ok(!g.flags.includes('sep_event_partial'));
  assert.ok(g.flags.includes('sep_event_gap'));
  // The event over: nothing to carry.
  assert.equal(
    physics.carry({ ...modeled(since), inputs: { ...inputs, sep: null } }, e.carry, t0).carry,
    null,
  );
});

test('the memo key ignores the time of day, the wind and the proton reading; a new day evaluates again', () => {
  const base = {
    t: '2026-11-22T10:00:00Z',
    phi: { value: 908, age_days: 300 },
    kp: { value: 2, t: '2026-11-22T09:00:00Z' },
    protons: { value: 0.3 },
    solar: { value: 'min' },
    sep: null,
    wind: { value: 400, t: '2026-11-22T09:59:00Z' },
    flags: [],
  };
  const later = {
    ...base,
    t: '2026-11-22T23:55:00Z',
    phi: { ...base.phi, age_days: 301 },
    protons: { value: 0.4 },
    wind: { value: 420, t: '2026-11-22T23:54:00Z' },
  };
  assert.deepEqual(physics.keyOf(later), physics.keyOf(base));
  assert.notDeepEqual(physics.keyOf({ ...base, t: '2026-11-23T00:00:00Z' }), physics.keyOf(base));
  assert.notDeepEqual(physics.keyOf({ ...base, kp: { value: 2.33 } }), physics.keyOf(base));
});

test('rounding: three digits for values, two outward for ranges', () => {
  assert.deepEqual(
    [
      sig(0.41749),
      sig(1234.5),
      sig(0),
      sig(0.1949, 2, -1),
      sig(0.4501, 2, 1),
      sig(1240, 2, 1),
      sig(0.19, 2, -1),
    ],
    [0.417, 1230, 0, 0.19, 0.46, 1300, 0.19],
  );
});

test('the spectra a measurement allows: the points joined, and the >=500 MeV limit taken as a point', () => {
  const channels = {
    ge5: { J: 1e5, point: true },
    ge10: { J: 5e4, point: true },
    ge30: { J: 1e4, point: true },
    ge100: { J: 1e3, point: true },
    ge500: { J: 50, point: false },
  };
  const band = { spectrum: { kind: 'band', band: [1e5, 1, 5, 0.1] }, channels, tail: 'limit' };
  const env = sepEnvelope(band);
  assert.equal(env.length, 2);
  assert.deepEqual(
    env[0].table.map((r) => r[0]),
    [5, 10, 30, 100],
  );
  assert.deepEqual(
    env[1].table.map((r) => r[0]),
    [5, 10, 30, 100, 500],
  );
  // A table in use is not counted twice.
  assert.equal(sepEnvelope({ ...band, spectrum: env[0], tail: 'point' }).length, 0);
  assert.deepEqual(sepEnvelope(null), []);
});

test('flags, the ACR threshold and the revision files hold to their owners', () => {
  for (const f of DOSE_FLAGS) assert.ok(FLAGS[f] && FLAGS[f].about === 'dose', f);
  const acr = (phi) =>
    SR.evaluate({ where: 'ip', r_AU: 1, phi, kp: 2, solar: 'min' }).flags.some((x) => /^ACRs are/.test(x));
  assert.equal(acr(ACR_FLAG_PHI + 1), true);
  assert.equal(acr(ACR_FLAG_PHI), false);
  const files = physicsFiles();
  for (const f of [
    'model/src/targets.js',
    'apps/shared/inputs/sepfit.js',
    'data/models.json',
    'services/ingest/physics.mjs',
  ])
    assert.ok(files.includes(f), f);
  for (const f of files) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.match(revOf(files), /^r-[0-9a-f]{12}$/);
  const entry = MODELS.models.find((m) => m.id === 'dose_now');
  assert.deepEqual(entry.range, { mSv: [0.7, 2], mGy: [0.7, 1.2] });
});
