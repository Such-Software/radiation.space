#!/usr/bin/env node
/**
 * Storm episodes: latest/storms.json, the list behind the "storm in progress" state, the time
 * panel's markers and, later, notifications.
 *
 *   node services/ingest/storms.mjs --out DIR [--rebuild]
 *
 * Rules (docs/architecture/live-data.md, "Storm episodes"):
 *
 * 1. Over our record, episodes key on SWPC's own R, S and G levels, recorded every five minutes by
 *    the scales feed [ref:swpc_scales], so NOAA's thresholds and Kp conventions apply as NOAA
 *    applies them and are not reimplemented here.
 * 2. S from level 1, G from level 1, R from level 3. R1 and R2 (M1 and M5 flares) happen several
 *    times a day near solar maximum; they stay in the X-ray chart, not in the storm list.
 * 3. An episode is one scale's maximal run of samples at or above its threshold, consecutive
 *    samples no further apart than the feed's staleMin. The gap rule tolerates missing data, not
 *    quiet time. Scales are never merged with each other; grouping is a display choice.
 * 4. An episode's id is its scale and start, S-20261120T0310Z. Its start never moves once written:
 *    runs only extend its end and peak. --rebuild recomputes, reports any difference and keeps
 *    the stored closed episodes as they are.
 * 5. Backfilled days (src "backfill" in the archive index, which have no SWPC scales record) get
 *    levels computed from the measurements with apps/shared/swpc-scales.js, the thresholds the
 *    pages use, and their episodes carry derived: true. Only S and R are derived (DERIVED).
 *    swpc-scales.js reads G1 from Kp 5- (4.67), as
 *    SWPC's Kp legend names the levels; G is derived once our recorded overlap holds a 5- and
 *    storms.test.js shows SWPC's real-time G agreeing (live-data.md).
 *
 * An episode's peak level is the highest level recorded in it; peak t and value are the time and
 * value of the highest measurement behind that scale inside the episode (>=10 MeV protons in pfu
 * for S, 0.1 to 0.8 nm X-rays in W m-2 for R, Kp for G with t the start of its 3-hour interval), or
 * null when none was recorded. The measurement can arrive after the episode ends (Kp is published
 * after its 3-hour interval), so a closed live episode's peak is looked up again on every run for
 * a day after its end, and for G for as long as upstream keeps Kp (7 days, peakPending).
 * `end` is the first sample below the threshold (end_by "below"), or the last sample at or above
 * it when the record broke off for longer than staleMin (end_by "gap"); `last` is the last sample
 * at or above it. When the file passes 200 kB, episodes that ended more than 400 days ago move to
 * archive/storms/YYYY.json by start year.
 *
 * An episode that starts inside the window of a curated storm of the library
 * (services/ingest/library/storms.json) carries that storm's id and title (`storm`, `title`), so
 * the time panel can name it; events.mjs lists the curated storms with their episodes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { FEEDS } from './feeds.mjs';
import { readDay, readJSON, writeIfChanged } from './store.mjs';
import * as scalesModule from '../../apps/shared/swpc-scales.js';
import { loadLibrary } from './library/run.mjs';

/** apps/shared/swpc-scales.js: { SCALES, levelOf(scaleDef, value) }, for backfilled days. */
export const SWPC_SCALES = scalesModule;

export const THRESHOLD = Object.freeze({ S: 1, G: 1, R: 3 });
/**
 * Scales derived from the measurements on backfilled days. G is left out until our recorded
 * overlap holds a Kp 5- and storms.test.js confirms that SWPC's real-time G levels it G1, as
 * swpc-scales.js does (from SWPC's Kp legend); backfilled storm days are where it matters.
 */
export const DERIVED = Object.freeze(['S', 'R']);
/** Consecutive samples that start or end a derived episode (track minRun): SWPC's three for S. */
export const DERIVED_RUN = Object.freeze({ S: 3, R: 1, G: 1 });
export const UNITS = Object.freeze({ S: 'pfu', R: 'W m-2', G: 'Kp' });
const ORDER = ['S', 'G', 'R'];
/** Columns of a scales row [t, R, S, G]. */
const SCALE_COL = { R: 1, S: 2, G: 3 };
/** The measurement behind each scale: feed, field. */
export const MEASURE = Object.freeze({
  S: { feed: 'protons', field: 'ge10' },
  R: { feed: 'xrays', field: 'long' },
  G: { feed: 'kp', field: 'kp' },
});
const KP_SPAN_MS = 3 * 3600e3;
const MAX_BYTES = 200e3;
const KEEP_DAYS = 400;

const feedOf = (id) => FEEDS.find((f) => f.id === id);
const ms = (t) => Date.parse(t);
const isoDay = (m) => new Date(m).toISOString().slice(0, 10);
const isoSecond = (m) => new Date(m).toISOString().slice(0, 19) + 'Z';
const listDir = (dir) => {
  try {
    return fs.readdirSync(dir);
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
};

/** Every day file of a feed, sorted: ['YYYY-MM-DD', ...]. */
export function archiveDays(out, feedId) {
  const fdir = path.join(out, 'archive', feedId);
  const days = [];
  for (const y of listDir(fdir).filter((y) => /^\d{4}$/.test(y)))
    for (const name of listDir(path.join(fdir, y))) {
      const m = /^(\d{4}-\d\d-\d\d)\.ndjson$/.exec(name);
      if (m) days.push(m[1]);
    }
  return days.sort();
}

/** 'S-20261120T0310Z' from scale 'S' and start '2026-11-20T03:10:00Z'. */
export const episodeId = (scale, start) => `${scale}-${start.slice(0, 16).replace(/[-:]/g, '')}Z`;

/**
 * Advance one scale's episodes over time-ordered samples [{ t, level, value }]. `open` is the
 * scale's episode still open from earlier samples, or null. A sample with a null level is missing
 * data: it neither extends nor ends an episode, and the gap rule measures across it.
 *
 * `minRun` (default 1) asks for that many consecutive samples at or above the threshold before an
 * episode starts (at the first of them), and as many below it before it ends (at the first below).
 * Derived S episodes use 3, SWPC's own event definition for the start [ref:swpc_sep_list]; the
 * same count for the end is our choice, so a flux wavering around 10 pfu as an event decays is one
 * episode, not dozens. A run still pending when the samples end is dropped.
 */
export function track(open, samples, { scale, threshold, gapMs, src = 'live', derived = false, minRun = 1 }) {
  const closed = [];
  const close = (ep, end, by) => {
    closed.push({ ...ep, end, end_by: by, ongoing: false, level_now: 0 });
  };
  const extend = (ep, s) => {
    const value = s.value ?? null;
    const p = ep.peak;
    const higher =
      s.level > p.level || (s.level === p.level && value != null && (p.value == null || value > p.value));
    return { ...ep, last: s.t, level_now: s.level, peak: higher ? { level: s.level, t: s.t, value } : p };
  };
  let above = []; // consecutive samples at or above, while no episode is open
  let below = []; // consecutive samples below, while one is open
  for (const s of samples) {
    if (s.level == null) continue;
    if (open && ms(s.t) - ms(open.last) > gapMs) {
      close(open, open.last, 'gap');
      open = null;
      below = [];
    }
    if (s.level >= threshold) {
      below = [];
      if (open) {
        open = extend(open, s);
        continue;
      }
      if (above.length && ms(s.t) - ms(above[above.length - 1].t) > gapMs) above = [];
      above.push(s);
      if (above.length < minRun) continue;
      const [first, ...rest] = above;
      above = [];
      open = {
        id: episodeId(scale, first.t),
        scale,
        start: first.t,
        end: null,
        end_by: null,
        last: first.t,
        ongoing: true,
        level_now: first.level,
        peak: { level: first.level, t: first.t, value: first.value ?? null },
        src,
        derived,
      };
      for (const r of rest) open = extend(open, r);
    } else {
      above = [];
      if (!open) continue;
      below.push(s);
      if (below.length < minRun) continue;
      close(open, below[0].t, 'below');
      open = null;
      below = [];
    }
  }
  return { open, closed };
}

/** An episode still open at `now` stays ongoing within the gap limit, else it ends at its last sample. */
export function settle(open, now, gapMs) {
  if (!open) return { open: null, closed: null };
  if (now - ms(open.last) > gapMs)
    return { open: null, closed: { ...open, end: open.last, end_by: 'gap', ongoing: false, level_now: 0 } };
  return { open, closed: null };
}

/** Samples of one scale from scales rows [t, R, S, G]. */
export function scaleSamples(rows, scale) {
  const c = SCALE_COL[scale];
  return rows.map((r) => ({ t: r[0], level: typeof r[c] === 'number' ? r[c] : null }));
}

/**
 * Samples of one scale computed from measurement rows (backfilled days), levels from
 * swpc-scales.js. A missing value is missing data (level null), checked here because levelOf
 * gives level 0 for it, which would end an episode.
 */
export function measuredSamples(rows, scale, col, scales) {
  const def = scales.SCALES[scale];
  return rows.map((r) => {
    const v = typeof r[col] === 'number' && Number.isFinite(r[col]) ? r[col] : null;
    return { t: r[0], level: v == null ? null : scales.levelOf(def, v), value: v };
  });
}

/** Read a feed's rows for the UTC days touching [fromMs, toMs]. */
function rowsBetween(out, feedId, fromMs, toMs) {
  const rows = [];
  for (let d = Date.parse(isoDay(fromMs)); d <= toMs; d += 86400e3)
    rows.push(...readDay(out, feedId, isoDay(d)));
  return rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/**
 * Peak t and value of a live episode from the measurement behind its scale: the highest value in
 * [start, end), or up to now while ongoing. For Kp, every 3-hour interval overlapping the episode.
 */
export function measuredPeak(ep, rows, col, now) {
  const a = ms(ep.start);
  const b = ep.end ? ms(ep.end) : now + 1;
  let best = null;
  for (const r of rows) {
    const v = r[col];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const t = ms(r[0]);
    const inside = ep.scale === 'G' ? t < b && t + KP_SPAN_MS > a : t >= a && t < b;
    if (inside && (!best || v > best[1])) best = [r[0], v];
  }
  return best ? { level: ep.peak.level, t: best[0], value: best[1] } : ep.peak;
}

/**
 * Whether a closed live episode's peak may still change: for a day after its end, and for G as
 * long as upstream keeps Kp (the kp feed's keepHours, 7 days), since a 3-hour Kp is published after
 * its interval ends and SWPC's real-time G usually drops before then. Episodes in this window are
 * looked up again on every run; a lookup that finds nothing new leaves the file unchanged.
 */
export function peakPending(ep, now) {
  if (ep.derived || ep.ongoing || !ep.end) return false;
  const wait = ep.scale === 'G' ? Math.max(feedOf('kp').keepHours * 3600e3, 86400e3) : 86400e3;
  return now - ms(ep.end) < wait;
}

function fillPeak(out, ep, now) {
  const m = MEASURE[ep.scale];
  const col = feedOf(m.feed).fields.findIndex((f) => f.name === m.field) + 1;
  const from = ep.scale === 'G' ? ms(ep.start) - KP_SPAN_MS : ms(ep.start);
  const rows = rowsBetween(out, m.feed, from, ep.end ? ms(ep.end) : now);
  return { ...ep, peak: measuredPeak(ep, rows, col, now) };
}

const byStart = (a, b) =>
  a.start < b.start ? 1 : a.start > b.start ? -1 : ORDER.indexOf(a.scale) - ORDER.indexOf(b.scale);
const overlaps = (a, b) =>
  a.scale === b.scale && ms(a.start) <= ms(b.end || b.last) && ms(b.start) <= ms(a.end || a.last);

/** Live episodes from all scales rows after `through`, continuing the open ones. */
function liveEpisodes(out, prevOpen, through, now) {
  const scales = feedOf('scales');
  const gapMs = scales.staleMin * 60e3;
  const all = archiveDays(out, 'scales');
  const days = all.filter((d) => !through || d >= through.slice(0, 10));
  const rows = [];
  for (const d of days)
    for (const r of readDay(out, 'scales', d)) if (!through || r[0] > through) rows.push(r);
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const closed = [];
  const open = [];
  for (const scale of ORDER) {
    const start = prevOpen.find((e) => e.scale === scale) || null;
    const r = track(start, scaleSamples(rows, scale), { scale, threshold: THRESHOLD[scale], gapMs });
    closed.push(...r.closed);
    const s = settle(r.open, now, gapMs);
    if (s.closed) closed.push(s.closed);
    if (s.open) open.push(s.open);
  }
  return { closed, open, through: rows.length ? rows[rows.length - 1][0] : through, first: all[0] || null };
}

/** Backfilled days of each measurement feed behind a DERIVED scale, from the per-year archive indexes. */
function backfillDays(out) {
  const res = {};
  for (const scale of DERIVED) {
    const id = MEASURE[scale].feed;
    if (res[id]) continue;
    const days = [];
    let bytes = 0;
    const fdir = path.join(out, 'archive', id);
    for (const y of listDir(fdir).filter((y) => /^\d{4}$/.test(y))) {
      const idx = readJSON(path.join(fdir, y, 'index.json'), null);
      for (const [d, e] of Object.entries((idx && idx.days) || {}))
        if (e.src === 'backfill') {
          days.push(d);
          bytes += e.bytes || 0;
        }
    }
    days.sort();
    res[id] = { days, key: days.length ? [days.length, bytes, days[0], days[days.length - 1]] : null };
  }
  return res;
}

/** Derived episodes over the backfilled days, levels from the measurements. */
function derivedEpisodes(out, backfill, scales) {
  const eps = [];
  for (const scale of DERIVED) {
    const m = MEASURE[scale];
    const feed = feedOf(m.feed);
    const col = feed.fields.findIndex((f) => f.name === m.field) + 1;
    const rows = backfill[m.feed].days.flatMap((d) => readDay(out, m.feed, d));
    rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const gapMs = feed.staleMin * 60e3;
    const r = track(null, measuredSamples(rows, scale, col, scales), {
      scale,
      threshold: THRESHOLD[scale],
      gapMs,
      src: 'backfill',
      derived: true,
      minRun: DERIVED_RUN[scale],
    });
    eps.push(...r.closed);
    // The end of the backfilled record ends an open episode: there is nothing after it to read.
    if (r.open) eps.push({ ...r.open, end: r.open.last, end_by: 'gap', ongoing: false, level_now: 0 });
  }
  return eps;
}

/**
 * Keep the stored closed episodes as they are (rule 4) and add the recomputed ones that overlap
 * none of them. Returns the merged list and a report of the differences, for --rebuild.
 */
export function mergeFrozen(stored, fresh) {
  const keep = stored.filter((e) => !e.ongoing);
  const ids = new Set(keep.map((e) => e.id));
  const differ = [];
  const added = [];
  for (const e of fresh) {
    if (ids.has(e.id)) continue;
    const clash = keep.find((k) => overlaps(k, e));
    if (clash) differ.push(`${e.id}: recomputed over stored ${clash.id}; stored kept`);
    else added.push(e);
  }
  for (const k of keep) {
    const f = fresh.find((e) => e.id === k.id);
    if (!f) {
      if (!fresh.some((e) => overlaps(k, e))) differ.push(`${k.id}: not found by the recomputation; kept`);
    } else if (
      f.end !== k.end ||
      f.peak.level !== k.peak.level ||
      f.peak.t !== k.peak.t ||
      f.peak.value !== k.peak.value
    )
      differ.push(
        `${k.id}: recomputed end ${f.end}, peak level ${f.peak.level} at ${f.peak.t} (${f.peak.value}); stored kept`,
      );
  }
  return { episodes: [...keep, ...added], differ };
}

/** An episode named after the curated storm whose window holds its start, or without a name. */
export function withStorm(ep, curated) {
  const { storm, title, ...rest } = ep;
  const day = ep.start.slice(0, 10);
  const s = curated.find((c) => day >= c.from && day <= c.to);
  return s ? { ...rest, storm: s.id, title: s.title } : rest;
}

/** latest/storms.json and every archive/storms/YYYY.json. */
function loadStored(out) {
  const doc = readJSON(path.join(out, 'latest', 'storms.json'), null);
  const archived = [];
  for (const name of listDir(path.join(out, 'archive', 'storms')).filter((n) => /^\d{4}\.json$/.test(n))) {
    const a = readJSON(path.join(out, 'archive', 'storms', name), null);
    if (a && Array.isArray(a.episodes)) archived.push(...a.episodes);
  }
  return { prev: doc && doc.v === 1 && Array.isArray(doc.episodes) ? doc : null, archived };
}

/**
 * Write latest/storms.json. Past MAX_BYTES, closed episodes that ended more than KEEP_DAYS ago
 * move to archive/storms/YYYY.json (by start year), merged with what those files hold.
 */
function writeDoc(out, doc, now) {
  let text = JSON.stringify(doc);
  if (text.length > MAX_BYTES) {
    const cutoff = now - KEEP_DAYS * 86400e3;
    const old = doc.episodes.filter((e) => !e.ongoing && ms(e.end) < cutoff);
    const byYear = new Map();
    for (const e of old) {
      const y = e.start.slice(0, 4);
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(e);
    }
    for (const [y, eps] of byYear) {
      const file = path.join(out, 'archive', 'storms', `${y}.json`);
      const have = readJSON(file, null);
      const m = new Map(((have && have.episodes) || []).map((e) => [e.id, e]));
      for (const e of eps) m.set(e.id, e);
      writeIfChanged(file, JSON.stringify({ v: 1, year: +y, episodes: [...m.values()].sort(byStart) }));
    }
    const oldIds = new Set(old.map((e) => e.id));
    doc = {
      ...doc,
      archived: [...new Set([...doc.archived, ...[...byYear.keys()].map(Number)])].sort((a, b) => a - b),
      episodes: doc.episodes.filter((e) => !oldIds.has(e.id)),
    };
    text = JSON.stringify(doc);
  }
  writeIfChanged(path.join(out, 'latest', 'storms.json'), text);
  return doc;
}

/**
 * Update latest/storms.json from the archive. Incremental: a run reads the scales rows recorded
 * since the last one, and the measurements of the episodes that are open or have just ended.
 * Returns the document written and, for --rebuild, the differences found. `scales` is the
 * swpc-scales.js module; a test may pass its own, or null to leave the backfilled days out.
 * `storms` is the curated storm list (library/storms.json by default; [] for none).
 */
export function updateStorms({
  out,
  now = Date.now(),
  rebuild = false,
  scales = SWPC_SCALES,
  storms = null,
}) {
  if (!out) throw new Error('--out is required');
  const { prev, archived } = loadStored(out);
  const current = prev ? prev.episodes : [];
  const archivedIds = new Set(archived.map((e) => e.id));
  const report = [];

  // Live episodes over our scales record, continuing the ones still open.
  const prevOpen = rebuild ? [] : current.filter((e) => e.ongoing && !e.derived);
  const live = liveEpisodes(out, prevOpen, rebuild || !prev ? null : prev.through || null, now);
  // Peaks are filled before a rebuild compares them with the stored ones.
  const fresh = [...live.closed, ...live.open].map((e) => fillPeak(out, e, now));
  const filled = new Set(fresh);

  let liveEps;
  if (rebuild) {
    const r = mergeFrozen(
      [...current, ...archived].filter((e) => !e.derived),
      fresh,
    );
    liveEps = r.episodes.filter((e) => !archivedIds.has(e.id));
    report.push(...r.differ);
  } else {
    const freshIds = new Set(fresh.map((e) => e.id));
    liveEps = [...current.filter((e) => !e.derived && !e.ongoing && !freshIds.has(e.id)), ...fresh];
  }
  // A measurement that arrived after the episode ended (a late Kp) can still raise its peak.
  liveEps = liveEps.map((e) => (!filled.has(e) && peakPending(e, now) ? fillPeak(out, e, now) : e));

  // Derived episodes over backfilled days, recomputed only when the backfill changed. With scales
  // null they are left out and the fingerprint is null, so they are computed on the next full run.
  const backfill = scales ? backfillDays(out) : null;
  const key = backfill && Object.fromEntries(Object.entries(backfill).map(([id, b]) => [id, b.key]));
  let derivedEps = current.filter((e) => e.derived);
  if (backfill && (rebuild || !prev || JSON.stringify(prev.backfill || {}) !== JSON.stringify(key))) {
    const stored = [...current, ...archived].filter((e) => e.derived);
    const r = mergeFrozen(stored, derivedEpisodes(out, backfill, scales));
    derivedEps = r.episodes.filter((e) => !archivedIds.has(e.id));
    report.push(...r.differ);
  }

  const curated = storms || loadLibrary().storms;
  const episodes = [...liveEps, ...derivedEps].map((e) => withStorm(e, curated)).sort(byStart);
  const doc = {
    v: 1,
    generated: isoSecond(now),
    record_from: live.first,
    through: live.through,
    thresholds: THRESHOLD,
    units: UNITS,
    ongoing: episodes.filter((e) => e.ongoing).map((e) => e.id),
    backfill: key,
    archived: [...new Set(archived.map((e) => +e.start.slice(0, 4)))].sort((a, b) => a - b),
    episodes,
  };
  return { doc: writeDoc(out, doc, now), report };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const argv = process.argv.slice(2);
    const at = argv.indexOf('--out');
    const { doc, report } = updateStorms({
      out: at >= 0 ? argv[at + 1] : null,
      rebuild: argv.includes('--rebuild'),
    });
    for (const line of report) console.log(`storms: ${line}`);
    console.log(`storms: ${doc.episodes.length} episodes, ${doc.ongoing.length} ongoing`);
  } catch (e) {
    console.error(`storms: ${e.message}`);
    process.exit(1);
  }
}
