/**
 * Live conditions in the 3D view, and replay: going live, leaving live, the conditions at the
 * clock's time, and the magnetopause following the solar wind measured at L1 (architecture 6.8).
 *
 * "Live is replay at t = now." Live, the card reads the page's one poll (RS_APP.live,
 * now/entry.js). Off live, this module asks the series client (apps/shared/series) for the summary as it
 * read at the clock's time and hands it to the Now card on RS_APP ('conditions'), so the card
 * shows each feed at that time with the same rules it uses live. The mode is derived here:
 *
 *   live      the clock is the present (or paused inside the live window, time.js)
 *   recorded  at the clock's time one of protons, X-rays, Kp, wind or field has a sample within
 *             its staleMin in this site's archive (our record or the historical library)
 *   modeled   anything else: before the record, in a gap of every feed, in the future
 *
 * The frame loop never waits: conditions are recomputed from memory a few times a second while
 * the clock moves, and a miss starts a prefetch that recomputes when it lands.
 */
import { createLive, fresh } from '../live.js';
import { rsApp } from '../now/rsapp.js';
import { createSeries } from '../../../shared/series/client.js';
import { spark as sparkOf } from '../../../../services/ingest/spark.mjs';
import { createDoseHistory } from './dosehistory.js';

/** The feeds whose record makes a time Recorded (live-ux 7.1), in the card's order. */
export const RECORD_FEEDS = Object.freeze(['protons', 'xrays', 'kp', 'wind', 'mag']);
const DAY = 86400e3;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * Why a feed has no current value at t: 'before_first' (before the feed's first archived day),
 * 'gap' (no sample within its staleMin), or null when it has one. Pure.
 */
export function reasonAt(summary, feed, t, first) {
  const e = summary && summary.feeds && summary.feeds[feed];
  if (first && t < Date.parse(`${first}T00:00:00Z`)) return 'before_first';
  if (!e || !e.newest || e.loading) return e && e.loading ? 'loading' : 'gap';
  if (e.valid_until && t > Date.parse(e.valid_until)) return 'gap';
  return null;
}

/**
 * The conditions at time t (architecture 6.8): { mode, t, summary, reasons, first, archival,
 * loading }. `st` is the app state (live, userCond), `series` the series client, `now` the wall
 * clock. Live: the newest summary. Off live: series.summaryAt(t), each RECORD_FEEDS feed with its
 * reason when it has no value, and the mode Recorded when at least one has. A time in the future
 * is Modeled, from the first millisecond past the wall clock. `archival` is true when the feeds with
 * values come from the historical library, and `backfilled` names those feeds ({ wind: true, ... }).
 * Pure, given the series' memory.
 */
export function conditionsAt({ st, series, now }, t) {
  if (st.live) return { mode: 'live', t, summary: series ? series.summary : null, reasons: {}, first: {} };
  const out = {
    mode: 'modeled',
    t,
    summary: null,
    reasons: {},
    first: {},
    archival: false,
    backfilled: {},
    loading: false,
  };
  if (!series || t > now) return out;
  const s = series.summaryAt(t);
  if (!s) return out;
  let any = false;
  let backfill = 0;
  for (const id of RECORD_FEEDS) {
    const m = series.meta(id);
    const first = m && m.first;
    out.first[id] = first || null;
    const why = reasonAt(s, id, t, first);
    out.reasons[id] = why;
    if (why === 'loading') out.loading = true;
    if (why) continue;
    any = true;
    const cov = series.coverage(id);
    const day = isoDay(t);
    if (cov && cov.src && cov.src.backfill.some(([a, z]) => day >= a && day <= z)) {
      backfill++;
      out.backfilled[id] = true;
    }
  }
  out.summary = s;
  out.mode = any ? 'recorded' : 'modeled';
  out.archival = any && backfill > 0;
  return out;
}

/** The magnetopause's inputs from a summary at t: { dp, bz, wind, mag } with defaults where absent. Pure. */
export function windInputs(summary, t, { dp0 = 2.0, bz0 = 0.0 } = {}) {
  const w = fresh(summary, 'wind', t);
  const m = fresh(summary, 'mag', t);
  const dp = w && w.pressure > 0 ? Math.min(20, Math.max(0.5, Math.round(w.pressure * 10) / 10)) : dp0;
  const bz = m && m.bz != null ? Math.min(10, Math.max(-20, Math.round(m.bz * 10) / 10)) : bz0;
  return { dp, bz, wind: !!w, mag: !!m };
}

/** Feeds whose sparkline takes each bucket's highest value (services/ingest/spark.mjs). */
const PEAK_SPARK = new Set(['protons', 'xrays']);

/**
 * The card's 24-hour sparklines ending at t, built from the series the way the ingest job builds
 * the summary's (services/ingest/spark.mjs), so a replayed card draws what the live one drew.
 */
async function sparkAt(series, t, now = Date.now()) {
  const docs = {};
  const want = { protons: 'protons', xrays: 'xrays', kp: 'kp', wind: 'wind', mag: 'mag' };
  const t0 = t - DAY - 3 * 3600e3;
  // inside the feeds' latest windows, their rows; further back, the hourly rollups (two files a
  // feed instead of two day files of a few hundred kB: a sparkline is a shape)
  const opts = t0 > now - 23.5 * 3600e3 ? { maxPoints: 4000 } : { maxPoints: 4000, tier: '1h' };
  await Promise.all(
    Object.entries(want).map(async ([k, feed]) => {
      const r = await series.range(feed, t0, t, opts);
      const num = (v) => (Number.isFinite(v) ? v : null);
      const rows = [];
      if (!r.bucketMs)
        for (let i = 0; i < r.t.length; i++)
          rows.push([new Date(r.t[i]).toISOString(), ...r.cols.map((c) => num(c[i]))]);
      else {
        // An hour of the rollups comes as its lowest and its highest value (apps/shared/series):
        // both half-hour buckets of that hour get its highest for the peak feeds, the middle of
        // the two for the others, as the ingest's sparkline takes the max or the mean.
        const hours = new Map();
        for (let i = 0; i < r.t.length; i++) {
          const h = Math.floor(r.t[i] / r.bucketMs) * r.bucketMs;
          if (!hours.has(h)) hours.set(h, []);
          hours.get(h).push(i);
        }
        const peak = PEAK_SPARK.has(feed);
        for (const [h, idx] of hours) {
          const vals = r.cols.map((c) => {
            const v = idx.map((i) => c[i]).filter(Number.isFinite);
            if (!v.length) return null;
            return peak ? Math.max(...v) : (Math.min(...v) + Math.max(...v)) / 2;
          });
          for (const half of [0, r.bucketMs / 2]) rows.push([new Date(h + half).toISOString(), ...vals]);
        }
      }
      docs[k] = { fields: r.fields.map((name) => ({ name })), rows };
    }),
  );
  return sparkOf(docs, t);
}

/** Install live conditions and replay on the app: publishes goLive, setLive, liveConditions, conditions. */
export function installLive(app) {
  const { st, $ } = app;
  const DP_DEFAULT = 2.0;
  const BZ_DEFAULT = 0.0;
  const rs = rsApp();
  // The first script's poll; a page without it (a test, an old cached first script) makes its own.
  const live = (rs.live ||= createLive());
  // The replay client reads the same directory and takes each summary from the page's one poll
  // (poll 0: it never polls summary.json itself). Opened from disk (the one-file offline copy) it
  // has no live directory a browser lets it read, and a refused fetch still logs an error, so it
  // never asks.
  const fromDisk = globalThis.location?.protocol === 'file:';
  const series = createSeries({ poll: 0, live, ...(fromDisk ? { fetch: null } : {}) });
  rs.provide('series', series);
  // The server's dose at the clock's time, off live (live/dosehistory.js)
  const doseHistory = createDoseHistory(fromDisk ? { fetch: null } : {});

  let cond = conditionsAt({ st, series, now: Date.now() }, st.ms);
  let sent = '';
  let sparkKey = '';
  let pendingKey = ''; // the half hour a timer is already set for
  let sparkTimer = 0;
  let pending = null;
  let coverageAsked = false;

  function goLive() {
    st.ms = Date.now();
    st.playing = true;
    st.rate = 1;
    st.live = true;
    app.store.touch('live', { nav: true });
    app.buildOrbits();
    app.probe.dirty = true;
    app.syncBar();
    refresh();
  }
  function setLive(on) {
    if (st.live === on) return;
    st.live = on;
    app.store.touch('live');
    refresh();
  }

  /**
   * The magnetopause: live, the solar wind measured at L1; recorded, the wind and field recorded
   * at the clock's time when both have a sample; otherwise the defaults. Inputs set by hand rule.
   */
  function liveConditions() {
    if (st.userCond) return;
    let how = '';
    let v = { dp: DP_DEFAULT, bz: BZ_DEFAULT, wind: false, mag: false };
    if (st.live) {
      v = windInputs(live.summary, Date.now(), { dp0: DP_DEFAULT, bz0: BZ_DEFAULT });
      if (v.wind) how = 'live';
    } else if (cond.mode === 'recorded') {
      const w = windInputs(cond.summary, cond.t, { dp0: DP_DEFAULT, bz0: BZ_DEFAULT });
      if (w.wind && w.mag) {
        v = w;
        how = 'recorded';
      }
    }
    if (v.dp === st.Dp && v.bz === st.Bz && how === ($('dpv').dataset.live || '')) return;
    st.Dp = v.dp;
    st.Bz = v.bz;
    $('dp').value = v.dp;
    $('bz').value = v.bz;
    $('dpv').textContent = v.dp.toFixed(1) + ' nPa' + (how && v.wind ? ` · ${how}` : '');
    $('bzv').textContent =
      (v.bz > 0 ? '+' : '') + v.bz.toFixed(1) + ' nT' + (how && v.mag ? ` · ${how}` : '');
    $('dpv').dataset.live = how;
    app.earth._magnetopause(st.Dp, st.Bz);
    app.publishInputs?.();
  }

  /** Recompute the conditions at the clock's time; tell the card when they change. */
  function refresh() {
    // off live for the first time: read which days each feed holds, and from where
    if (!st.live && !coverageAsked) {
      coverageAsked = true;
      Promise.all(RECORD_FEEDS.map((f) => series.loadCoverage(f)))
        .catch(() => {})
        .then(() => refresh());
    }
    cond = conditionsAt({ st, series, now: Date.now() }, st.ms);
    // Off live with a record, the dose the server computed for that moment: undefined while its
    // day loads, null where it has none.
    if (cond.mode === 'recorded') {
      const d = doseHistory.at(cond.t, () => refresh());
      cond.dose = d || null;
      cond.doseLoading = d === undefined;
    }
    if (cond.loading && !pending) {
      pending = series
        .prefetch(st.ms, st.playing ? st.rate : 0)
        .catch(() => {})
        .then(() => {
          pending = null;
          refresh();
        });
    }
    liveConditions();
    publish();
  }

  /** Send the conditions to the card (RS_APP 'conditions') when what it shows would change. */
  function publish() {
    const s = cond.summary;
    const key =
      cond.mode === 'live'
        ? 'live'
        : `${cond.mode}|${Math.floor(cond.t / 60e3)}|${cond.loading}|${cond.archival}|${s ? RECORD_FEEDS.map((f) => s.feeds[f]?.newest).join() : ''}|${cond.dose ? cond.dose.t : cond.doseLoading ? 'loading' : ''}`;
    if (key !== sent) {
      sent = key;
      rs.emit('conditions', { ...cond, spark: cond.mode === 'recorded' ? spark.doc : null });
    }
    scheduleSpark();
  }

  // Sparklines off live: built when the clock rests, or every half hour of clock time while it runs.
  const spark = { doc: null };
  function scheduleSpark() {
    if (cond.mode !== 'recorded') return;
    const key = String(Math.floor(cond.t / 1800e3));
    // refresh() runs every 250 ms off live, as often as the timer's delay: a timer already set for
    // this half hour must be left to fire, or it is cleared and set again for ever.
    if (key === sparkKey || key === pendingKey) return;
    // A jump (not the next half hour of a running clock) drops the old window's sparklines.
    if (sparkKey && Math.abs(+key - +sparkKey) > 1 && spark.doc) {
      spark.doc = null;
      sent = '';
    }
    pendingKey = key;
    clearTimeout(sparkTimer);
    sparkTimer = setTimeout(async () => {
      const t = cond.t;
      const doc = await sparkAt(series, t).catch(() => null);
      pendingKey = '';
      if (cond.mode !== 'recorded' || Math.floor(cond.t / 1800e3) !== Math.floor(t / 1800e3)) return;
      sparkKey = key;
      spark.doc = doc;
      sent = '';
      publish();
    }, 250);
  }

  // The clock moves every frame; the conditions follow it a few times a second, from memory.
  let last = 0;
  function update() {
    const now = performance.now();
    if (st.live || now - last < 250) return;
    last = now;
    refresh();
  }

  live.subscribe(() => refresh());
  series.subscribe((ev) => {
    if (ev.kind === 'index' || ev.kind === 'summary') refresh();
  });
  setInterval(refresh, 30e3);
  rs.actions.goLive = goLive;
  const api = {
    goLive,
    setLive,
    liveConditions,
    series,
    /** The conditions at the clock's time, as the card shows them. */
    conditions: () => cond,
    /** The server's dose entry at the clock's time off live (compact shape), or null. */
    replayDose: () => (!st.live && cond.mode === 'recorded' ? cond.dose : null),
  };
  Object.assign(app, api);
  return { ...api, update };
}
