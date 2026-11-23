/**
 * The series client the 3D view reads its replay through: a feed's value at any time and its rows
 * over any span, from this site's own /live/ directory (architecture 6.2, "Client API").
 *
 * SERIES CLIENT IMPORT. The one client is lane S's apps/shared/series/client.js. Until it is on
 * the integration branch, this file stands in for it with the same interface over the same files,
 * and is the only place the 3D view imports a series client from. When that file lands, this whole
 * module becomes the one line
 *
 *   export { createSeries } from '../../../shared/series/client.js';
 *
 * and nothing else changes: conditions.js, the time panel and the Now card's Details call only
 * the methods below, with the shapes the shared client documents.
 *
 *   ready              Promise: the summary and archive/index.json read, or settled empty
 *   summary, index     the newest summary.json and archive/index.json, or null
 *   subscribe(fn)      fn({ kind: 'summary' | 'chunk' | 'index' | 'storms' }); returns unsubscribe
 *   meta(feed)         { title, fields, units, cadence_s, staleMin, keepHours, first, last, years, rollups }
 *   range(feed, t0, t1, { maxPoints, tier })   Promise<Series>
 *   summaryAt(t)       summary.json as it read at t; feeds not in memory carry `loading: true`
 *   prefetch(t, rate)  load what summaryAt(t) reads at that clock rate
 *   coverage(feed), loadCoverage(feed)   { first, last, missing, src, cov, complete }
 *   storms(), catalog()   latest/storms.json, the archive's curated storms (index `catalog`)
 *   refresh()          read summary.json again (poll 0 leaves this to the caller)
 *
 * Option `live`: the page's one poll (live.js createLive). Given it, the client takes each new
 * summary from that poll and never fetches summary.json itself, so a change costs one request.
 *
 * Series  { feed, tier, fields, units, t: Float64Array, cols: Float64Array[], gaps: [t0, t1][],
 *           gapMs, bucketMs, src: string[] }
 *
 * Tiers: the latest window near now, day files, and the hourly and daily rollups
 * (services/ingest/rollup.mjs) for a fast clock or a long span. A rollup row is read at the end
 * of its bucket, its `last` values; a chart reads the bucket's `max` for the quantities whose
 * peaks matter (`peaks` below), so a spike inside an hour is not lost.
 */
import { FEEDS } from '../../../../services/ingest/feeds.mjs';

const HOUR = 3600e3;
const DAY = 86400e3;
export const BUCKET_MS = Object.freeze({ latest: 0, day: 0, '1h': HOUR, '1d': DAY });
const MISSING_MS = 10 * 60e3;
const REFRESH_MS = 60e3;
/** How far back summaryAt reads, as the server's summary code does (feeds.mjs). */
const LOOKBACK_MS = { alerts: 48 * HOUR, xrays: 6 * HOUR };
/** Fields a chart reads as each rollup bucket's maximum. */
const PEAKS = { protons: true, dprotons: true, electrons: true, xrays: true };

const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const isoDay = (ms) => iso(ms).slice(0, 10);

/** The tier a replay clock at `rate` (simulated s per s) reads: day files up to 1 h/s. Pure. */
export function tierFor(rate, rollups = ['1h', '1d']) {
  const r = Math.abs(rate || 0);
  const want = r <= 3600 ? 'day' : r <= 86400 ? '1h' : '1d';
  return want === 'day' || rollups.includes(want) ? want : rollups.includes('1h') ? '1h' : 'day';
}

/** The tier a span of `ms` reads: day files up to 3 days, hourly to 90 days, then daily. Pure. */
export function tierForSpan(ms, rollups = ['1h', '1d']) {
  const want = ms <= 3 * DAY ? 'day' : ms <= 90 * DAY ? '1h' : '1d';
  return want === 'day' || rollups.includes(want) ? want : rollups.includes('1h') ? '1h' : 'day';
}

/** Keys of the files of `tier` that hold [t0, t1]: days, months or years. Pure. */
export function chunkKeys(tier, t0, t1) {
  const keys = [];
  if (!(t1 >= t0)) return keys;
  if (tier === 'latest') return ['latest'];
  if (tier === 'day') {
    for (let d = Math.floor(t0 / DAY) * DAY; d <= t1; d += DAY) keys.push(isoDay(d));
    return keys;
  }
  const a = new Date(t0);
  const b = new Date(t1);
  if (tier === '1d') {
    for (let y = a.getUTCFullYear(); y <= b.getUTCFullYear(); y++) keys.push(String(y));
    return keys;
  }
  for (
    let y = a.getUTCFullYear(), m = a.getUTCMonth();
    y * 12 + m <= b.getUTCFullYear() * 12 + b.getUTCMonth();
    m++
  ) {
    if (m === 12) {
      m = 0;
      y++;
    }
    keys.push(`${y}-${String(m + 1).padStart(2, '0')}`);
  }
  return keys;
}

/**
 * When the period of a chunk key ends (ms): the day after a day file, the month after a monthly
 * hourly rollup, the year after a yearly daily rollup; the latest window never ends. Pure.
 */
export function periodEnd(tier, key) {
  if (tier === 'latest') return Infinity;
  const y = +key.slice(0, 4);
  if (tier === 'day') return Date.parse(`${key}T00:00:00Z`) + DAY;
  if (tier === '1h') return Date.UTC(y, +key.slice(5, 7), 1);
  return Date.UTC(y + 1, 0, 1);
}

/** The file of a chunk under the live directory. Pure. */
export function chunkPath(feed, tier, key) {
  if (tier === 'latest') return `latest/${feed}.json`;
  if (tier === 'day') return `archive/${feed}/${key.slice(0, 4)}/${key}.ndjson`;
  if (tier === '1h') return `archive/${feed}/rollup/1h/${key.slice(0, 4)}/${key}.ndjson`;
  return `archive/${feed}/rollup/1d/${key}.ndjson`;
}

/** Complete lines of an ndjson text as rows; a cut last line and lines that do not parse are dropped. Pure. */
export function parseLines(text) {
  const rows = [];
  const end = typeof text === 'string' ? text.lastIndexOf('\n') : -1;
  if (end < 0) return rows;
  for (const line of text.slice(0, end).split('\n')) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (Array.isArray(r) && typeof r[0] === 'string' && Number.isFinite(Date.parse(r[0]))) rows.push(r);
    } catch {
      // a damaged line is skipped, never fatal
    }
  }
  return rows;
}

/**
 * A chunk: rows [ISO, ...values] sorted by time, with their times in ms. A rollup's rows are
 * stamped at the end of their bucket and carry the `last` block as values; `max` keeps the
 * bucket maxima for charts. Pure.
 */
export function toChunk(rows, nFields, bucketMs = 0) {
  const out = [];
  const max = [];
  for (const r of rows) {
    const t = Date.parse(r[0]);
    if (!Number.isFinite(t)) continue;
    if (bucketMs) {
      if (r.length !== 2 + 4 * nFields) continue;
      out.push([iso(t + bucketMs), ...r.slice(2 + 3 * nFields)]);
      max.push(r.slice(2 + nFields, 2 + 2 * nFields));
    } else out.push(r);
  }
  const order = out.map((r, i) => i).sort((i, j) => Date.parse(out[i][0]) - Date.parse(out[j][0]));
  const rs = order.map((i) => out[i]);
  return {
    rows: rs,
    t: Float64Array.from(rs, (r) => Date.parse(r[0])),
    max: bucketMs ? order.map((i) => max[i]) : null,
  };
}

/** Index of the last time at or before t in a sorted array, -1 when none. Pure. */
export function indexAt(ts, t) {
  let lo = 0;
  let hi = ts.length - 1;
  let at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (ts[mid] <= t) {
      at = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return at;
}

/**
 * Spans with no row: between rows further apart than gapMs, and from the last row to t1 when that
 * is longer (not past `now`). Pure.
 */
export function gapsOf(ts, t0, t1, gapMs, now = Infinity) {
  const gaps = [];
  if (!(gapMs > 0)) return gaps;
  let prev = t0;
  for (const t of ts) {
    if (t - prev > gapMs) gaps.push([prev, t]);
    prev = Math.max(prev, t);
  }
  const end = Math.min(t1, now);
  if (end - prev > gapMs) gaps.push([prev, end]);
  return gaps;
}

/** @param {object} [o] see the head of this file; `poll` 0 leaves refresh() to the caller. */
export function createSeries({
  base = 'live/',
  fetch = globalThis.fetch?.bind(globalThis),
  now = Date.now,
  poll = REFRESH_MS,
  feeds = FEEDS,
  live = null,
} = {}) {
  const defs = new Map(feeds.map((f) => [f.id, f]));
  const subs = new Set();
  const inflight = new Map();
  const missing = new Map();
  const chunks = new Map(); // `${feed}|${tier}|${key}` -> chunk | Promise
  const years = new Map(); // `${feed}/${year}` -> doc | Promise
  const prefer = new Map(); // feed -> tier its clock last asked for
  let summary = null;
  let summaryText = '';
  let handed = 0;
  let index = null;
  let stormsMemo = null;
  let catalogMemo = null;
  let timer = null;
  // chunks whose period ends after this can have grown since they were read (loadSummary)
  let openSince = -Infinity;

  const emit = (ev) => {
    for (const fn of subs)
      try {
        fn(ev);
      } catch (e) {
        console.error(e);
      }
  };

  function getText(path, { fresh = false } = {}) {
    const miss = missing.get(path);
    if (miss != null && now() - miss < MISSING_MS) return Promise.resolve(null);
    if (inflight.has(path)) return inflight.get(path);
    const p = (async () => {
      if (!fetch) return null;
      try {
        const res = await fetch(base + path, { cache: fresh ? 'no-cache' : 'default' });
        if (res.status === 404 || res.status === 410) {
          missing.set(path, now());
          return null;
        }
        return res.ok ? await res.text() : null;
      } catch {
        return null;
      } finally {
        inflight.delete(path);
      }
    })();
    inflight.set(path, p);
    return p;
  }
  async function getJSON(path, opts) {
    const text = await getText(path, opts);
    try {
      return text == null ? null : JSON.parse(text);
    } catch {
      return null;
    }
  }

  async function loadSummary() {
    // the page's poll hands each new summary over (accept, below); this client never asks
    if (live) return false;
    const text = await getText('latest/summary.json', { fresh: true });
    if (text == null || text === summaryText) return false;
    try {
      return accept(JSON.parse(text), text);
    } catch {
      return false;
    }
  }
  /** A new summary: kept, and what it can have changed is read again. */
  function accept(next, text) {
    if (!next || next.v !== 1 || !next.feeds || next === summary) return false;
    summary = next;
    summaryText = text ?? `${next.generated}#${++handed}`;
    // What was still open when last read reads again: the latest windows, and every day file,
    // monthly hourly rollup, yearly daily rollup and per-year index whose period had not ended
    // by the previous summary (an hour's slack for the clocks). A chunk read before that summary
    // was cleared then if its period was open, so this covers each one once it can have grown.
    const since = openSince;
    openSince = now() - HOUR;
    for (const k of [...chunks.keys()]) {
      const [, tier, key] = k.split('|');
      if (tier === 'latest' || periodEnd(tier, key) > since) chunks.delete(k);
    }
    for (const k of [...years.keys()]) if (periodEnd('1d', k.slice(-4)) > since) years.delete(k);
    emit({ kind: 'summary' });
    return true;
  }
  async function loadIndex() {
    const doc = await getJSON('archive/index.json', { fresh: true });
    if (doc && doc.feeds) {
      index = doc;
      emit({ kind: 'index' });
    }
  }

  /** A feed's fields, units and timing: the archive index, else its definition. */
  function meta(feed) {
    const d = defs.get(feed);
    const e = index && index.feeds && index.feeds[feed];
    if (!d && !e) return null;
    return {
      id: feed,
      title: (e && e.title) || (d && d.title) || feed,
      source: d && d.source,
      fields: (e && e.fields) || (d ? d.fields.map((f) => f.name) : []),
      units: (e && e.units) || (d ? d.fields.map((f) => f.unit) : []),
      cadence_s: e ? e.cadence_s : d && d.cadence_s,
      staleMin: e ? e.staleMin : d && d.staleMin,
      keepHours: (e && e.keepHours) || (d && d.keepHours) || 24,
      first: (e && e.first) || null,
      last: (e && e.last) || null,
      years: (e && e.years) || [],
      rollups: (e && e.rollups) || [],
    };
  }

  /** archive/<feed>/YYYY/index.json, or { days: {} } for a year the archive does not hold. */
  function yearIndex(feed, year) {
    const k = `${feed}/${year}`;
    if (!years.has(k)) {
      const m = meta(feed);
      const p =
        m && m.years.includes(+year)
          ? getJSON(`archive/${feed}/${year}/index.json`, {
              fresh: periodEnd('1d', String(year)) > now() - HOUR,
            })
          : Promise.resolve(null);
      years.set(
        k,
        p.then((doc) => {
          const v = doc && doc.days ? doc : { days: {} };
          years.set(k, v);
          return v;
        }),
      );
    }
    return Promise.resolve(years.get(k));
  }

  const inLatest = (feed, m, t) => t >= now() - (m.keepHours || 24) * HOUR + 10 * 60e3;

  function loaded(feed, tier, key) {
    const c = chunks.get(`${feed}|${tier}|${key}`);
    return c && !(c instanceof Promise) ? c : undefined;
  }
  function chunk(feed, tier, key) {
    const k = `${feed}|${tier}|${key}`;
    if (chunks.has(k)) return Promise.resolve(chunks.get(k));
    const m = meta(feed);
    const n = m ? m.fields.length : 0;
    const b = BUCKET_MS[tier];
    const p = (async () => {
      let rows = [];
      if (tier === 'latest') {
        const doc = await getJSON(chunkPath(feed, tier, key), { fresh: true });
        rows = doc && Array.isArray(doc.rows) ? doc.rows : [];
      } else {
        const year = key.slice(0, 4);
        const yi = await yearIndex(feed, year);
        // a day the per-year index does not list is not asked for; a rollup exists where its days do
        const has =
          tier === 'day'
            ? !!yi.days[key]
            : Object.keys(yi.days).some((d) => d.startsWith(tier === '1h' ? key : year));
        // a file whose period is open (or just closed) skips the browser's cache
        const open = periodEnd(tier, key) > now() - HOUR;
        if (has) rows = parseLines(await getText(chunkPath(feed, tier, key), { fresh: open }));
      }
      const c = toChunk(rows, n, b);
      chunks.set(k, c);
      emit({ kind: 'chunk', feed });
      return c;
    })();
    chunks.set(k, p);
    return p;
  }

  /** Rows of [ISO, ...values] in [t0, t1] from loaded chunks; undefined while one is loading. */
  function rowsIn(feed, tier, t0, t1, block = 'last') {
    const b = BUCKET_MS[tier];
    const out = [];
    for (const key of chunkKeys(tier, t0 - b, t1)) {
      const c = loaded(feed, tier, key);
      if (!c) return undefined;
      const i0 = indexAt(c.t, t0 - 1) + 1;
      const i1 = indexAt(c.t, t1);
      for (let i = i0; i <= i1; i++)
        out.push(block === 'max' && c.max ? [c.rows[i][0], ...c.max[i]] : c.rows[i]);
    }
    return out;
  }

  /** How far back the summary of a feed reads, ms. */
  const lookback = (feed, m) => LOOKBACK_MS[feed] ?? Math.max(HOUR, (m.staleMin || 0) * 60e3);
  /** The tier summaryAt reads at t: the latest window when it holds the lookback, else the clock's. */
  function preferred(feed, m, t) {
    const tier = prefer.get(feed) || 'day';
    return tier === 'day' && inLatest(feed, m, t - lookback(feed, m)) ? 'latest' : tier;
  }

  async function range(feed, t0, t1, { maxPoints = 2000, tier } = {}) {
    await ready;
    const m = meta(feed);
    const empty = {
      feed,
      tier: tier || 'day',
      fields: m ? m.fields : [],
      units: m ? m.units : [],
      t: new Float64Array(0),
      cols: (m ? m.fields : []).map(() => new Float64Array(0)),
      gaps: [],
      gapMs: null,
      bucketMs: 0,
      src: [],
    };
    if (!m || !(t1 >= t0)) return empty;
    tier ||= tierForSpan(t1 - t0, m.rollups);
    if (tier !== 'day' && !m.rollups.includes(tier)) tier = 'day';
    // a span the latest window holds (its first row within staleMin of t0) reads that one file
    const slack = (m.staleMin || 30) * 60e3;
    if (tier === 'day' && t0 >= now() - (m.keepHours || 24) * HOUR - slack) {
      const c = await chunk(feed, 'latest', 'latest');
      if (c.t.length && c.t[0] <= t0 + slack) tier = 'latest';
    }
    const b = BUCKET_MS[tier];
    await Promise.all(chunkKeys(tier, t0 - b, t1).map((k) => chunk(feed, tier, k)));
    const rows = rowsIn(feed, tier, t0, t1, PEAKS[feed] ? 'max' : 'last') || [];
    // per-pixel min and max of every column when there are more rows than points, so a spike stays
    let keep = rows;
    if (rows.length > maxPoints * 2) {
      const per = Math.ceil(rows.length / maxPoints);
      const n = m.fields.length;
      keep = [];
      for (let i = 0; i < rows.length; i += per) {
        const grp = rows.slice(i, i + per);
        const lo = [grp[0][0]];
        const hi = [grp[grp.length - 1][0]];
        for (let f = 1; f <= n; f++) {
          const v = grp.map((r) => r[f]).filter((x) => typeof x === 'number' && Number.isFinite(x));
          lo.push(v.length ? Math.min(...v) : null);
          hi.push(v.length ? Math.max(...v) : null);
        }
        keep.push(lo, hi);
      }
    }
    const t = Float64Array.from(keep, (r) => Date.parse(r[0]));
    const cols = m.fields.map((_, f) =>
      Float64Array.from(keep, (r) =>
        typeof r[f + 1] === 'number' && Number.isFinite(r[f + 1]) ? r[f + 1] : NaN,
      ),
    );
    const gapMs = m.staleMin > 0 ? Math.max(m.staleMin * 60e3, 2 * (m.cadence_s || 0) * 1e3, 2 * b) : null;
    return {
      ...empty,
      tier,
      t,
      cols,
      gaps: gapsOf(
        Float64Array.from(rows, (r) => Date.parse(r[0])),
        t0,
        t1,
        gapMs,
        now(),
      ),
      gapMs,
      bucketMs: b,
      src: ['live'],
    };
  }

  /**
   * summary.json as it read at t: each feed's entry from its rows up to t, valid_until at the row
   * time plus staleMin, so fresh(summaryAt(t), id, t) works as it does live.
   */
  function summaryAt(t) {
    if (!Number.isFinite(t)) return null;
    if (summary && t >= Date.parse(summary.generated)) return summary;
    if (!index && !summary) return null;
    const out = { v: 1, generated: iso(t), replay: true, feeds: {} };
    for (const feed of defs.keys()) {
      const m = meta(feed);
      const d = defs.get(feed);
      const head = { title: m.title, source: m.source };
      const tier = preferred(feed, m, t);
      const back = lookback(feed, m);
      const rows = rowsIn(feed, tier, t - back, t);
      if (rows === undefined) {
        out.feeds[feed] = { ...head, newest: null, valid_until: null, loading: true };
        continue;
      }
      const newest = rows.length ? rows[rows.length - 1][0] : null;
      let entry = null;
      try {
        entry = rows.length || feed === 'alerts' ? d.summary(rows, [], t) : null;
      } catch {
        entry = null;
      }
      out.feeds[feed] = {
        ...head,
        newest,
        valid_until:
          m.staleMin > 0 && newest ? iso(Date.parse(newest) + m.staleMin * 60e3 + BUCKET_MS[tier]) : null,
        ...(entry || {}),
        ...(tier === '1h' || tier === '1d' ? { tier } : {}),
      };
    }
    return out;
  }

  /** Load what summaryAt(t) reads at a clock running at `rate`; resolves when it is in memory. */
  async function prefetch(t, rate = 0, { feeds: only } = {}) {
    await ready;
    if (!Number.isFinite(t) || t > now()) return;
    await Promise.all(
      (only || [...defs.keys()]).map(async (feed) => {
        const m = meta(feed);
        if (!m) return;
        const tier = tierFor(rate, m.rollups);
        prefer.set(feed, tier);
        const back = lookback(feed, m);
        const use = preferred(feed, m, t);
        await Promise.all(chunkKeys(use, t - back - BUCKET_MS[use], t).map((k) => chunk(feed, use, k)));
      }),
    );
  }

  /** What the archive holds of a feed, from the index and, once read, its per-year indexes. */
  function coverage(feed) {
    const m = meta(feed);
    if (!m || !index || !index.feeds[feed]) return null;
    const out = { first: m.first, last: m.last, complete: false, missing: null, src: null, cov: null };
    if (!m.first) return { ...out, complete: true, missing: [], src: { live: null, backfill: [] }, cov: {} };
    const all = {};
    for (const y of m.years) {
      const v = years.get(`${feed}/${y}`);
      if (!v || v instanceof Promise) return out;
      Object.assign(all, v.days);
    }
    const miss = [];
    const backfill = [];
    const cov = {};
    let live = null;
    for (let d = Date.parse(`${m.first}T00:00:00Z`); isoDay(d) <= m.last; d += DAY) {
      const day = isoDay(d);
      const e = all[day];
      if (!e) {
        miss.push(day);
        continue;
      }
      cov[day] = e.cov;
      if (e.src === 'backfill') {
        const last = backfill[backfill.length - 1];
        if (last && isoDay(Date.parse(`${last[1]}T00:00:00Z`) + DAY) === day) last[1] = day;
        else backfill.push([day, day]);
      } else live = live ? [live[0], day] : [day, day];
    }
    return { ...out, complete: true, missing: miss, src: { live, backfill }, cov };
  }
  async function loadCoverage(feed) {
    await ready;
    const m = meta(feed);
    if (!m) return null;
    await Promise.all(m.years.map((y) => yearIndex(feed, y)));
    return coverage(feed);
  }

  async function storms() {
    await ready;
    if (stormsMemo && now() - stormsMemo.at < REFRESH_MS && stormsMemo.text === summaryText)
      return stormsMemo.doc;
    const doc = await getJSON((index && index.storms) || 'latest/storms.json', { fresh: true });
    const changed = !stormsMemo || JSON.stringify(stormsMemo.doc) !== JSON.stringify(doc);
    stormsMemo = { doc, at: now(), text: summaryText };
    if (changed && doc) emit({ kind: 'storms' });
    return doc;
  }
  /** The curated storms: read once a session (a missing catalog is one 404, not one per look). */
  async function catalog() {
    await ready;
    catalogMemo ||= getJSON((index && index.catalog) || 'archive/catalog.json');
    return catalogMemo;
  }

  async function refresh() {
    const changed = await loadSummary();
    if (changed || !index) await loadIndex();
    return changed;
  }
  // The page's one poll (live.js) hands each new summary over, so summary.json is fetched once
  // per change (live-ux 4.1); ready waits for its first answer, whatever it was.
  let first = Promise.resolve();
  if (live) {
    let answered;
    first = new Promise((r) => (answered = r));
    live.subscribe((doc) => {
      if (accept(doc, null)) loadIndex();
      answered();
    });
    // 'ok' is set just before the subscribers hear the summary; a microtask later it is in
    live.onStatus?.((s) => s !== 'pending' && queueMicrotask(answered));
    if (!live.onStatus) answered();
  }
  const doc = globalThis.document;
  function schedule() {
    clearTimeout(timer);
    if (!(poll > 0) || (doc && doc.visibilityState !== 'visible')) return;
    timer = setTimeout(() => refresh().then(schedule), poll);
    timer?.unref?.();
  }
  const ready = Promise.all([live ? first : loadSummary(), loadIndex()]).then(schedule);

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
    range,
    summaryAt,
    prefetch,
    coverage,
    loadCoverage,
    storms,
    catalog,
    refresh,
    close() {
      clearTimeout(timer);
      poll = 0;
    },
  };
}
