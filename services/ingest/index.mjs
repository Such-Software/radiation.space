#!/usr/bin/env node
/**
 * The archive index and the rollups: what a client needs to know about the archive before it asks
 * for a day, and coarser tiers for long charts and fast replay.
 *
 *   node services/ingest/index.mjs --out DIR [--rebuild] [--feed F [--from YYYY-MM-DD] [--to YYYY-MM-DD]]
 *
 * Writes, all by rename:
 *
 *   archive/index.json                  every feed: fields, units, cadence, staleness, coverage
 *   archive/<feed>/YYYY/index.json      per day: rows, bytes, first and last row time, coverage,
 *                                       live or backfill, closed
 *   archive/<feed>/rollup/1h/YYYY/YYYY-MM.ndjson   hourly rollups (rollup.mjs)
 *   archive/<feed>/rollup/1d/YYYY.ndjson           daily rollups
 *
 * archive/index.json also points at the storm list and at dose now (derive.mjs): its present
 * result, its history's path and columns, and the days that history holds. The index step runs
 * before the dose step, so a history day the dose step starts is listed from the next run.
 *
 * A run of the ingest job recounts the days it appended to and checks every other day of the
 * current year by size, recounting a day whose file no longer matches its entry (a restore, a
 * manual edit, a backfill that did not call this tool). Rollups are recomputed for the days that
 * were recounted, so an open day's hourly and daily rows follow it and a closed day's stay as they
 * are. --feed with --from and --to recounts that range (the backfill tool calls it after writing
 * one); --rebuild rescans everything and rewrites every rollup.
 *
 * A day is "backfill" when archive/<feed>/provenance.json lists a range holding it, else "live":
 * one day is never both.
 */
import fs from 'node:fs';
import path from 'node:path';
import { FEEDS } from './feeds.mjs';
import { parseRows, readJSON, writeIfChanged } from './store.mjs';
import { TIERS, ROW, DIGITS, rollup, splice, rollupPath } from './rollup.mjs';

const DAY_RE = /^\d{4}-\d\d-\d\d$/;
const DAY_FILE_RE = /^(\d{4}-\d\d-\d\d)\.ndjson$/;
const YEAR_RE = /^\d{4}$/;

const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const listDir = (dir) => {
  try {
    return fs.readdirSync(dir);
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
};

/** Provenance ranges of a feed's backfilled days: [{ from, to }], days inclusive. */
export function backfillRanges(prov) {
  const list = Array.isArray(prov) ? prov : prov && Array.isArray(prov.ranges) ? prov.ranges : [];
  return list
    .filter((r) => r && DAY_RE.test(String(r.from).slice(0, 10)) && DAY_RE.test(String(r.to).slice(0, 10)))
    .map((r) => ({ from: String(r.from).slice(0, 10), to: String(r.to).slice(0, 10) }));
}

/** The index entry of one day from its parsed rows. */
export function dayEntry(feed, day, rows, bad, bytes, { ranges = [], today }) {
  let first = null;
  let last = null;
  for (const r of rows) {
    if (first === null || r[0] < first) first = r[0];
    if (last === null || r[0] > last) last = r[0];
  }
  const full = feed.cadence_s ? 86400 / feed.cadence_s : null;
  const e = {
    n: rows.length,
    bytes,
    first,
    last,
    cov: full ? Math.min(1, Math.round((rows.length / full) * 1000) / 1000) : 1,
    src: ranges.some((r) => day >= r.from && day <= r.to) ? 'backfill' : 'live',
    closed: day < today,
  };
  if (bad) e.bad = bad;
  return e;
}

const readRollup = (file) => {
  try {
    return parseRows(fs.readFileSync(file, 'utf8')).rows;
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
};

const ndjson = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n';

/** Index one feed; returns what changed and the feed's entry for archive/index.json. */
function indexFeed(out, feed, { now, touched, rebuild, range }) {
  const fdir = path.join(out, 'archive', feed.id);
  const today = isoDay(now);
  const prov = readJSON(path.join(fdir, 'provenance.json'), null);
  const ranges = backfillRanges(prov);
  const touchedDays = new Set(Object.keys(touched || {}));
  const inRange = (day) => range && day >= range.from && day <= range.to;

  const years = new Set(listDir(fdir).filter((y) => YEAR_RE.test(y)));
  const scan = new Set();
  for (const y of years) {
    const wanted =
      rebuild ||
      y === today.slice(0, 4) ||
      [...touchedDays].some((d) => d.startsWith(y)) ||
      (range && y >= range.from.slice(0, 4) && y <= range.to.slice(0, 4)) ||
      !fs.existsSync(path.join(fdir, y, 'index.json'));
    if (wanted) scan.add(y);
  }

  const changed = new Set(); // days recounted or removed: their rollups are redone
  const hourly = new Map(); // day -> hourly rollup rows
  const daily = new Map(); // day -> daily rollup rows
  const all = []; // [day, entry] over every year, for the feed summary
  let recounted = 0;
  let removed = 0;

  for (const y of [...years].sort()) {
    const idxFile = path.join(fdir, y, 'index.json');
    const prev = rebuild ? null : readJSON(idxFile, null);
    const days = { ...((prev && prev.v === 1 && prev.days) || {}) };
    if (scan.has(y)) {
      const present = new Set();
      for (const name of listDir(path.join(fdir, y))) {
        const m = DAY_FILE_RE.exec(name);
        if (!m) continue;
        const day = m[1];
        present.add(day);
        const file = path.join(fdir, y, name);
        const bytes = fs.statSync(file).size;
        const e = days[day];
        if (!(rebuild || touchedDays.has(day) || inRange(day) || !e || e.bytes !== bytes)) continue;
        const text = fs.readFileSync(file, 'utf8');
        const { rows, bad } = parseRows(text);
        days[day] = dayEntry(feed, day, rows, bad, Buffer.byteLength(text), { ranges, today });
        changed.add(day);
        recounted++;
        if (feed.rollup) {
          hourly.set(day, rollup(rows, feed.fields.length, TIERS['1h']));
          daily.set(day, rollup(rows, feed.fields.length, TIERS['1d']));
        }
      }
      for (const day of Object.keys(days))
        if (!present.has(day)) {
          delete days[day];
          changed.add(day);
          removed++;
        }
    }
    for (const [day, e] of Object.entries(days)) {
      e.closed = day < today;
      all.push([day, e]);
    }
    const sorted = Object.fromEntries(Object.entries(days).sort(([a], [b]) => (a < b ? -1 : 1)));
    if (Object.keys(sorted).length)
      writeIfChanged(idxFile, JSON.stringify({ v: 1, feed: feed.id, year: +y, days: sorted }));
    else fs.rmSync(idxFile, { force: true });
  }

  let rollupFiles = 0;
  if (feed.rollup && (changed.size || rebuild)) {
    if (rebuild) fs.rmSync(path.join(fdir, 'rollup'), { recursive: true, force: true });
    for (const [tier, fresh] of [
      ['1h', hourly],
      ['1d', daily],
    ]) {
      const byFile = new Map();
      for (const day of changed) {
        const rel = rollupPath(tier, day);
        if (!byFile.has(rel)) byFile.set(rel, new Set());
        byFile.get(rel).add(day);
      }
      for (const [rel, days] of byFile) {
        const file = path.join(fdir, rel);
        const rows = splice(
          readRollup(file),
          days,
          [...days].flatMap((d) => fresh.get(d) || []),
        );
        if (rows.length) {
          if (writeIfChanged(file, ndjson(rows))) rollupFiles++;
        } else if (fs.existsSync(file)) {
          fs.rmSync(file);
          rollupFiles++;
        }
      }
    }
  }

  all.sort(([a], [b]) => (a < b ? -1 : 1));
  const entry = {
    title: feed.title,
    fields: feed.fields.map((f) => f.name),
    units: feed.fields.map((f) => f.unit),
    cadence_s: feed.cadence_s,
    staleMin: feed.staleMin,
    keepHours: feed.keepHours,
    first: all.length ? all[0][0] : null,
    last: all.length ? all[all.length - 1][0] : null,
    days: all.length,
    years: [...new Set(all.map(([d]) => +d.slice(0, 4)))],
    rollups: feed.rollup ? Object.keys(TIERS) : [],
  };
  // Differential channels name their energy band, so a reader of the archive needs no upstream file.
  if (feed.fields.some((f) => f.band_keV)) entry.bands_keV = feed.fields.map((f) => f.band_keV || null);
  if (all.some(([, e]) => e.src === 'backfill')) {
    const live = all.filter(([, e]) => e.src === 'live');
    entry.live_from = live.length ? live[0][0] : null;
  }
  if (prov) entry.provenance = `archive/${feed.id}/provenance.json`;
  return { entry, recounted, removed, rollupFiles, changed: [...changed].sort() };
}

/**
 * Update the index and rollups of a live directory.
 *
 * touched: { [feed]: { 'YYYY-MM-DD': rows appended } } from this run's appendArchive calls.
 * feed, from, to: recount one feed's range only (other feeds keep their entries but are still
 * checked by size, which costs a directory listing).
 */
export function updateIndex({
  out,
  now = Date.now(),
  touched = {},
  rebuild = false,
  feed = null,
  from = null,
  to = null,
  feeds = FEEDS,
}) {
  if (!out) throw new Error('--out is required');
  if (feed && !feeds.some((f) => f.id === feed)) throw new Error(`unknown feed ${feed}`);
  for (const d of [from, to]) if (d && !DAY_RE.test(d)) throw new Error(`not a day: ${d}`);
  const range = feed && (from || to) ? { from: from || '0000-00-00', to: to || '9999-99-99' } : null;
  const index = {
    v: 1,
    generated: new Date(now).toISOString().slice(0, 19) + 'Z',
    feeds: {},
    rollup: {
      // rollupPath of a placeholder day spells the pattern: rollup/1h/YYYY/YYYY-MM.ndjson.
      tiers: Object.fromEntries(
        Object.keys(TIERS).map((t) => [t, `archive/<feed>/${rollupPath(t, 'YYYY-MM-DD')}`]),
      ),
      row: ROW,
      digits: DIGITS,
    },
    storms: 'latest/storms.json',
    // The storm library: curated storms and what the archive holds of each (events.mjs).
    catalog: 'archive/events.json',
    derived: derivedIndex(out),
  };
  const report = {};
  for (const f of feeds) {
    const own = !feed || feed === f.id;
    const r = indexFeed(out, f, {
      now,
      touched: touched[f.id],
      rebuild: rebuild && own,
      range: own ? range : null,
    });
    index.feeds[f.id] = r.entry;
    report[f.id] = {
      recounted: r.recounted,
      removed: r.removed,
      rollupFiles: r.rollupFiles,
      changed: r.changed,
    };
  }
  writeIfChanged(path.join(out, 'archive', 'index.json'), JSON.stringify(index));
  return { index, report };
}

/**
 * Dose now as a client finds it: latest/derived.json, and the history days under derived/ with
 * the columns derived.json declares (null until the dose step has run). `index` holds each day's
 * model revision (history.mjs), `rev` is the revision of the present result, and `pending` counts
 * the days the history step has still to build under it.
 */
export function derivedIndex(out) {
  const days = [];
  for (const y of listDir(path.join(out, 'derived')).filter((d) => YEAR_RE.test(d)))
    for (const f of listDir(path.join(out, 'derived', y))) {
      const m = f.match(DAY_FILE_RE);
      if (m && m[1].startsWith(y)) days.push(m[1]);
    }
  days.sort();
  const latest = readJSON(path.join(out, 'latest', 'derived.json'), null);
  const hist = readJSON(path.join(out, 'derived', 'history.json'), null);
  return {
    latest: 'latest/derived.json',
    history: 'derived/YYYY/YYYY-MM-DD.ndjson',
    index: 'derived/YYYY/index.json',
    fields: (latest && latest.history && latest.history.fields) || null,
    rev: (latest && latest.model && latest.model.rev) || null,
    first: days[0] || null,
    last: days[days.length - 1] || null,
    days: days.length,
    pending: hist && typeof hist.pending === 'number' ? hist.pending : null,
  };
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument ${a}`);
    if (a === '--rebuild') o.rebuild = true;
    else o[a.slice(2)] = argv[++i];
  }
  return o;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const o = args(process.argv.slice(2));
    const t0 = Date.now();
    const { report } = updateIndex({
      out: o.out,
      rebuild: !!o.rebuild,
      feed: o.feed,
      from: o.from,
      to: o.to,
    });
    const parts = Object.entries(report).map(
      ([id, r]) =>
        `${id} ${r.recounted} days${r.removed ? `, ${r.removed} removed` : ''}, ${r.rollupFiles} rollups`,
    );
    console.log(`index: ${parts.join('; ')} (${Date.now() - t0} ms)`);
  } catch (e) {
    console.error(`index: ${e.message}`);
    process.exit(1);
  }
}
