#!/usr/bin/env node
/**
 * The storm library as a reader finds it: archive/events.json, the curated storms of
 * services/ingest/library/storms.json merged with what the live directory holds for each.
 *
 *   node services/ingest/events.mjs --out DIR
 *
 * Per storm: the curated title, window, summary, share time, flares, proton peaks, Kp maximum and
 * ground level enhancements, each with its source; then, from the archive, which feeds hold which
 * days of the window (with the satellite and source of each range, from provenance.json), whether
 * the import is complete, the storm episodes of latest/storms.json inside the window with the
 * highest level of each scale, and how much of the window the dose-now history covers (`derived`:
 * days, of, and the model revisions; history.mjs builds it once the import is complete). The series client finds the file through archive/index.json
 * (`catalog`), and the replay and share code resolve a storm id to its window and share time here.
 *
 * Written by rename, only when it changed. Cost: one read of each feed's per-year index for the
 * storm years, provenance.json and latest/storms.json; a few milliseconds.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, writeIfChanged } from './store.mjs';
import { loadLibrary, daysBetween, IMPORTERS } from './library/run.mjs';

/** Feeds a library storm is expected to hold, in display order. */
export const LIBRARY_FEEDS = ['protons', 'dprotons', 'xrays', 'kp', 'wind', 'mag'];

/** Which days of [from, to] a feed holds, and where they came from. */
function coverage(out, feedId, from, to) {
  const years = [...new Set([from.slice(0, 4), to.slice(0, 4)])];
  const held = new Map();
  for (const y of years) {
    const idx = readJSON(path.join(out, 'archive', feedId, y, 'index.json'), null);
    for (const [d, e] of Object.entries((idx && idx.days) || {})) if (d >= from && d <= to) held.set(d, e);
  }
  if (!held.size) return null;
  const prov = readJSON(path.join(out, 'archive', feedId, 'provenance.json'), null);
  const ranges = ((prov && prov.ranges) || []).filter((r) => r.to >= from && r.from <= to);
  const sat = [...new Set(ranges.map((r) => r.satellite).filter(Boolean))];
  const src = [...new Set(ranges.map((r) => r.source).filter(Boolean))];
  const entries = [...held.values()];
  return {
    days: held.size,
    of: daysBetween(from, to).length,
    rows: entries.reduce((a, e) => a + (e.n || 0), 0),
    cov: Math.round((entries.reduce((a, e) => a + (e.cov || 0), 0) / held.size) * 1000) / 1000,
    src: entries.every((e) => e.src === 'backfill')
      ? 'backfill'
      : entries.some((e) => e.src === 'backfill')
        ? 'mixed'
        : 'live',
    satellite: sat.length ? sat.join('; ') : null,
    source: src.length ? src.join('; ') : null,
    shifted_to: ranges.find((r) => r.shifted_to)?.shifted_to || null,
  };
}

/**
 * The dose-now history of [from, to] (derived/YYYY/index.json, history.mjs): days held, of how
 * many, and the model revisions they were computed under. null when there is none.
 */
function derivedCoverage(out, from, to) {
  const years = [...new Set([from.slice(0, 4), to.slice(0, 4)])];
  const held = [];
  for (const y of years) {
    const idx = readJSON(path.join(out, 'derived', y, 'index.json'), null);
    for (const [d, e] of Object.entries((idx && idx.days) || {})) if (d >= from && d <= to) held.push(e);
  }
  if (!held.length) return null;
  return {
    days: held.length,
    of: daysBetween(from, to).length,
    revs: [...new Set(held.flatMap((e) => e.revs || [e.rev]).filter(Boolean))].sort(),
  };
}

const ms = (t) => Date.parse(t);

/** Storm episodes of latest/storms.json (and archive/storms/) that start inside [from, to]. */
function episodesIn(out, from, to) {
  const lo = ms(`${from}T00:00:00Z`);
  const hi = ms(`${to}T00:00:00Z`) + 86400e3;
  const all = [...((readJSON(path.join(out, 'latest', 'storms.json'), null) || {}).episodes || [])];
  let names = [];
  try {
    names = fs.readdirSync(path.join(out, 'archive', 'storms')).filter((n) => /^\d{4}\.json$/.test(n));
  } catch {
    // No archived episodes yet.
  }
  for (const n of names)
    all.push(...((readJSON(path.join(out, 'archive', 'storms', n), null) || {}).episodes || []));
  return all
    .filter((e) => ms(e.start) >= lo && ms(e.start) < hi)
    .sort((a, b) => (a.start < b.start ? -1 : 1))
    .map((e) => ({
      id: e.id,
      scale: e.scale,
      start: e.start,
      end: e.end,
      peak: e.peak,
      src: e.src,
      derived: !!e.derived,
    }));
}

/** archive/events.json for a live directory. */
export function buildEvents(out, { now = Date.now(), library = loadLibrary() } = {}) {
  const storms = library.storms.map((s) => {
    const feeds = {};
    for (const f of LIBRARY_FEEDS) {
      const c = coverage(out, f, s.from, s.to);
      if (c) feeds[f] = c;
    }
    const wanted = new Set(
      library.requests
        .filter((r) => r.storm === s.id)
        .flatMap((r) =>
          r.sources.flatMap(
            (src) => src.feeds || (IMPORTERS[src.importer] && IMPORTERS[src.importer].feeds) || [],
          ),
        ),
    );
    const done = [...wanted].every((f) => feeds[f] && feeds[f].days === feeds[f].of);
    const any = Object.keys(feeds).length > 0;
    const episodes = episodesIn(out, s.from, s.to);
    const max = {};
    for (const e of episodes) max[e.scale] = Math.max(max[e.scale] || 0, (e.peak && e.peak.level) || 0);
    return {
      ...s,
      source: 'library',
      status: done ? 'complete' : any ? 'importing' : 'pending',
      feeds,
      derived: derivedCoverage(out, s.from, s.to),
      max,
      episodes,
    };
  });
  return { v: 1, generated: new Date(now).toISOString().slice(0, 19) + 'Z', storms };
}

/** Write archive/events.json if it changed; returns the document. */
export function updateEvents({ out, now = Date.now(), library } = {}) {
  if (!out) throw new Error('--out is required');
  const doc = buildEvents(out, { now, library: library || loadLibrary() });
  // `generated` alone never rewrites the file: compare without it.
  const file = path.join(out, 'archive', 'events.json');
  const prev = readJSON(file, null);
  const same =
    prev && JSON.stringify({ ...prev, generated: null }) === JSON.stringify({ ...doc, generated: null });
  if (!same) writeIfChanged(file, JSON.stringify(doc));
  return same ? prev : doc;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const argv = process.argv.slice(2);
    const at = argv.indexOf('--out');
    const doc = updateEvents({ out: at >= 0 ? argv[at + 1] : null });
    for (const s of doc.storms)
      console.log(
        `events: ${s.id} ${s.status}, ${Object.keys(s.feeds).length} feeds, ${s.episodes.length} episodes`,
      );
  } catch (e) {
    console.error(`events: ${e.message}`);
    process.exit(1);
  }
}
