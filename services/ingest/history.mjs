#!/usr/bin/env node
/**
 * The dose-now history over the archive: the model run for the past the archive holds, the storm
 * library and our own record alike, and run again whenever the model revision changes.
 *
 *   node services/ingest/history.mjs --out DIR [--all] [--storm ID] [--budget S] [--sep-extract DIR]
 *
 * --all          no time budget: build every stale day now (a developer machine)
 * --storm        only the days of one library storm
 * --budget       seconds of work (default 30, the job's)
 * --sep-extract  then write the solar particle event spectra of the library storms to DIR, the
 *                input of the SEP validation (engine/validation/run_validation.py)
 *
 * The five-minute job runs it as the post step after dose now (post.mjs). It replays the archive
 * through the live step itself: at every five-minute mark of a day it builds the snapshot a live
 * run at that moment would have seen (each feed's window, keepHours long, from the day files) and
 * calls derive.mjs runStep with the same physics, memo, event carry and row rule. A rebuilt day is
 * therefore the day the live job would have written: a row per change of inputs and at least
 * hourly, which is every five minutes during a solar particle event (its spectrum changes each
 * point) and about hourly outside one. Two differences, neither in a row's meaning: Kp is that of
 * the three-hour interval holding the moment, which the record holds once the interval has closed
 * (apps/shared/inputs/kp.js), where a live run had the estimate; and the physics is told it works
 * for the history (ctx.history), so it skips the spectra that only widen derived.json's SEP range,
 * which no row carries.
 *
 * Which days, in this order:
 *
 *   1. library storms, in the order of library/requests.json, once their import is complete
 *      (archive/events.json `status`), each from the first day of its window
 *   2. our own record, closed days only (today belongs to the live step), newest run of days first
 *
 * A day is stale, and rebuilt, when it has no history; when any row has another `rev` (a deploy
 * changed the physics: live rows switch at once, history follows here); when the history step
 * built it from archive days that have changed since; or, for a day the live step wrote, when it
 * holds a gap longer than GAP_MAX_MS (the job was down). Days are built in order within a run of
 * stale days, so the dose since an event began accumulates from its start: when an event is on at
 * the first stale day, the build starts at the event's start (at most sepLookbackDays back) and
 * writes nothing before the first stale day.
 *
 * Each day file is replaced whole, by rename, once its last step has run. A run works until its
 * budget (BUDGET_MS, our choice: as the library step's, a tenth of the cadence) is spent and keeps
 * its place, with the rows of the day in progress, in derived/history.json, so the next run
 * continues where this one stopped. Cost, measured on a laptop: about 3 s for a quiet day (288
 * snapshots, a few evaluations) and about 40 s for a day with an event on (an evaluation every
 * five minutes); the four library storms, 74 days of which 37 hold an event, take about 25
 * minutes, about 50 runs of the job.
 *
 * derived/YYYY/index.json lists each history day: rows, bytes, first and last row, `rev` (and
 * `revs` when a day holds several), who built it (`live` or `history`), the longest gap in
 * minutes, and for a built day the archive days it read. The history step keeps it, for the days
 * it writes and the days the live step appended to.
 */
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { FEEDS } from './feeds.mjs';
import { readJSON, writeAtomic, writeIfChanged, parseRows, dayFile } from './store.mjs';
import {
  runStep,
  revOf,
  revision as codeRevision,
  loadPhysics,
  historyFile,
  HEARTBEAT_MS,
} from './derive.mjs';
import { loadLibrary } from './library/run.mjs';
import { CONVENTIONS as C, RULES } from '../../apps/shared/inputs/conventions.js';
import { protonSeries, eventAt, events } from '../../apps/shared/inputs/sepfit.js';

export const STEP_MS = 5 * 60e3;
export const BUDGET_MS = 30e3;
/** A day the live step wrote is rebuilt when it lacks rows this long: three missed runs past the heartbeat. */
export const GAP_MAX_MS = HEARTBEAT_MS + 15 * 60e3;
export const STATE = 'derived/history.json';
/** The feeds a snapshot holds: what the dose-now physics reads. */
export const INPUT_FEEDS = ['protons', 'kp', 'kp1m', 'wind'];
/** The archive days whose content decides a day's rows (the wind is shown, never used). */
export const SOURCE_FEEDS = ['protons', 'kp', 'kp1m'];

const DAY = 86400e3;
const DAY_RE = /^\d{4}-\d\d-\d\d$/;
const DAY_FILE_RE = /^(\d{4}-\d\d-\d\d)\.ndjson$/;
const iso = (ms) => new Date(Math.floor(ms / 1e3) * 1e3).toISOString().replace('.000Z', 'Z');
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayMs = (d) => Date.parse(`${d}T00:00:00Z`);
const FEED = Object.fromEntries(FEEDS.map((f) => [f.id, f]));
const listDir = (dir) => {
  try {
    return fs.readdirSync(dir);
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
};

/**
 * An archive reader that parses each day file once: rows(feed, fromMs, toMs) as derive.mjs
 * archiveReader gives them, sorted by time. imported(feed, day): the provenance range holding an
 * imported day (archive/<feed>/provenance.json), or null for our own record. forget(beforeMs)
 * drops the days before a time.
 */
export function cachedArchive(out) {
  const days = new Map();
  const prov = new Map();
  const load = (feed, day) => {
    const k = `${feed}/${day}`;
    if (!days.has(k)) {
      let rows = [];
      try {
        rows = parseRows(fs.readFileSync(dayFile(out, feed, day), 'utf8')).rows;
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
      days.set(
        k,
        rows.map((r) => [Date.parse(r[0]), r]).sort((a, b) => a[0] - b[0]),
      );
    }
    return days.get(k);
  };
  return {
    rows(feedId, fromMs, toMs) {
      if (!FEED[feedId]) throw new Error(`no feed ${feedId}`);
      const out = [];
      for (let d = dayMs(isoDay(fromMs)); d <= toMs; d += DAY)
        for (const [ms, r] of load(feedId, isoDay(d))) if (ms >= fromMs && ms <= toMs) out.push(r);
      return out;
    },
    imported(feedId, day) {
      if (!prov.has(feedId)) {
        const doc = readJSON(path.join(out, 'archive', feedId, 'provenance.json'), null);
        prov.set(feedId, (doc && Array.isArray(doc.ranges) && doc.ranges) || []);
      }
      return prov.get(feedId).find((r) => day >= r.from && day <= r.to) || null;
    },
    forget(beforeMs) {
      const cut = isoDay(beforeMs);
      for (const k of days.keys()) if (k.slice(k.indexOf('/') + 1) < cut) days.delete(k);
    },
  };
}

/**
 * The snapshot a live run at t would have seen: each input feed's rows over its window (keepHours)
 * up to t, from the archive. A feed with no rows there is absent, as a feed without a document is.
 * A feed whose day at t was imported carries `imported`: { source, product, satellite } of its
 * provenance range, so the physics can name the archive its values come from.
 */
export function snapshotAt(arch, t) {
  const feeds = {};
  for (const id of INPUT_FEEDS) {
    const f = FEED[id];
    const rows = arch.rows(id, t - f.keepHours * 3600e3, t);
    if (!rows.length) continue;
    feeds[id] = {
      fields: f.fields.map((x) => x.name),
      units: f.fields.map((x) => x.unit),
      newest: rows[rows.length - 1][0],
      valid_until: null,
      rows,
    };
    const imp = arch.imported ? arch.imported(id, isoDay(t)) : null;
    if (imp) feeds[id].imported = { source: imp.source, product: imp.product, satellite: imp.satellite };
  }
  return { t: iso(t), feeds };
}

/** What a history day's rows say about it: { n, first, last, rev, revs?, gap_min }. */
export function dayStats(rows, day) {
  const ts = rows.map((r) => Date.parse(r[0])).sort((a, b) => a - b);
  const revs = [...new Set(rows.map((r) => r[1]))];
  let gap = 0,
    prev = dayMs(day);
  for (const t of ts) {
    gap = Math.max(gap, t - prev);
    prev = t;
  }
  gap = Math.max(gap, dayMs(day) + DAY - prev);
  const e = {
    n: rows.length,
    first: rows.length ? iso(ts[0]) : null,
    last: rows.length ? iso(ts[ts.length - 1]) : null,
    rev: rows.length ? rows[rows.length - 1][1] : null,
    gap_min: Math.round(gap / 60e3),
  };
  if (revs.length > 1) e.revs = revs;
  return e;
}

/** The archive days a history day was built from: bytes of each source feed's day file, or 0. */
export function sourcesOf(out, day) {
  const s = {};
  for (const f of SOURCE_FEEDS) {
    try {
      s[f] = fs.statSync(dayFile(out, f, day)).size;
    } catch {
      s[f] = 0;
    }
  }
  return s;
}

const indexFile = (out, y) => path.join(out, 'derived', y, 'index.json');

/**
 * Every history day's entry, after recounting the day files whose size no longer matches their
 * entry (the live step appended to them, or an operator removed one). Rewrites the per-year index
 * files that changed. Returns Map(day -> entry).
 */
export function refreshIndex(out) {
  const all = new Map();
  for (const y of listDir(path.join(out, 'derived')).filter((d) => /^\d{4}$/.test(d))) {
    const prev = readJSON(indexFile(out, y), null);
    const days = { ...((prev && prev.v === 1 && prev.days) || {}) };
    const present = new Set();
    for (const name of listDir(path.join(out, 'derived', y))) {
      const m = DAY_FILE_RE.exec(name);
      if (!m || !m[1].startsWith(y)) continue;
      const day = m[1];
      present.add(day);
      const file = path.join(out, 'derived', y, name);
      const bytes = fs.statSync(file).size;
      if (days[day] && days[day].bytes === bytes) continue;
      const { rows } = parseRows(fs.readFileSync(file, 'utf8'));
      // A file that changed under an entry was appended to by the live step.
      days[day] = { ...dayStats(rows, day), bytes, built: 'live' };
    }
    for (const d of Object.keys(days)) if (!present.has(d)) delete days[d];
    writeIndexYear(out, y, days);
    for (const [d, e] of Object.entries(days)) all.set(d, e);
  }
  return all;
}

function writeIndexYear(out, y, days) {
  const sorted = Object.fromEntries(Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1)));
  if (!Object.keys(sorted).length) return fs.rmSync(indexFile(out, y), { force: true });
  fs.mkdirSync(path.dirname(indexFile(out, y)), { recursive: true });
  writeIfChanged(indexFile(out, y), JSON.stringify({ v: 1, year: +y, days: sorted }));
}

/** Set one day's entry in its year's index. */
function setEntry(out, day, entry) {
  const y = day.slice(0, 4);
  const prev = readJSON(indexFile(out, y), null);
  const days = { ...((prev && prev.v === 1 && prev.days) || {}) };
  days[day] = entry;
  writeIndexYear(out, y, days);
}

/**
 * Why a day needs building under `rev`, or null when it is current. entry: its index entry or
 * undefined; sources: sourcesOf(out, day) now.
 */
export function staleReason(entry, rev, sources) {
  if (!entry || !entry.n) return 'missing';
  if (entry.rev !== rev || (entry.revs && entry.revs.length > 1)) return 'rev';
  if (entry.built === 'history') {
    if (JSON.stringify(entry.sources || null) !== JSON.stringify(sources)) return 'sources';
    return null;
  }
  return entry.gap_min * 60e3 > GAP_MAX_MS ? 'gaps' : null;
}

/** Days with a day file of a source feed, from the archive's directories. */
export function archiveDays(out) {
  const days = new Set();
  for (const f of SOURCE_FEEDS)
    for (const y of listDir(path.join(out, 'archive', f)).filter((d) => /^\d{4}$/.test(d)))
      for (const name of listDir(path.join(out, 'archive', f, y))) {
        const m = DAY_FILE_RE.exec(name);
        if (m && m[1].startsWith(y)) days.add(m[1]);
      }
  return [...days].sort();
}

/** Contiguous runs of sorted days. */
function runsOf(days) {
  const out = [];
  for (const d of days) {
    const last = out[out.length - 1];
    if (last && isoDay(dayMs(last[last.length - 1]) + DAY) === d) last.push(d);
    else out.push([d]);
  }
  return out;
}

/**
 * The stale days to build, in order: segments of { kind: 'library' | 'record', storm, days }, each
 * a run of consecutive days. library: { storms, requests } (library/run.mjs loadLibrary); status:
 * a storm id's import status (archive/events.json). only: a storm id, for that storm's days alone.
 */
export function planHistory({ out, rev, now, library, status, entries, only = null }) {
  const today = isoDay(now);
  const held = archiveDays(out);
  const inStorm = (d) => library.storms.find((s) => d >= s.from && d <= s.to);
  const stale = (d) => d < today && staleReason(entries.get(d), rev, sourcesOf(out, d)) !== null;
  const segs = [];
  const order = [...new Set(library.requests.map((r) => r.storm))];
  for (const id of order) {
    if (only && id !== only) continue;
    const s = library.storms.find((x) => x.id === id);
    if (!s || status(id) !== 'complete') continue;
    const days = held.filter((d) => d >= s.from && d <= s.to && stale(d));
    for (const run of runsOf(days)) segs.push({ kind: 'library', storm: id, days: run });
  }
  if (!only) {
    const own = held.filter((d) => !inStorm(d) && stale(d));
    for (const run of runsOf(own).reverse()) segs.push({ kind: 'record', storm: null, days: run });
  }
  return segs;
}

/** Where a segment's build starts: its first day, or the start of an event in progress then. */
export function startOf(arch, firstDay) {
  const from = dayMs(firstDay);
  const lookback = from - C.sepLookbackDays * DAY;
  const p = FEED.protons;
  const rows = arch.rows('protons', lookback, from);
  if (!rows.length) return from;
  const ev = eventAt(
    protonSeries(
      p.fields.map((f) => f.name),
      rows,
    ),
    from,
  );
  if (!ev || ev.start >= from) return from;
  return Math.max(lookback, Math.floor(ev.start / STEP_MS) * STEP_MS);
}

/** The build of one segment, the state that a run saves and the next resumes. */
function newBuild(seg, rev, arch) {
  return {
    rev,
    seg,
    from: seg.days[0],
    t: startOf(arch, seg.days[0]),
    day: null,
    rows: [],
    errors: 0,
    error: null,
    memo: null,
  };
}

/** Is a saved build still worth resuming: the same rev, and its remaining days still stale? */
function resumable(b, rev, plan) {
  if (!b || b.rev !== rev || !b.seg) return false;
  const left = b.seg.days.filter((d) => d >= (b.day || b.from));
  const staleDays = new Set(plan.flatMap((s) => s.days));
  return left.length > 0 && left.every((d) => staleDays.has(d));
}

/**
 * The post step: build stale history days until the budget is spent. ctx: { out, now, revision,
 * log }. Options for tests and the tools: physics (else loadPhysics()), rev, budgetMs (Infinity
 * for no limit), library, status (storm id -> import status; else archive/events.json), only.
 * Returns { built: [days], pending: stale days left, segment, steps, ms, rev }.
 */
export async function updateHistory(ctx, opts = {}) {
  const { out, now = Date.now() } = ctx;
  const log = ctx.log || (() => {});
  const physics = opts.physics || (await loadPhysics());
  const rev = opts.rev || revOf(physics.files);
  const rv = ctx.revision || codeRevision();
  const budgetMs = opts.budgetMs ?? BUDGET_MS;
  const library = opts.library || loadLibrary();
  const status =
    opts.status ||
    (() => {
      const ev = readJSON(path.join(out, 'archive', 'events.json'), null);
      const m = new Map(((ev && ev.storms) || []).map((s) => [s.id, s.status]));
      return (id) => m.get(id) || 'pending';
    })();
  const t0 = Date.now();
  const deadline = t0 + budgetMs;
  const stateFile = path.join(out, STATE);
  const saved = readJSON(stateFile, null);
  let entries = refreshIndex(out);
  let plan = planHistory({ out, rev, now, library, status, entries, only: opts.only });
  let b = saved && saved.v === 1 && resumable(saved.build, rev, plan) ? saved.build : null;
  const arch = cachedArchive(out);
  const built = [];
  let steps = 0;
  const failures = [];

  const finishDay = (day) => {
    if (day < b.from) return; // a day before the segment, read only to carry an event's dose
    const file = historyFile(out, day);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const text = b.rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
    writeAtomic(file, text);
    const e = {
      ...dayStats(b.rows, day),
      bytes: Buffer.byteLength(text),
      built: 'history',
      sources: sourcesOf(out, day),
      at: iso(now),
    };
    if (b.errors) Object.assign(e, { errors: b.errors, error: b.error });
    setEntry(out, day, e);
    entries.set(day, e);
    built.push(day);
    log(`history: ${day} ${b.rows.length} rows${b.errors ? `, ${b.errors} steps failed: ${b.error}` : ''}`);
  };

  // At least one step a run, then while the budget lasts.
  while (steps === 0 || Date.now() < deadline) {
    if (!b) {
      if (!plan.length) break;
      b = newBuild(plan[0], rev, arch);
      log(
        `history: ${plan[0].kind} ${plan[0].storm || ''} ${plan[0].days[0]} to ${plan[0].days[plan[0].days.length - 1]}`,
      );
    }
    const last = b.seg.days[b.seg.days.length - 1];
    const day = isoDay(b.t);
    if (b.day && day !== b.day) {
      finishDay(b.day);
      b.rows = [];
      b.errors = 0;
      b.error = null;
      arch.forget(b.t - (C.sepLookbackDays + 2) * DAY);
    }
    if (day > last) {
      b = null;
      plan = planHistory({ out, rev, now, library, status, entries, only: opts.only });
      continue;
    }
    b.day = day;
    try {
      const r = runStep({
        snapshot: snapshotAt(arch, b.t),
        now: b.t,
        revision: rv,
        rev,
        physics,
        memo: b.memo,
        // history: the physics may skip what only derived.json shows (the SEP range's spectra).
        ctx: { now: b.t, archive: arch, history: true },
      });
      b.memo = r.state;
      if (r.row && day >= b.from) b.rows.push(r.row);
    } catch (e) {
      b.errors++;
      b.error ||= `${iso(b.t)}: ${String((e && e.message) || e).slice(0, 200)}`;
      if (!failures.length || failures[failures.length - 1] !== day) failures.push(day);
    }
    b.t += STEP_MS;
    steps++;
  }

  const pending = new Set(plan.flatMap((s) => s.days));
  writeAtomic(
    stateFile,
    JSON.stringify({
      v: 1,
      rev,
      updated: iso(now),
      pending: pending.size,
      build: b,
    }),
  );
  const res = {
    rev,
    built,
    pending: pending.size,
    segment: b ? { ...b.seg, at: iso(b.t) } : null,
    steps,
    ms: Date.now() - t0,
  };
  if (failures.length) throw new Error(`history: steps failed on ${failures.join(', ')}`);
  return res;
}

/**
 * The SEP validation input of one library storm: every five-minute point of each solar particle
 * event in its window, the fitted spectrum the history used (its Band parameters, or the joined
 * points when the fit was not accepted) and the measured channels it was fitted to, 4 pi (I - B)
 * in cm^-2 s^-1 (null where a channel was an upper limit). Each point is checked against the
 * history row in force at its minute (a row holds until the next): the same Band parameters, or
 * the same joined points. Returns { header, rows }.
 */
export async function sepExtract(out, storm, { physics, rev } = {}) {
  physics ||= await loadPhysics();
  rev ||= revOf(physics.files);
  const arch = cachedArchive(out);
  const from = dayMs(storm.from),
    to = dayMs(storm.to) + DAY;
  const p = FEED.protons;
  const evs = events(
    protonSeries(
      p.fields.map((f) => f.name),
      arch.rows('protons', from, to),
    ),
  );
  const hist = [];
  for (let d = from; d < to; d += DAY) {
    let text = '';
    try {
      text = fs.readFileSync(historyFile(out, isoDay(d)), 'utf8');
    } catch {
      throw new Error(`${storm.id}: no history for ${isoDay(d)}; build it first (--all)`);
    }
    for (const r of parseRows(text).rows) {
      if (r[1] !== rev)
        throw new Error(`${storm.id}: history of ${isoDay(d)} is not of ${rev}; build it first`);
      hist.push(r);
    }
  }
  hist.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  let k = 0;
  /** The history row in force at an ISO time: the last at or before it. */
  const inForce = (t) => {
    while (k + 1 < hist.length && hist[k + 1][0] <= t) k++;
    return hist[k] && hist[k][0] <= t ? hist[k] : null;
  };
  const fields = ['t', 'rev', ...physics.fields];
  const col = (r, name) => r[fields.indexOf(name)];
  const chans = ['ge10', 'ge30', 'ge60', 'ge100', 'ge500'];
  const rows = [];
  let checked = 0;
  for (const ev of evs) {
    // To the first point below the threshold, which ends the event: the live job counts up to it.
    const end = (ev.end ?? to) + STEP_MS;
    for (let t = Math.ceil(ev.start / STEP_MS) * STEP_MS; t <= end; t += STEP_MS) {
      const inputs = physics.inputsAt(snapshotAt(arch, t), { now: t, archive: arch });
      const s = inputs.sep;
      if (!s || !s.spectrum || Date.parse(s.since) !== ev.start) continue;
      const h = inForce(inputs.t);
      const band = h ? [col(h, 'J0'), col(h, 'g1'), col(h, 'g2'), col(h, 'R0')] : null;
      const same =
        h &&
        (s.band
          ? JSON.stringify(band) === JSON.stringify(s.band)
          : band.every((x) => x === null) && JSON.stringify(col(h, 'sep_table')) === JSON.stringify(s.table));
      if (!same) throw new Error(`${storm.id} ${inputs.t}: the spectrum differs from the history`);
      checked++;
      rows.push([
        inputs.t.slice(0, 16) + 'Z',
        s.since.slice(0, 16) + 'Z',
        s.band,
        s.band ? null : s.table,
        chans.map((c) => (s.channels[c] && s.channels[c].point ? s.channels[c].J : null)),
      ]);
    }
  }
  const header = {
    storm: storm.id,
    title: storm.title,
    preset: storm.preset || null,
    // The storm list's flares, with their sources there: the validation splits an event at the
    // flare that began the next ground level enhancement.
    flares: (storm.flares || []).map((f) => ({ t: f.t, class: f.class, ref: f.ref })),
    rev,
    revision: codeRevision(),
    events: evs.map((e) => ({ start: iso(e.start), end: iso(e.end) })),
    rule: `NOAA's event: ${RULES.sepEvent.points} points of >=10 MeV at or above ${RULES.sepEvent.pfu} pfu`,
    checked_against_history: checked,
    fields: ['t', 'since', 'band [J0 cm^-2 s^-1, g1, g2, R0 GV]', 'table [[E MeV, J(>E) cm^-2 s^-1]]', 'obs'],
    obs: chans.map((c) => `${c}: 4 pi (I - B), cm^-2 s^-1; null when an upper limit`),
    command: 'node services/ingest/history.mjs --out DIR --all --sep-extract engine/validation/inputs',
  };
  return { header, rows };
}

/**
 * Write the SEP validation inputs of the library storms to dir, library_derived_<storm>.ndjson.gz
 * (gzip with no time in its header, so the same input writes the same bytes); returns the files.
 */
export async function writeSepExtracts(out, dir, { library = loadLibrary(), physics, rev } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  for (const s of library.storms) {
    const { header, rows } = await sepExtract(out, s, { physics, rev });
    const file = path.join(dir, `library_derived_${s.id}.ndjson.gz`);
    const text = [header, ...rows].map((r) => JSON.stringify(r)).join('\n') + '\n';
    fs.writeFileSync(file, gzipSync(text, { level: 9 }));
    files.push({ file, rows: rows.length, checked: header.checked_against_history });
  }
  return files;
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    if (a === '--all') o.all = true;
    else o[a.slice(2)] = argv[++i];
  }
  return o;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o = args(process.argv.slice(2));
  const main = async () => {
    if (!o.out) throw new Error('usage: node services/ingest/history.mjs --out DIR [--all] [--storm ID]');
    if (o.storm && !DAY_RE.test(`${o.storm}-01`)) throw new Error(`not a storm id: ${o.storm}`);
    const r = await updateHistory(
      { out: o.out, now: Date.now(), log: console.log },
      { budgetMs: o.all ? Infinity : o.budget ? +o.budget * 1e3 : BUDGET_MS, only: o.storm || null },
    );
    console.log(
      `history: ${r.built.length} days built, ${r.pending} pending, ${r.steps} steps in ${(r.ms / 1e3).toFixed(1)} s, rev ${r.rev}`,
    );
    if (o['sep-extract'])
      for (const f of await writeSepExtracts(o.out, o['sep-extract']))
        console.log(`sep extract: ${f.file}: ${f.rows} points, ${f.checked} checked against the history`);
  };
  main().catch((e) => {
    console.error(`history: ${e.message}`);
    process.exit(1);
  });
}
