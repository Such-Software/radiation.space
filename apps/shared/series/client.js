/**
 * The series client: a feed's value at any time, and its rows over any span, from this site's own
 * /live/ directory. "Live is replay at t = now" (docs/architecture/live-data.md): the 3D view's
 * strip, the replay clock and the charts ask for a time, and this module decides which file
 * answers.
 *
 *   t near now                 latest/<feed>.json (the feed's recent window, keepHours long)
 *   older                      archive/<feed>/YYYY/YYYY-MM-DD.ndjson (our record, or a backfilled day)
 *   a fast clock, a long span  archive/<feed>/rollup/1h/... and rollup/1d/... (resolution.js)
 *
 * What it reads first is small: latest/summary.json and archive/index.json, then a feed's
 * per-year index (archive/<feed>/YYYY/index.json) before its first day file, so a day the archive
 * does not hold costs no request and a closed day kept in Cache Storage costs none either
 * (cache.js). At most four requests are in flight, the same file is never asked for twice at
 * once, a missing file is remembered for ten minutes, and the open day and the latest windows are
 * fetched again at most once a minute while something reads them. summary.json is polled once a
 * minute while the page is visible (`poll`), or taken from the page's own poll (`live`, the 3D
 * view's live.js), so a change costs one request. A new summary also refetches
 * archive/index.json, and every file whose period had not ended when it was read (the latest
 * windows, a day file, the month's hourly rollup, the year's daily rollup, a per-year index) is
 * read again, not served from memory, the next time something asks for it.
 *
 * Sample  { t, values: { [field]: number | string | null }, age, stale, tier, src, shifted }
 *         t: ms of the row (a rollup: the end of its bucket); age: the asked time minus t;
 *         stale: age past the feed's staleMin (plus a bucket on a rollup tier), as the server's
 *         valid_until rule; tier: 'latest' | 'day' | '1h' | '1d'; src: 'live' | 'backfill';
 *         shifted: where a backfilled range's times refer to ("bow shock" for OMNI wind), else null
 * Series  { feed, tier, fields, units, t: Float64Array, cols, gaps: [t0, t1][], gapMs, bucketMs,
 *           decimated, src: string[] }
 *
 * Contract for the live-model track's replay (its library.js): catalog -> catalog(), load ->
 * prefetch(), summaryAt -> summaryAt(), snapshotAt -> snapshotAt(), series -> range().
 */
import { FEEDS } from '../../../services/ingest/feeds.mjs';
import {
  BUCKET_MS,
  TIERS,
  chunkKey,
  chunkKeys,
  chunkPath,
  chunkSpan,
  daysOf,
  isoDay,
  stepKey,
  tierFor,
  tierForSpan,
} from './resolution.js';
import {
  decimate,
  emptyChunk,
  fromRows,
  gapsOf,
  indexAt,
  indexFrom,
  join,
  parseChunk,
  rowsOf,
  valuesAt,
} from './chunks.js';
import { createDiskCache, createLRU } from './cache.js';
import { timed, REQUEST_TIMEOUT_MS } from '../timed.js';

const MISSING_MS = 10 * 60e3;
const REFRESH_MS = 60e3;
const MAX_IN_FLIGHT = 4;
/** How far back summaryAt reads rows: what the server's summary code looks at (feeds.mjs). */
const LOOKBACK_MS = { alerts: 48 * 3600e3, xrays: 6 * 3600e3 };
/** How far back snapshotAt reads rows: a day, the background window of the SEP fit. */
const SNAPSHOT_MS = 24 * 3600e3;
/** A time further ahead of now than this has no data yet (a replay clock set to a future date). */
const AHEAD_MS = 5 * 60e3;
/** Slack for the clocks: a file read less than this after its period ended may still have grown. */
const OPEN_SLACK_MS = 3600e3;

/** The live directory as an absolute URL where the page's location is known, else as given. */
function absolute(base) {
  try {
    return new URL(base, globalThis.location?.href).href;
  } catch {
    return '';
  }
}

const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const byteLength = (s) => new TextEncoder().encode(s).byteLength;

/**
 * @param {object} [o]
 * @param {string} [o.base] the live directory, relative to the page ('live/') or absolute
 * @param {Function} [o.fetch]
 * @param {() => number} [o.now]
 * @param {number} [o.budgetBytes] memory budget of parsed chunks
 * @param {boolean} [o.persistent] keep closed files in Cache Storage
 * @param {object} [o.caches] Cache Storage (tests pass a fake)
 * @param {number} [o.poll] ms between polls of summary.json while the page is visible (default a
 *   minute, architecture 6.2); 0: never, and the caller calls refresh() itself
 * @param {Array} [o.feeds] feed definitions (services/ingest/feeds.mjs), for titles and summaries
 * @param {object} [o.live] the page's own poll of summary.json ({ subscribe(fn), onStatus?(fn) },
 *   the 3D view's live.js): each summary it hears is taken as this client's, and the client never
 *   fetches summary.json itself; `ready` waits for the poll's first answer, whatever it was
 */
export function createSeries({
  base = 'live/',
  fetch = globalThis.fetch?.bind(globalThis),
  now = Date.now,
  budgetBytes = 8e6,
  persistent = true,
  caches = globalThis.caches,
  poll = REFRESH_MS,
  feeds = FEEDS,
  live = null,
  timeout = REQUEST_TIMEOUT_MS,
} = {}) {
  // With the page's poll there is nothing for this client to poll.
  if (live) poll = 0;
  const defs = new Map(feeds.map((f) => [f.id, f]));
  const subs = new Set();
  const lru = createLRU(budgetBytes);
  // Cache Storage keys are the files' absolute URLs, so two deployments on one origin, or two pages
  // reading one live directory, neither mix nor keep separate copies.
  const disk = createDiskCache({ caches: persistent ? caches : null, base: absolute(base) });
  const inflight = new Map(); // path -> Promise<string | null>
  const missing = new Map(); // path -> ms of the 404
  const years = new Map(); // 'feed/YYYY' -> { doc, at, gen } | Promise
  const provenance = new Map(); // feed -> ranges | Promise
  const prefer = new Map(); // feed -> the tier its replay clock last asked for
  const loading = new Map(); // chunk key -> Promise<chunk>
  let summary = null;
  let summaryText = '';
  let index = null;
  let gen = 0; // bumped when the summary changes: indexes and windows read before are refetched
  let active = 0;
  const queue = [];
  let stormsMemo = null;
  let catalogMemo = null;
  let timer = null;
  let closed = false;
  let settled = false; // ready has run; with neither summary nor index there is no live directory

  const emit = (ev) => {
    for (const fn of subs)
      try {
        fn(ev);
      } catch (e) {
        console.error(e);
      }
  };

  // ---- fetching: bounded, deduplicated, 404s remembered

  function slot() {
    if (active < MAX_IN_FLIGHT) {
      active++;
      return Promise.resolve();
    }
    return new Promise((r) => queue.push(r));
  }
  function release() {
    const next = queue.shift();
    if (next) next();
    else active--;
  }

  /** Text of a file under the live directory, or null when it does not exist. Network errors throw. */
  function getText(path, { fresh = false } = {}) {
    const miss = missing.get(path);
    if (miss != null && now() - miss < MISSING_MS) return Promise.resolve(null);
    if (inflight.has(path)) return inflight.get(path);
    const p = (async () => {
      if (!fetch) return null;
      await slot();
      try {
        // timed: a request that never answers rejects, so it frees its slot and its callers
        return await timed(timeout, async (signal) => {
          const res = await fetch(base + path, { cache: fresh ? 'no-cache' : 'default', signal });
          if (res.status === 404 || res.status === 410) {
            missing.set(path, now());
            return null;
          }
          if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
          missing.delete(path);
          return await res.text();
        });
      } finally {
        release();
        inflight.delete(path);
      }
    })();
    inflight.set(path, p);
    return p;
  }

  async function getJSON(path, opts) {
    const text = await getText(path, opts);
    if (text == null) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  // ---- what the archive holds

  async function loadSummary() {
    // The page's poll hands each new summary over (accept); this client never asks for it.
    if (live) return false;
    try {
      const text = await getText('latest/summary.json', { fresh: true });
      if (text == null || text === summaryText) return false;
      return accept(JSON.parse(text), text);
    } catch {
      return false; // offline or no live directory: keep what was shown
    }
  }
  /** A new summary: kept, and the files that can have grown since they were read are marked so. */
  function accept(next, text) {
    if (!next || next.v !== 1 || !next.feeds || next === summary) return false;
    const first = !summary;
    summary = next;
    summaryText = text ?? `${next.generated}#${gen + 1}`;
    if (!first) gen++;
    emit({ kind: 'summary' });
    return true;
  }

  async function loadIndex() {
    try {
      const doc = await getJSON('archive/index.json', { fresh: true });
      if (doc && doc.v === 1 && doc.feeds) {
        const changed = !index || index.generated !== doc.generated;
        index = doc;
        if (changed) emit({ kind: 'index' });
      }
    } catch {
      // keep the index we have
    }
  }

  /** A feed's fields, units and timing: from the archive index, else from its definition. */
  function meta(feed) {
    if (settled && !index && !summary) return null;
    const e = index && index.feeds[feed];
    const d = defs.get(feed);
    if (!e && !d) return null;
    const fields = e ? e.fields : d.fields.map((f) => f.name);
    return {
      id: feed,
      title: (e && e.title) || (d && d.title) || feed,
      source: (d && d.source) || null,
      fields,
      units: e ? e.units : d.fields.map((f) => f.unit),
      cadence_s: e ? e.cadence_s : d.cadence_s,
      staleMin: e ? e.staleMin : d.staleMin,
      keepHours: e ? e.keepHours : d.keepHours,
      rollups: e ? e.rollups || [] : [],
      first: e ? e.first : null,
      last: e ? e.last : null,
      years: e ? e.years || [] : [],
      live_from: e ? e.live_from || null : null,
      provenance: e ? e.provenance || null : null,
    };
  }

  const feedIds = () => (index ? Object.keys(index.feeds) : [...defs.keys()]);

  /** archive/<feed>/YYYY/index.json, or { days: {} } for a year the archive does not hold. */
  function yearIndex(feed, year) {
    const k = `${feed}/${year}`;
    const have = years.get(k);
    if (have && !(have instanceof Promise)) {
      if (have.gen === gen || !grewSince(Date.UTC(year + 1, 0, 1), have.at)) return Promise.resolve(have.doc);
    } else if (have) return have;
    const m = meta(feed);
    if (index && m && !m.years.includes(year) && year < +isoDay(now()).slice(0, 4)) {
      const doc = { days: {} };
      years.set(k, { doc, gen, at: now() });
      return Promise.resolve(doc);
    }
    const p = getJSON(`archive/${feed}/${year}/index.json`, { fresh: true })
      .catch(() => null)
      .then((doc) => {
        const v = { doc: doc && doc.days ? doc : null, gen, at: now() };
        years.set(k, v);
        return v.doc;
      });
    years.set(k, p);
    return p;
  }
  /** The year index entry of a day if loaded: entry, null (the year is loaded, the day is not in it) or undefined. */
  function dayEntry(feed, day) {
    const y = years.get(`${feed}/${day.slice(0, 4)}`);
    if (!y || y instanceof Promise) return undefined;
    if (!y.doc) return undefined;
    return y.doc.days[day] || null;
  }

  function provenanceOf(feed) {
    const have = provenance.get(feed);
    if (have) return have instanceof Promise ? have : Promise.resolve(have);
    const m = meta(feed);
    if (!m || !m.provenance) {
      provenance.set(feed, []);
      return Promise.resolve([]);
    }
    const p = getJSON(m.provenance)
      .catch(() => null)
      .then((doc) => {
        const list = Array.isArray(doc) ? doc : doc && Array.isArray(doc.ranges) ? doc.ranges : [];
        const ranges = list
          .filter((r) => r && r.from && r.to)
          .map((r) => ({ ...r, from: String(r.from).slice(0, 10), to: String(r.to).slice(0, 10) }));
        provenance.set(feed, ranges);
        return ranges;
      });
    provenance.set(feed, p);
    return p;
  }
  function provenanceAt(feed, t) {
    const r = provenance.get(feed);
    if (!r || r instanceof Promise) {
      if (!r) provenanceOf(feed);
      return r ? undefined : meta(feed)?.provenance ? undefined : null;
    }
    const day = isoDay(t);
    return r.find((x) => day >= x.from && day <= x.to) || null;
  }

  // ---- chunks

  const ckey = (feed, tier, key) => `${feed}|${tier}|${key}`;

  /** Whether a file whose period ends at `end` (ms) and that was read at `at` can have grown since. */
  const grewSince = (end, at) => end > at - OPEN_SLACK_MS;

  /** When `t` falls inside the feed's latest window (its keepHours before now, less a margin). */
  function inLatest(feed, t) {
    const m = meta(feed);
    if (!m || !m.keepHours) return false;
    return t >= now() - m.keepHours * 3600e3 + 10 * 60e3;
  }

  /** The fingerprint a closed file is kept under in Cache Storage, or null while it can change. */
  function fingerprint(feed, tier, key) {
    const today = isoDay(now());
    let bytes = 0;
    let n = 0;
    for (const day of daysOf(tier, key)) {
      if (day >= today) return null;
      const e = dayEntry(feed, day);
      if (e === undefined) return null;
      if (e === null) continue;
      if (!e.closed) return null;
      bytes += e.bytes;
      n++;
    }
    if (tier === 'day') return n ? `b${bytes}` : null;
    return n ? `d${index?.rollup?.digits ?? ''}n${n}b${bytes}` : null;
  }

  async function fetchChunk(feed, tier, key) {
    const m = meta(feed);
    const nF = m ? m.fields.length : 0;
    if (!m) return emptyChunk(0, { tier, key });
    if (tier === 'latest') {
      const doc = await getJSON(`latest/${feed}.json`, { fresh: true });
      const rows = doc && Array.isArray(doc.rows) ? doc.rows : [];
      const c = fromRows(rows, nF, { tier, key });
      c.src = 'live';
      c.newest = doc ? doc.newest : null;
      return c;
    }
    const none = () => Object.assign(emptyChunk(nF, { tier, key }), { src: 'live' });
    // Nothing is recorded ahead of now: a chunk that starts later costs no request.
    if (chunkSpan(tier, key)[0] > now()) return none();
    const year = +key.slice(0, 4);
    if (m.years.length || !index) await yearIndex(feed, year);
    const days = daysOf(tier, key);
    const today = isoDay(now());
    // A day the index says nothing about is fetched only when the index may simply not know it yet.
    const known = days.map((d) => dayEntry(feed, d));
    const fresher = days.some((d) => !m.last || d > m.last || d >= today);
    if (known.every((e) => e === null) && !fresher) return none();
    const path = chunkPath(feed, tier, key);
    const fp = fingerprint(feed, tier, key);
    let text = fp ? await disk.get(path, fp) : null;
    const fromDisk = text != null;
    if (!fromDisk) text = await getText(path, { fresh: !fp });
    const c = text == null ? emptyChunk(nF, { tier, key }) : parseChunk(text, nF, { tier, key });
    if (!fromDisk && text != null && fp && (tier !== 'day' || `b${byteLength(text)}` === fp))
      disk.put(path, text, fp);
    c.open = !fp;
    c.src = known.some((e) => e && e.src === 'backfill')
      ? known.every((e) => !e || e.src === 'backfill')
        ? 'backfill'
        : 'mixed'
      : 'live';
    c.daySrc = Object.fromEntries(days.map((d, i) => [d, known[i] ? known[i].src : 'live']));
    return c;
  }

  /**
   * The chunk of a tier at `key`, loading it when it is not in memory. An open chunk (today, the
   * latest window) older than a minute is fetched again behind the cached copy.
   */
  function chunk(feed, tier, key) {
    const k = ckey(feed, tier, key);
    const have = lru.get(k);
    if (have) {
      // A newer summary than the one this was read under, and its period was still open then: the
      // file can have grown, so the caller waits for it to be read again (the copy in memory keeps
      // answering summaryAt meanwhile).
      const end = tier === 'latest' ? Infinity : chunkSpan(tier, key)[1];
      if (have.gen !== gen && grewSince(end, have.loadedAt))
        return loading.get(k) || load(feed, tier, key, k);
      const old = now() - have.loadedAt > REFRESH_MS;
      if (have.open && old && !loading.has(k)) load(feed, tier, key, k);
      return Promise.resolve(have);
    }
    return loading.get(k) || load(feed, tier, key, k);
  }
  function load(feed, tier, key, k) {
    const p = fetchChunk(feed, tier, key)
      .then((c) => {
        c.loadedAt = now();
        c.gen = gen;
        if (tier === 'latest') c.open = true;
        const pinned = tier === 'latest' || (tier === 'day' && key === isoDay(now()));
        const prev = lru.peek(k);
        lru.set(k, c, { pinned });
        if (prev) emit({ kind: 'chunk', feed, tier, key });
        return c;
      })
      .catch((e) => {
        // A network error is not remembered: the next request tries again.
        const have = lru.peek(k);
        if (have) return have;
        throw e;
      })
      .finally(() => loading.delete(k));
    loading.set(k, p);
    return p;
  }
  const loaded = (feed, tier, key) => lru.peek(ckey(feed, tier, key));

  /** Load the chunk of `tier` at t, and the one before when t is near its start (`lookback` ms). */
  async function ensure(feed, tier, t, { lookback = 0, ahead = 0 } = {}) {
    if (tier === 'latest') return [await chunk(feed, 'latest', 'latest')];
    const b = BUCKET_MS[tier];
    const tq = t - b;
    const key = chunkKey(tier, tq);
    const want = [key];
    const [s] = chunkSpan(tier, key);
    if (tq - lookback < s) want.unshift(stepKey(tier, key, -1));
    if (ahead) want.push(stepKey(tier, key, ahead > 0 ? 1 : -1));
    // The chunk at t must load (a network error rejects); the ones around it are a bonus.
    const keys = [...new Set(want)];
    const got = await Promise.all(
      keys.map((k) => (k === key ? chunk(feed, tier, k) : chunk(feed, tier, k).catch(() => null))),
    );
    // No row at or before t in its chunk: the last row may be in the chunk before.
    const c = got[keys.indexOf(key)];
    if (c && indexAt(c.t, tq) < 0 && !want.includes(stepKey(tier, key, -1)))
      await chunk(feed, tier, stepKey(tier, key, -1)).catch(() => null);
    return got;
  }

  // ---- values at a time

  function sampleOf(feed, m, c, i, t, tier) {
    const b = BUCKET_MS[tier] || 0;
    const rowT = c.t[i] + b;
    const day = isoDay(c.t[i]);
    const src = tier === 'latest' ? 'live' : (c.daySrc && c.daySrc[day]) || c.src || 'live';
    let shifted = null;
    if (src === 'backfill') {
      const p = provenanceAt(feed, c.t[i]);
      shifted = (p && p.shifted_to) || null;
    }
    const age = t - rowT;
    return {
      t: rowT,
      values: valuesAt(c, i, m.fields),
      age,
      stale: m.staleMin > 0 && age > m.staleMin * 60e3 + b,
      tier,
      src,
      shifted,
    };
  }

  /** A sample of one tier from memory: a Sample, null (loaded, no row at or before t) or undefined (not loaded). */
  function sampleIn(feed, m, t, tier) {
    if (tier === 'latest') {
      const c = loaded(feed, 'latest', 'latest');
      if (!c) return undefined;
      const i = indexAt(c.t, t);
      return i >= 0 ? sampleOf(feed, m, c, i, t, tier) : null;
    }
    const b = BUCKET_MS[tier];
    const key = chunkKey(tier, t - b);
    const c = loaded(feed, tier, key);
    if (!c) return undefined;
    let i = indexAt(c.t, t - b);
    if (i >= 0) return sampleOf(feed, m, c, i, t, tier);
    const prev = loaded(feed, tier, stepKey(tier, key, -1));
    if (!prev) {
      // The day before is known to be empty (an outage, or before the record): no data.
      if (tier === 'day' && dayEntry(feed, stepKey(tier, key, -1)) === null) return null;
      return undefined;
    }
    i = prev.n - 1;
    return i >= 0 ? sampleOf(feed, m, prev, i, t, tier) : null;
  }

  /** The tier a lookup at t prefers: the latest window near now, else what the clock's rate asked. */
  function preferred(feed, m, t) {
    const p = prefer.get(feed) || 'day';
    if (p === 'day' && inLatest(feed, t)) return 'latest';
    return m.rollups.includes(p) || p === 'day' ? p : 'day';
  }

  function peek(feed, t) {
    const m = meta(feed);
    if (!m) return settled || index || summary ? null : undefined;
    if (!Number.isFinite(t) || t > now() + AHEAD_MS) return null;
    const want = preferred(feed, m, t);
    const s = sampleIn(feed, m, t, want);
    if (s !== undefined) {
      if (s === null && want === 'latest') {
        // Before the window's first row: the day files may still hold it.
        const d = sampleIn(feed, m, t, 'day');
        if (d === undefined) ensure(feed, 'day', t).catch(() => {});
        return d;
      }
      return s;
    }
    ensure(feed, want, t).catch(() => {});
    // Meanwhile, the finest other tier already in memory.
    for (const tier of ['latest', ...TIERS]) {
      if (tier === want || (tier !== 'latest' && tier !== 'day' && !m.rollups.includes(tier))) continue;
      if (tier === 'latest' && !inLatest(feed, t)) continue;
      const o = sampleIn(feed, m, t, tier);
      if (o) return o;
    }
    return undefined;
  }

  async function at(feed, t, { tier } = {}) {
    await ready;
    const m = meta(feed);
    if (!m || !Number.isFinite(t)) return null;
    if (t > now() + AHEAD_MS) return null;
    const want = tier || preferred(feed, m, t);
    if (m.provenance) await provenanceOf(feed);
    await ensure(feed, want, t);
    let s = sampleIn(feed, m, t, want);
    if (s === null && want === 'latest') {
      await ensure(feed, 'day', t);
      s = sampleIn(feed, m, t, 'day');
    }
    return s ?? null;
  }

  // ---- rows over a span

  /**
   * Rows of a feed in [t0, t1] from memory, [ISO time, ...values]; undefined when a chunk is not
   * loaded. A rollup gives its `last` values, or `block` ('max', 'min', 'mean') of buckets that
   * ended by t1.
   */
  function rowsIn(feed, tier, t0, t1, block = 'cols') {
    if (tier === 'latest') {
      const c = loaded(feed, 'latest', 'latest');
      return c ? rowsOf(c, t0, t1) : undefined;
    }
    const b = BUCKET_MS[tier];
    const out = [];
    for (const key of chunkKeys(tier, t0 - b, t1 - b)) {
      const c = loaded(feed, tier, key);
      if (!c) return undefined;
      // A rollup row is stamped at the end of its bucket: its last value was recorded by then.
      for (const r of rowsOf(c, t0 - b, t1 - b, (b && c[block]) || c.cols)) {
        if (b) r[0] = iso(Date.parse(r[0]) + b);
        out.push(r);
      }
    }
    return out;
  }

  async function range(feed, t0, t1, { maxPoints = 2000, tier } = {}) {
    await ready;
    const m = meta(feed);
    if (!m || !(t1 >= t0)) return emptySeries(feed, m, tier || 'day');
    tier ||= tierForSpan(t1 - t0, maxPoints, m.rollups);
    if (tier !== 'day' && !m.rollups.includes(tier)) tier = 'day';
    const b = BUCKET_MS[tier];
    let parts;
    let used = tier;
    if (tier === 'day' && inLatest(feed, t0)) {
      const c = await chunk(feed, 'latest', 'latest');
      if (c.n && c.t[0] <= t0 + (m.staleMin || 30) * 60e3) {
        parts = [{ chunk: c, i0: firstAt(c.t, t0), i1: lastAt(c.t, t1) + 1 }];
        used = 'latest';
      }
    }
    if (!parts) {
      // A rollup keeps the buckets that ended by t1, as rowsIn and summaryAt do: the one still in
      // progress at t1 holds values from after it (a replay clock's chart would show the future).
      const keys = chunkKeys(tier, t0 - b, t1 - b);
      // A file that fails to load rejects the range: drawn as an outage, it would be a false one.
      const got = await Promise.all(keys.map((k) => chunk(feed, tier, k)));
      parts = got.map((c) => ({ chunk: c, i0: firstAt(c.t, t0 - b), i1: lastAt(c.t, t1 - b) + 1 }));
    }
    parts = parts.filter((p) => p.i1 > p.i0);
    const joined = join(parts, m.fields.length);
    const dec = decimate(joined, t0, t1, maxPoints, b);
    const gapMs = m.staleMin > 0 ? Math.max(m.staleMin * 60e3, 2 * (m.cadence_s || 0) * 1e3, 2 * b) : null;
    return {
      feed,
      tier: used,
      fields: m.fields,
      units: m.units,
      t: dec.t,
      cols: dec.cols,
      gaps: gapsOf(joined.t, t0 - b, t1, gapMs, now()).map(([a, z]) => [Math.max(a, t0), z]),
      gapMs,
      bucketMs: b,
      decimated: dec.decimated,
      src: [...new Set(parts.map((p) => p.chunk.src || 'live'))],
    };
  }
  const firstAt = indexFrom;
  const lastAt = indexAt;

  function emptySeries(feed, m, tier) {
    return {
      feed,
      tier,
      fields: m ? m.fields : [],
      units: m ? m.units : [],
      t: new Float64Array(0),
      cols: m ? m.fields.map(() => new Float64Array(0)) : [],
      gaps: [],
      gapMs: null,
      bucketMs: BUCKET_MS[tier] || 0,
      decimated: false,
      src: [],
    };
  }

  // ---- the whole state at a time

  /** How far back the summary of a feed looks, ms. */
  const lookbackOf = (feed, m) => LOOKBACK_MS[feed] ?? Math.max(3600e3, (m.staleMin || 0) * 60e3);

  /**
   * summary.json as it would have read at t: each feed's entry from its rows up to t, with
   * valid_until at the row time plus staleMin, so fresh(summaryAt(t), id, t) in the 3D view's
   * live.js works unchanged. At or after the newest summary's time, that summary itself. Feeds
   * whose files are not in memory yet are listed with `loading: true`; prefetch(t) loads them.
   * On a rollup tier (a fast clock) an entry carries `tier`: its values are each bucket's last, and
   * a peak over a window (the X-ray `peak6h`) comes from each bucket's max, so it is not missed,
   * timed to the end of its bucket.
   */
  function summaryAt(t) {
    if (!Number.isFinite(t)) return null;
    if (summary && t >= Date.parse(summary.generated)) return summary;
    if (!index && !summary) return null;
    const out = { v: 1, generated: iso(t), replay: true, feeds: {} };
    for (const feed of feedIds()) {
      const m = meta(feed);
      const d = defs.get(feed);
      const base = { title: m.title, source: m.source };
      const tier = preferred(feed, m, t);
      let rows = rowsIn(feed, tier, t - lookbackOf(feed, m), t);
      if (rows && !rows.length && tier === 'latest') rows = rowsIn(feed, 'day', t - lookbackOf(feed, m), t);
      if (rows === undefined) {
        out.feeds[feed] = { ...base, newest: null, valid_until: null, loading: true };
        continue;
      }
      const newest = rows.length ? rows[rows.length - 1][0] : null;
      const b = BUCKET_MS[tier] || 0;
      let entry = null;
      try {
        entry = d ? d.summary(rows, [], t) : rows.length ? { t: newest } : null;
        if (b && d && entry) {
          // The bucket's last value can miss a peak inside it; its max cannot.
          const top = d.summary(rowsIn(feed, tier, t - lookbackOf(feed, m), t, 'max'), [], t);
          for (const k of Object.keys(entry)) if (k.startsWith('peak') && top) entry[k] = top[k] ?? null;
        }
      } catch {
        entry = null;
      }
      out.feeds[feed] = {
        ...base,
        newest,
        valid_until: m.staleMin > 0 && newest ? iso(Date.parse(newest) + m.staleMin * 60e3 + b) : null,
        ...(entry || {}),
        ...(tier !== 'latest' && tier !== 'day' ? { tier } : {}),
      };
    }
    return out;
  }

  /**
   * What the live-model track's inputsAt() reads at t, in the shape the server's derive step
   * builds (services/ingest/derive.mjs snapshotOf): each feed's fields, units, newest row,
   * valid_until and rows up to t, over the day before it (the SEP fit's background window; the
   * server's windows are keepHours long, and an older event start comes in as inputsAt's
   * sepSince). Rows, never rollups: null until the files are in memory, which
   * prefetch(t, rate, { snapshot: true }) sees to.
   */
  function snapshotAt(t) {
    if (!Number.isFinite(t) || (!index && !summary)) return null;
    const feeds = {};
    for (const feed of feedIds()) {
      const m = meta(feed);
      const span = Math.min(SNAPSHOT_MS, (m.keepHours || 24) * 3600e3);
      const rows = inLatest(feed, t - span)
        ? rowsIn(feed, 'latest', t - span, t)
        : rowsIn(feed, 'day', t - span, t);
      if (rows === undefined) return null;
      const newest = rows.length ? rows[rows.length - 1][0] : null;
      feeds[feed] = {
        fields: m.fields,
        units: m.units,
        newest,
        valid_until: m.staleMin > 0 && newest ? iso(Date.parse(newest) + m.staleMin * 60e3) : null,
        rows,
      };
    }
    return { t: iso(t), feeds };
  }

  /**
   * Warm the cache for a replay clock at t running at `rate` (simulated seconds per second): per
   * feed, the chunk of the rate's tier at t (the latest window when t is in it), the one before
   * when t is near its start (what summaryAt reads), and the next one in the clock's direction:
   * at most three files a feed, at any rate. `snapshot` also loads the day files snapshotAt reads.
   * Resolves when they are in memory.
   */
  async function prefetch(t, rate = 0, { feeds: only, snapshot = false } = {}) {
    await ready;
    if (!Number.isFinite(t) || t > now() + AHEAD_MS) return;
    const ids = only || feedIds();
    await Promise.all(
      ids.map(async (feed) => {
        const m = meta(feed);
        if (!m) return;
        const tier = tierFor(rate, m.rollups);
        prefer.set(feed, tier);
        if (m.provenance) await provenanceOf(feed);
        const jobs = [];
        if (tier === 'day' && inLatest(feed, t)) jobs.push(ensure(feed, 'latest', t));
        else jobs.push(ensure(feed, tier, t, { lookback: lookbackOf(feed, m), ahead: Math.sign(rate) || 0 }));
        if (snapshot && !inLatest(feed, t - Math.min(SNAPSHOT_MS, (m.keepHours || 24) * 3600e3)))
          jobs.push(ensure(feed, 'day', t, { lookback: SNAPSHOT_MS }));
        await Promise.all(jobs.map((j) => j.catch(() => {})));
      }),
    );
  }

  // ---- coverage, storms, catalog

  /**
   * What the archive holds of a feed: { first, last, days, live_from, complete, missing, src }.
   * `missing` (days between first and last with no file) and `src` (live and backfilled ranges)
   * come from the per-year indexes and are filled once loadCoverage(feed) has read them;
   * `complete` says whether they have. null for an unknown feed.
   */
  function coverage(feed) {
    const m = meta(feed);
    if (!m || !index || !index.feeds[feed]) return null;
    const out = {
      first: m.first,
      last: m.last,
      days: index.feeds[feed].days ?? null,
      live_from: m.live_from,
      complete: false,
      missing: null,
      src: null,
      cov: null,
    };
    if (!m.first) return { ...out, complete: true, missing: [], src: { live: null, backfill: [] }, cov: {} };
    const all = {};
    for (const y of m.years) {
      const v = years.get(`${feed}/${y}`);
      if (!v || v instanceof Promise || !v.doc) return out;
      Object.assign(all, v.doc.days);
    }
    const missingDays = [];
    const backfill = [];
    let liveFrom = null;
    let liveTo = null;
    const cov = {};
    for (let d = Date.parse(`${m.first}T00:00:00Z`); isoDay(d) <= m.last; d += 86400e3) {
      const day = isoDay(d);
      const e = all[day];
      if (!e) {
        missingDays.push(day);
        continue;
      }
      cov[day] = e.cov;
      if (e.src === 'backfill') {
        const last = backfill[backfill.length - 1];
        if (last && isoDay(Date.parse(`${last[1]}T00:00:00Z`) + 86400e3) === day) last[1] = day;
        else backfill.push([day, day]);
      } else {
        liveFrom ??= day;
        liveTo = day;
      }
    }
    return {
      ...out,
      complete: true,
      missing: missingDays,
      src: { live: liveFrom ? [liveFrom, liveTo] : null, backfill },
      cov,
    };
  }

  async function loadCoverage(feed) {
    await ready;
    const m = meta(feed);
    if (!m) return null;
    await Promise.all(m.years.map((y) => yearIndex(feed, y)));
    return coverage(feed);
  }

  /**
   * latest/storms.json (storm episodes); null when there is none. The copy in memory answers for a
   * minute and while no newer summary has been seen; after that the next call fetches it again.
   */
  async function storms() {
    await ready;
    if (stormsMemo && now() - stormsMemo.at < REFRESH_MS && stormsMemo.gen === gen) return stormsMemo.doc;
    const path = (index && index.storms) || 'latest/storms.json';
    const doc = await getJSON(path, { fresh: true }).catch(() => (stormsMemo ? stormsMemo.doc : null));
    const changed = !stormsMemo || JSON.stringify(stormsMemo.doc) !== JSON.stringify(doc);
    stormsMemo = { doc, at: now(), gen };
    if (changed && doc) emit({ kind: 'storms' });
    return doc;
  }

  /**
   * The curated storms of the historical library (archive/events.json, which the index names as
   * `catalog`); null while the index names none, which costs no request. Read again after ten
   * minutes, as an import moves a storm from pending to complete.
   */
  async function catalog() {
    await ready;
    if (catalogMemo && now() - catalogMemo.at < MISSING_MS) return catalogMemo.doc;
    const path = index && index.catalog;
    const doc = path ? await getJSON(path).catch(() => null) : null;
    catalogMemo = { doc, at: now() };
    return doc;
  }

  // ---- polling

  async function refresh() {
    const changed = await loadSummary();
    if (changed || !index) await loadIndex();
    return changed;
  }
  const doc = globalThis.document;
  function schedule() {
    clearTimeout(timer);
    if (closed || !(poll > 0)) return;
    if (!doc || doc.visibilityState === 'visible') {
      timer = setTimeout(() => refresh().then(schedule), poll);
      timer?.unref?.(); // in Node (tests, tools) a poll never keeps the process alive
    }
  }
  const onVisible = () => {
    if (doc.visibilityState === 'visible') refresh().then(schedule);
    else clearTimeout(timer);
  };
  if (poll > 0 && doc) doc.addEventListener('visibilitychange', onVisible);

  // The page's one poll hands each new summary over; ready waits for its first answer.
  let first = null;
  if (live) {
    let answered;
    first = new Promise((r) => (answered = r));
    live.subscribe((doc) => {
      if (accept(doc, null) && settled) loadIndex();
      answered();
    });
    // a status other than 'pending' means the poll has answered; its summary, if any, is in by
    // the next microtask
    if (live.onStatus) live.onStatus((s) => s !== 'pending' && queueMicrotask(answered));
    else answered();
  }

  const ready = Promise.all([first || loadSummary(), loadIndex()]).then(() => {
    settled = true;
    schedule();
  });

  return {
    ready,
    get summary() {
      return summary;
    },
    get index() {
      return index;
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    meta,
    at,
    peek,
    range,
    summaryAt,
    snapshotAt,
    prefetch,
    coverage,
    loadCoverage,
    provenanceAt,
    storms,
    catalog,
    refresh,
    close() {
      closed = true;
      clearTimeout(timer);
      if (poll > 0 && doc) doc.removeEventListener('visibilitychange', onVisible);
    },
    /** Counts for tests and the debug overlay. */
    stats: () => ({ chunks: lru.size, bytes: lru.bytes, inFlight: active, queued: queue.length }),
  };
}
