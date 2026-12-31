/**
 * The time panel (live-ux 7.3), opened from the timeline's date: the record of this site's feeds
 * as four tracks with a playhead to scrub, the storms recorded here with a replay for each, the
 * storms of the historical library, the simulated storms, and Any date.
 *
 * Tracks come from the series client (apps/shared/series): the latest window, the hourly rollups or
 * the daily ones, as the span asks. Each feed is drawn only where it has data; outages and the
 * time before a feed's first day are hatched, and each track says since when it is recorded, so
 * no single "record starts" date appears anywhere. Storm markers are the episodes of
 * latest/storms.json at S1, G2 or R3 and above (a display filter: the file keeps every level).
 *
 * Scrubbing leaves Live and pauses at that moment; dragging to the right end returns to Live.
 * Replay sets the clock an hour before the storm, runs it at 5 min/s and flies to Earth (unless a
 * drawer is open). Replays show measured values and the magnetopause; the 3D view does not draw
 * measured solar protons, and the panel says so beside the list.
 */
import { say } from '../words.js';
import * as SR from '../../../../model/index.js';
import { eventFlare, drawnFlare, eventName } from '../flares.js';
import { esc } from '../ui.js';
import { openPop, closePop, isPopOpen, reflowPop } from './pop.js';
import { rsApp } from './rsapp.js';
import { PHONE } from './media.js';
import { LIVE_WINDOW_MS } from '../time.js';
import { makeScale } from '../../../shared/chart/scale.js';
import { timeTicks } from '../../../shared/chart/ticks.js';
import { S, R, G, gLevel } from '../../../shared/swpc-scales.js';
import { levelColor, COMPONENTS } from '../../../shared/palette.js';
import { kpText } from '../../../shared/kp.js';

/** The Any date range, as the date control always took it. */
export const DATE_MIN = Date.UTC(1800, 0, 1);
export const DATE_MAX = Date.UTC(2050, 11, 31, 23, 59);

/**
 * A typed UTC date as ms: "2003-10-29 06:00" (24-hour), with a T in place of the space, or a day
 * alone (its 00:00); null for anything else or outside the range. The field is plain text, not
 * the browser's datetime-local, which shows the visitor's 12-hour local format beside "UTC". Pure.
 */
export function parseDate(v) {
  const m = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?\s*$/.exec(String(v || ''));
  if (!m) return null;
  const [y, mo, d, h = 0, mi = 0] = m.slice(1).map((x) => (x == null ? undefined : +x));
  const t = Date.UTC(y, mo - 1, d, h, mi);
  const back = new Date(t);
  const real = back.getUTCMonth() === mo - 1 && back.getUTCDate() === d && h < 24 && mi < 60;
  return real && t >= DATE_MIN && t <= DATE_MAX ? t : null;
}

/** A time as the Any date field shows it: "2003-10-29 06:00", UTC. Pure. */
export const dateText = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');

const HOUR = 3600e3;
/** A track whose range failed to load (a network error, not an outage). */
const FAILED = Object.freeze({ failed: true });
const DAY = 86400e3;
/** The spans the panel offers. */
export const SPANS = Object.freeze([
  { id: '24h', label: '24 h', ms: DAY },
  { id: '7d', label: '7 d', ms: 7 * DAY },
  { id: '30d', label: '30 d', ms: 30 * DAY },
  { id: 'all', label: 'All', ms: null },
]);

/** The tracks: feed, field, label, axis, the line that marks its first storm level, color. */
export const TRACKS = Object.freeze([
  {
    feed: 'protons',
    field: 'ge10',
    label: 'Solar protons',
    y: 'log',
    lo: 0.05,
    hi: 100,
    ref: { v: S.levels[0].min, k: 'S1' },
    color: COMPONENTS.sep.color,
  },
  {
    feed: 'xrays',
    field: 'long',
    label: 'Solar X-rays',
    y: 'log',
    lo: 1e-8,
    hi: 1e-4,
    ref: { v: R.levels[0].min, k: 'R1' },
    color: COMPONENTS.flare.color,
  },
  {
    feed: 'kp',
    field: 'kp',
    label: 'Kp index',
    y: 'bars',
    lo: 0,
    hi: 9,
    ref: { v: G.levels[0].min, k: 'G1' },
  },
  {
    feed: 'wind',
    field: 'speed',
    label: 'Solar wind',
    y: 'linear',
    lo: 250,
    hi: 700,
    ref: null,
    color: COMPONENTS.solar_wind.color,
  },
]);

/** Storms worth a marker and a list entry (live-ux 7.4 rule 6): S1, G2 (Kp 6) or R3 (X1) and above. */
export const SHOW_FROM = Object.freeze({ S: 1, G: 2, R: 3 });
const WHAT = { S: 'radiation storm', G: 'geomagnetic storm', R: 'radio blackout' };

/** The episodes of storms.json the panel shows, newest first. Pure. */
export function shownEpisodes(doc) {
  const list = (doc && Array.isArray(doc.episodes) ? doc.episodes : []).filter(
    (e) => e && e.peak && e.peak.level >= (SHOW_FROM[e.scale] ?? 9),
  );
  return list.sort((a, b) => (a.start < b.start ? 1 : -1));
}

const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n) => String(n).padStart(2, '0');
/** "20 Nov 03:10 UTC", with the year when it is not this year. */
function when(ms, nowYear) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  return `${d.getUTCDate()} ${MO[d.getUTCMonth()]}${y !== nowYear ? ' ' + y : ''} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} UTC`;
}
/** "17 Nov" or "17 Nov 2003". */
function day(ymd, nowYear) {
  const d = new Date(`${ymd}T00:00:00Z`);
  const y = d.getUTCFullYear();
  return `${d.getUTCDate()} ${MO[d.getUTCMonth()]}${y !== nowYear ? ' ' + y : ''}`;
}
/** "9 h", "2 days". */
function duration(ms) {
  const h = Math.round(ms / HOUR);
  return h < 48 ? `${Math.max(1, h)} h` : `${Math.round(h / 24)} days`;
}

/** The peak of an episode as text: "peak 41 pfu", "Kp 7-", "X2.1". Pure. */
export function peakText(e) {
  const v = e.peak && e.peak.value;
  if (v == null || !Number.isFinite(+v)) return '';
  if (e.scale === 'S')
    return `peak ${v >= 100 ? Math.round(v).toLocaleString('en-US') : +(+v).toPrecision(2)} pfu`;
  if (e.scale === 'G') return `Kp ${kpText(+v)}`;
  const exp = Math.floor(Math.log10(v));
  const cls = exp >= -4 ? 'X' : exp >= -5 ? 'M' : exp >= -6 ? 'C' : 'B';
  const base = { X: 1e-4, M: 1e-5, C: 1e-6, B: 1e-7 }[cls];
  return `peak ${cls}${(v / base).toFixed(1)}`;
}

/**
 * Install the time panel on the app: publishes openTimePanel, closeTimePanel, timePanelOpen,
 * simulateStorm, replayAt. A link opens it with `u=time` (state/registry.js PANELS).
 */
export function installTimePanel(app) {
  const { st, $ } = app;
  const rs = rsApp();
  const phone = matchMedia(PHONE);
  const el = $('timepanel');
  const keys = Object.keys(SR.EVENTS);
  let span = '7d';
  let data = null; // { t0, t1, series: { feed: Series }, storms, catalog, meta }
  let loadKey = '';
  let showAll = false;
  let drag = null;
  let drawnLive = null; // whether the axis was drawn for a live clock

  el.innerHTML =
    `<div class="tp-h"><h2 id="tp-title">Time</h2>` +
    `<div class="tp-spans" role="radiogroup" aria-label="Span">${SPANS.map(
      (s) =>
        `<button type="button" role="radio" aria-checked="false" data-span="${s.id}">${s.label}</button>`,
    ).join('')}</div>` +
    `<button type="button" class="x" id="tp-x" aria-label="Close">×</button></div>` +
    `<div class="tp-tracks" id="tp-tracks">` +
    `<div class="tp-lanes" aria-hidden="true">${TRACKS.map(
      (k) =>
        `<div class="tp-lane" data-feed="${k.feed}"><span class="tp-ln">${say(k.label)}</span><span class="tp-since"></span></div>`,
    ).join('')}</div>` +
    `<div class="tp-plot" id="tp-plot" role="slider" tabindex="0" aria-label="Clock time: drag to replay a moment, the right end is live" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100">` +
    `<canvas id="tp-cv"></canvas><div class="tp-head" id="tp-head"><span id="tp-hl"></span></div>` +
    `<div class="tp-edge" id="tp-edge" hidden></div></div></div>` +
    `<p class="tp-key"><span class="tp-hatch" aria-hidden="true"></span>no record <span class="tp-tri" aria-hidden="true">▼</span>storm <span class="tp-hint">Drag to replay a moment; the right end is live.</span></p>` +
    `<section class="tp-sec" id="tp-rec"><h3>Storms recorded here</h3><div id="tp-rec-list"><p class="tp-note">Loading</p></div></section>` +
    `<section class="tp-sec" id="tp-lib" hidden><h3>From the library</h3><div id="tp-lib-list"></div></section>` +
    `<section class="tp-sec"><h3>Simulated storms</h3>` +
    `<ul class="tp-sims">${keys
      .map((k) => {
        const f = eventFlare(k);
        const E = SR.EVENTS[k];
        const sub = f ? (f.class ? `${f.class} flare at ${f.site}` : `flare at ${f.site}, before GOES`) : '';
        return `<li><button type="button" data-k="${k}" title="${esc(sub)}">${say(eventName(E.label))}</button></li>`;
      })
      .join('')}</ul>` +
    `<p class="tp-note">The model's version of each event: its measured proton spectrum, released by its recorded flare at the flare's date. Watch the flare, or skip to the wide view.</p></section>` +
    `<section class="tp-sec"><h3>Any date</h3><form class="tp-date" id="tp-date"><input type="text" id="tp-when" autocomplete="off" spellcheck="false" placeholder="YYYY-MM-DD HH:MM" aria-label="Date and time, UTC, 24-hour: year-month-day hours:minutes" /><span class="tp-utc">${say('UTC')}</span><button type="submit" class="btn sm">Go</button></form>` +
    `<p class="tp-note">1800 to 2050. Before our record and in the future: modeled only.</p></section>`;
  el.setAttribute('aria-labelledby', 'tp-title');
  const plot = $('tp-plot');
  const cv = $('tp-cv');

  // ------------------------------------------------------------ geometry
  const TOP = 16; // storm markers
  const AXIS = 20; // time labels
  const laneH = () => (phone.matches ? 40 : 38);
  const height = () => TOP + TRACKS.length * laneH() + AXIS;
  const spanOf = () => SPANS.find((s) => s.id === span) || SPANS[1];

  /** The span's ends: up to now, back over the span, or to the first day any track holds. */
  function ends(series) {
    const t1 = Date.now();
    const s = spanOf();
    if (s.ms) return { t0: t1 - s.ms, t1 };
    let first = t1 - 7 * DAY;
    for (const k of TRACKS) {
      const m = series && series.meta(k.feed);
      if (m && m.first) first = Math.min(first, Date.parse(`${m.first}T00:00:00Z`));
    }
    return { t0: first, t1 };
  }

  // ------------------------------------------------------------ data
  function load() {
    rs.when('series', async (series) => {
      await series.ready;
      const { t0, t1 } = ends(series);
      const key = `${span}|${Math.floor(t1 / 300e3)}`;
      if (key === loadKey && data) return draw();
      loadKey = key;
      const w = Math.max(200, plot.clientWidth || 600);
      const [ranges, storms, catalog] = await Promise.all([
        // A range that fails to load is FAILED, not null: a network error is never drawn as an
        // outage (docs/architecture/live-data.md).
        Promise.all(TRACKS.map((k) => series.range(k.feed, t0, t1, { maxPoints: w }).catch(() => FAILED))),
        series.storms().catch(() => null),
        series.catalog().catch(() => null),
      ]);
      if (loadKey !== key) return;
      // Anything that failed is fetched again on the next open, not kept for the 5-minute bucket.
      if (ranges.includes(FAILED) || !storms || !catalog) loadKey = '';
      data = {
        t0,
        t1,
        series: Object.fromEntries(TRACKS.map((k, i) => [k.feed, ranges[i]])),
        storms,
        catalog,
        meta: Object.fromEntries(TRACKS.map((k) => [k.feed, series.meta(k.feed)])),
      };
      renderLists();
      draw();
    });
  }

  // ------------------------------------------------------------ drawing
  function draw() {
    if (!data || el.hidden) return;
    const W = Math.max(100, plot.clientWidth);
    const H = height();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    plot.style.height = H + 'px';
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const { t0, t1 } = data;
    const xs = makeScale('time', [t0, t1], [0, W]);
    const LH = laneH();
    const year = new Date().getUTCFullYear();

    // lanes
    TRACKS.forEach((k, i) => {
      const y0 = TOP + i * LH;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.012)' : 'rgba(255,255,255,0.028)';
      ctx.fillRect(0, y0, W, LH);
    });
    // day grid and time labels
    ctx.font = '10.5px "IBM Plex Sans", system-ui, sans-serif';
    const ticks = timeTicks(xs, { measure: (s) => ctx.measureText(s).width });
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (const g of ticks.grid) {
      const x = Math.round(g.p) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, TOP);
      ctx.lineTo(x, TOP + TRACKS.length * LH);
      ctx.stroke();
    }
    ctx.fillStyle = '#8f8d86';
    ctx.textBaseline = 'alphabetic';
    // live, the playhead's "Live" tag sits at the right end of the axis row: no label under it
    const keep = st.live ? W - Math.max($('tp-hl').offsetWidth, 40) - 8 : W;
    drawnLive = !!st.live;
    for (const tk of ticks.ticks) {
      const tw = ctx.measureText(tk.label).width;
      const x = Math.max(0, Math.min(W - tw, tk.p - tw / 2));
      if (x + tw > keep) continue;
      ctx.fillText(tk.label, x, H - 6);
    }

    // storm bands, under the data
    const eps = shownEpisodes(data.storms).filter((e) => Date.parse(e.start) <= t1);
    for (const e of eps) {
      const a = Math.max(0, xs.fwd(Date.parse(e.start)));
      const z = Math.min(W, xs.fwd(e.end ? Date.parse(e.end) : t1));
      if (z < 0 || a > W) continue;
      ctx.fillStyle = hexA(levelColor(e.peak.level), 0.09);
      ctx.fillRect(a, TOP, Math.max(2, z - a), TRACKS.length * LH);
    }

    // tracks
    TRACKS.forEach((k, i) => {
      const y0 = TOP + i * LH;
      const failed = data.series[k.feed] === FAILED;
      const ser = failed ? null : data.series[k.feed];
      const m = data.meta[k.feed];
      const lane = el.querySelector(`.tp-lane[data-feed="${k.feed}"] .tp-since`);
      if (lane) lane.textContent = m && m.first ? `since ${day(m.first, year)}` : 'no record yet';
      const pad = 5;
      const fi = ser ? ser.fields.indexOf(k.field) : -1;
      const ts = ser ? ser.t : [];
      const vs = fi >= 0 ? ser.cols[fi] : [];
      let hi = k.hi;
      for (const v of vs)
        if (Number.isFinite(v) && v * (k.y === 'log' ? 2 : 1.08) > hi) hi = v * (k.y === 'log' ? 2 : 1.08);
      const ys = makeScale(
        k.y === 'log' ? 'log' : 'linear',
        [k.lo, k.y === 'bars' ? 9 : hi],
        [y0 + LH - pad, y0 + pad],
      );

      if (failed) {
        // could not load: said in words, no hatch (hatching means no record)
        ctx.fillStyle = 'rgba(185, 183, 176, 0.75)';
        ctx.fillText('Could not load: try again later', 8, y0 + LH / 2 + 4);
        return;
      }
      // no record: before the feed's first row, outages, and nothing at all
      const gaps = ser ? ser.gaps : [[t0, t1]];
      for (const [a, z] of gaps) hatch(ctx, xs.fwd(a), y0 + 1, xs.fwd(z) - xs.fwd(a), LH - 2);
      if (ser && !ts.length && !gaps.length) hatch(ctx, 0, y0 + 1, W, LH - 2);

      // the first storm level
      if (k.ref) {
        const yr = Math.round(ys.fwd(k.ref.v)) + 0.5;
        if (yr > y0 && yr < y0 + LH) {
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = hexA(levelColor(1), 0.45);
          ctx.beginPath();
          ctx.moveTo(0, yr);
          ctx.lineTo(W, yr);
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = hexA(levelColor(1), 0.75);
          ctx.font = '9.5px "IBM Plex Mono", ui-monospace, monospace';
          ctx.fillText(k.ref.k, W - 16, yr - 2);
          ctx.font = '10.5px "IBM Plex Sans", system-ui, sans-serif';
        }
      }
      if (!ts.length) return;
      if (k.y === 'bars') {
        const bw = Math.max(1, xs.fwd(t0 + 3 * HOUR) - xs.fwd(t0));
        for (let j = 0; j < ts.length; j++) {
          const v = vs[j];
          if (!Number.isFinite(v)) continue;
          const x = xs.fwd(ts[j]);
          const y = ys.fwd(Math.max(0.33, v));
          ctx.fillStyle = levelColor(gLevel(v));
          ctx.globalAlpha = gLevel(v) > 0 ? 0.95 : 0.6;
          ctx.fillRect(x, y, Math.max(1, bw - (bw > 3 ? 1 : 0)), y0 + LH - pad - y);
        }
        ctx.globalAlpha = 1;
        return;
      }
      // a line with a soft fill under it, broken at outages
      const gapMs = (ser && ser.gapMs) || Infinity;
      const segs = [];
      let cur = null;
      for (let j = 0; j < ts.length; j++) {
        const v = vs[j];
        if (!Number.isFinite(v) || (k.y === 'log' && !(v > 0)) || (cur && ts[j] - cur.lastT > gapMs)) {
          if (cur) segs.push(cur);
          cur = null;
          if (!Number.isFinite(v) || (k.y === 'log' && !(v > 0))) continue;
        }
        if (!cur) cur = { pts: [], lastT: ts[j] };
        cur.pts.push([xs.fwd(ts[j]), ys.fwd(v)]);
        cur.lastT = ts[j];
      }
      if (cur) segs.push(cur);
      const base = y0 + LH - 1;
      const grad = ctx.createLinearGradient(0, y0, 0, base);
      grad.addColorStop(0, hexA(k.color, 0.28));
      grad.addColorStop(1, hexA(k.color, 0.02));
      for (const sg of segs) {
        const p = sg.pts;
        ctx.beginPath();
        ctx.moveTo(p[0][0], base);
        for (const [x, y] of p) ctx.lineTo(x, y);
        ctx.lineTo(p[p.length - 1][0], base);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(p[0][0], p[0][1]);
        for (const [x, y] of p) ctx.lineTo(x, y);
        ctx.strokeStyle = k.color;
        ctx.lineWidth = 1.3;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    });

    // lane separators
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    for (let i = 0; i <= TRACKS.length; i++) {
      const y = Math.round(TOP + i * LH) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    // storm markers, on top
    ctx.font = '10px "IBM Plex Sans", system-ui, sans-serif';
    for (const e of eps) {
      const x = xs.fwd(Date.parse(e.start));
      if (x < -4 || x > W + 4) continue;
      ctx.fillStyle = levelColor(e.peak.level);
      ctx.beginPath();
      ctx.moveTo(x, TOP - 2);
      ctx.lineTo(x - 5, TOP - 11);
      ctx.lineTo(x + 5, TOP - 11);
      ctx.closePath();
      ctx.fill();
      const lbl = `${e.scale}${e.peak.level}`;
      const tw = ctx.measureText(lbl).width;
      ctx.fillText(lbl, x + 7 + tw > W ? x - 7 - tw : x + 7, TOP - 4);
    }
    placeHead();
  }

  /** The playhead at the clock's time, or an arrow at the edge the clock has left. */
  function placeHead() {
    if (!data) return;
    const W = plot.clientWidth;
    const { t0, t1 } = data;
    const t = st.live ? Date.now() : st.ms;
    const head = $('tp-head');
    const edge = $('tp-edge');
    const out = t < t0 ? 'before' : t > t1 + 5 * 60e3 ? 'after' : '';
    head.hidden = !!out;
    edge.hidden = !out;
    const year = new Date().getUTCFullYear();
    if (out) {
      edge.dataset.side = out;
      edge.textContent = out === 'before' ? `◀ ${when(t, year)}` : `${when(t, year)} ▶`;
    } else {
      const x = ((Math.min(t, t1) - t0) / (t1 - t0)) * W;
      head.style.transform = `translateX(${Math.round(x)}px)`;
      head.classList.toggle('flip', x > W - 64);
      head.classList.toggle('start', x < 64);
      $('tp-hl').textContent = st.live ? 'Live' : when(t, year).replace(' UTC', '');
    }
    head.dataset.live = String(!!st.live);
    // the axis leaves room for the Live tag only while live: draw again when that changes
    if (drawnLive !== !!st.live) draw();
    plot.setAttribute(
      'aria-valuenow',
      String(Math.round(((Math.min(Math.max(t, t0), t1) - t0) / (t1 - t0)) * 100)),
    );
    plot.setAttribute('aria-valuetext', st.live ? 'Live' : when(t, year));
  }

  // ------------------------------------------------------------ scrubbing
  const atLiveEnd = (t) => !!data && data.t1 - t < Math.max(LIVE_WINDOW_MS, (data.t1 - data.t0) / 150);
  function scrubTo(t) {
    if (!data) return;
    t = Math.min(Math.max(t, data.t0), data.t1);
    if (atLiveEnd(t)) {
      if (!st.live) app.goLive();
    } else {
      if (st.playing) app.setPlaying(false);
      app.setTime(t);
    }
    placeHead();
  }
  const tAt = (clientX) => {
    const r = plot.getBoundingClientRect();
    return data.t0 + ((clientX - r.left) / r.width) * (data.t1 - data.t0);
  };
  plot.addEventListener('pointerdown', (e) => {
    if (!data || e.button > 0) return;
    drag = { id: e.pointerId, x0: e.clientX, on: e.pointerType !== 'touch', raf: 0, x: e.clientX };
    plot.setPointerCapture?.(e.pointerId);
    if (drag.on) {
      plot.classList.add('scrub');
      scrubTo(tAt(e.clientX));
    }
  });
  plot.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // a touch scrubs once it moves sideways; a vertical move is the sheet's scroll (pointercancel)
    if (!drag.on && Math.abs(e.clientX - drag.x0) > 8) {
      drag.on = true;
      plot.classList.add('scrub');
    }
    if (!drag.on) return;
    drag.x = e.clientX;
    if (!drag.raf)
      drag.raf = requestAnimationFrame(() => {
        if (drag) {
          drag.raf = 0;
          scrubTo(tAt(drag.x));
        }
      });
  });
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (e && e.type === 'pointerup' && !drag.on && e.pointerType === 'touch') scrubTo(tAt(e.clientX));
    cancelAnimationFrame(drag.raf);
    drag = null;
    plot.classList.remove('scrub');
  };
  plot.addEventListener('pointerup', endDrag);
  plot.addEventListener('pointercancel', endDrag);
  plot.addEventListener('keydown', (e) => {
    if (!data) return;
    const step = (data.t1 - data.t0) / (e.shiftKey ? 10 : 100);
    const t = st.live ? data.t1 : st.ms;
    const go = {
      ArrowLeft: t - step,
      ArrowRight: t + step,
      PageDown: t - (data.t1 - data.t0) / 10,
      PageUp: t + (data.t1 - data.t0) / 10,
      Home: data.t0,
      End: data.t1,
    }[e.key];
    if (go == null) return;
    e.preventDefault();
    scrubTo(go);
  });

  // ------------------------------------------------------------ the lists
  function renderLists() {
    const year = new Date().getUTCFullYear();
    const eps = shownEpisodes(data.storms);
    const max = showAll ? eps.length : 5;
    const NOTE = `<p class="tp-note tp-honest">Replays show measured values and the magnetopause. The 3D view does not draw measured solar protons.</p>`;
    $('tp-rec-list').innerHTML = eps.length
      ? `<ul class="tp-eps">${eps
          .slice(0, max)
          .map((e) => {
            const a = Date.parse(e.start);
            const len = e.end ? duration(Date.parse(e.end) - a) : 'ongoing';
            const pk = peakText(e);
            return (
              `<li><b class="sc l${e.peak.level}" style="--lv:${levelColor(e.peak.level)}">${e.scale}${e.peak.level}</b>` +
              `<span class="tp-ew"><span class="tp-et">${esc(WHAT[e.scale])}${e.derived ? ', from measurements' : ''}</span>` +
              `<span class="tp-es">${esc(when(a, year))} · ${esc(len)}${pk ? ` · ${esc(pk)}` : ''}</span></span>` +
              `<button type="button" class="btn sm" data-replay="${esc(e.start)}">Replay</button></li>`
            );
          })
          .join('')}</ul>${
          eps.length > max
            ? `<button type="button" class="lnk tp-more" data-more="1">All ${eps.length} storms</button>`
            : ''
        }${NOTE}`
      : document.querySelector('meta[name="radiation-space-wiki"]')
        ? `<p class="tp-note">No storms recorded here yet. Our record grows every five minutes.</p>`
        : // the one-file offline copy carries no live record
          `<p class="tp-note">This offline copy has no recorded data. The simulated storms below work offline.</p>`;

    // the historical library: curated storms with their imported days (archive/events.json)
    const lib = ((data.catalog && data.catalog.storms) || []).filter((s) => s.status !== 'pending');
    $('tp-lib').hidden = !lib.length;
    $('tp-lib-list').innerHTML = lib.length
      ? `<ul class="tp-eps">${lib
          .map((s) => {
            const lv = ['S', 'G', 'R']
              .filter((k) => s.max && s.max[k] > 0)
              .map(
                (k) => `<b class="sc l${s.max[k]}" style="--lv:${levelColor(s.max[k])}">${k}${s.max[k]}</b>`,
              )
              .join('');
            const at = libraryStart(s);
            const first = libraryFirst(s);
            const early = first && at && Date.parse(first) < Date.parse(at) - 6 * HOUR;
            return (
              `<li><span class="tp-lv">${lv}</span><span class="tp-ew"><span class="tp-et">${esc(s.title)}</span>` +
              `<span class="tp-es">${esc(day(s.from, year))} to ${esc(day(s.to, year))}${s.status === 'importing' ? ' · still importing' : ''}` +
              `${early ? ` · <button type="button" class="lnk" data-replay="${esc(first)}" data-tip="Replay the build-up from ${esc(when(Date.parse(first), year))}">from the start</button>` : ''}</span></span>` +
              (at ? `<button type="button" class="btn sm" data-replay="${esc(at)}">Replay</button>` : '') +
              `</li>`
            );
          })
          .join(
            '',
          )}</ul><p class="tp-note">NOAA, GFZ and OMNI archival data, imported into this site's record. ${NOTE.replace(/<\/?p[^>]*>/g, '')}</p>`
      : '';
    reflowPop();
  }

  /**
   * Where a library storm's replay starts, so the storm itself arrives within minutes of pressing
   * Replay: its strongest episode (the one nearest its headline moment, share_t, when levels tie),
   * or 2 h before share_t when that is earlier; replayAt then backs off another hour. A storm's
   * first episode is often a minor one days before (Halloween 2003 starts with an R3 on 19 Oct,
   * nine days before the X17), which the "from the start" link still offers.
   */
  function libraryStart(s) {
    const eps = shownEpisodes({ episodes: s.episodes || [] });
    const share = s.share_t ? Date.parse(s.share_t) : NaN;
    const top = Math.max(-1, ...eps.map((e) => e.peak.level));
    const near = (e) =>
      Number.isFinite(share) ? Math.abs(Date.parse(e.start) - share) : -Date.parse(e.start);
    const best = eps.filter((e) => e.peak.level === top).sort((a, b) => near(a) - near(b))[0];
    const t = Math.min(
      best ? Date.parse(best.start) : Infinity,
      Number.isFinite(share) ? share - 2 * HOUR : Infinity,
    );
    return Number.isFinite(t) ? new Date(t).toISOString() : null;
  }
  /** A library storm's first episode at the display levels, for the "from the start" link. */
  function libraryFirst(s) {
    const first = shownEpisodes({ episodes: s.episodes || [] }).at(-1);
    return first ? first.start : null;
  }

  /**
   * Replay from `startIso`: the clock an hour before, at 5 min/s, playing; the camera flies to
   * Earth unless a drawer is open (its place stays); the panel closes. Nothing jumps at the end.
   */
  function replayAt(startIso) {
    const t = Date.parse(startIso) - HOUR;
    if (!Number.isFinite(t)) return;
    closePop();
    app.setTime(t);
    app.setRate(300);
    app.setPlaying(true);
    if (!document.body.dataset.right && st.focus !== 'earth') app.flyTo('earth');
  }

  // ------------------------------------------------------------ opening
  function syncSpans() {
    for (const b of el.querySelectorAll('[data-span]'))
      b.setAttribute('aria-checked', String(b.dataset.span === span));
  }
  function openTimePanel(anchor) {
    $('tp-when').value = dateText(st.ms);
    for (const b of el.querySelectorAll('[data-k]'))
      b.setAttribute('aria-current', String(st.event.on && b.dataset.k === st.event.key));
    // the clock outside the chosen span: show it all
    const s = spanOf();
    if (!st.live && s.ms && st.ms < Date.now() - s.ms) span = st.ms < Date.now() - 30 * DAY ? 'all' : '30d';
    syncSpans();
    const sheet = phone.matches;
    el.classList.toggle('as-sheet', sheet);
    if (!openPop(el, anchor || $('tl-date'), { side: 'top', align: 'center', sheet, near: $('timeline') }))
      return;
    if (sheet) rs.emit('sheet', 'time');
    requestAnimationFrame(() => {
      draw();
      load();
    });
  }

  /** Start reference event `key` at its flare's time with a guided view. */
  function simulateStorm(key) {
    const f = eventFlare(key);
    const own = drawnFlare(key, st.event.flare) || { flare: st.event.flare, west: st.event.west };
    app.setEvent({ key, ...own });
    if (f) app.setTime(f.ms);
    app.applyPreset('Solar storm');
  }

  el.addEventListener('click', (e) => {
    if (e.target.closest('#tp-x')) return void closePop();
    const sp = e.target.closest('[data-span]');
    if (sp) {
      span = sp.dataset.span;
      syncSpans();
      loadKey = '';
      load();
      return;
    }
    const rp = e.target.closest('[data-replay]');
    if (rp) return replayAt(rp.dataset.replay);
    if (e.target.closest('[data-more]')) {
      showAll = true;
      renderLists();
      return;
    }
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    closePop();
    simulateStorm(b.dataset.k);
  });
  el.addEventListener('keydown', (e) => {
    const sp = e.target.closest('[data-span]');
    if (!sp || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const i = SPANS.findIndex((s) => s.id === sp.dataset.span);
    const n = SPANS[(i + (e.key === 'ArrowRight' ? 1 : SPANS.length - 1)) % SPANS.length];
    el.querySelector(`[data-span="${n.id}"]`).click();
    el.querySelector(`[data-span="${n.id}"]`).focus();
    e.preventDefault();
  });
  $('tp-date').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = parseDate($('tp-when').value);
    if (t == null) {
      $('tp-when').setCustomValidity('A UTC date from 1800 to 2050, as 2003-10-29 06:00');
      $('tp-when').reportValidity();
      return;
    }
    closePop();
    app.setTime(t);
  });
  $('tp-when').addEventListener('input', () => $('tp-when').setCustomValidity(''));

  // the playhead follows the clock while the panel is open
  setInterval(() => {
    if (isPopOpen(el) && !drag) placeHead();
  }, 250);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => isPopOpen(el) && draw()).observe(plot);
  rs.on('sheet', (name) => {
    if (name !== 'time' && isPopOpen(el) && el.classList.contains('as-sheet')) closePop();
  });

  const timePanelOpen = () => isPopOpen(el);
  const closeTimePanel = () => timePanelOpen() && closePop();
  Object.assign(app, { openTimePanel, closeTimePanel, timePanelOpen, simulateStorm, replayAt });
  return { openTimePanel, simulateStorm, replayAt };
}

/** "#rrggbb" with alpha, as rgba(). */
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Diagonal hatching over a rectangle: no record. */
function hatch(ctx, x, y, w, h) {
  if (!(w > 0.5)) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let s = x - h; s < x + w; s += 6) {
    ctx.moveTo(s, y + h);
    ctx.lineTo(s + h, y);
  }
  ctx.stroke();
  ctx.restore();
}
