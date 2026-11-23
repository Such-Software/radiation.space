/**
 * GOES integral protons to a solar energetic particle spectrum at 1 AU.
 *
 * Pure functions, no I/O. The steps, each with its rule in conventions.js:
 *
 *   1. event: is a proton event on at t, and since when (NOAA's definition, sepEvent)
 *   2. background: each channel's median over the day before the event start
 *   3. channels: each fitted channel at t as a point, 4 pi (I - B), or an upper limit, 4 pi I
 *   4. fitBand: the Band function in rigidity used for the reference events [ref:band_1993]
 *      [ref:raukunen_2018], fitted by least squares in log J with the limits as one-sided
 *      penalties; accepted when every channel is within sepAccept
 *   5. otherwise the points as a table of integral intensity, with the exponential tail of King
 *      (1974) fitted to the top two [ref:king_1974]
 *
 * J is the omnidirectional integral intensity, 4 pi times the GOES directional intensity in pfu
 * (cm^-2 s^-1 sr^-1), assuming isotropy: cm^-2 s^-1, the unit of a measured spectrum in
 * model/src/sep.js. The result's `spectrum` is the object evaluate() takes with sepMode 'rate'.
 *
 * Proton rows are the feed's rows, [time, ...values] with time an ISO 8601 string or ms, and the
 * values in the order of `fields` (the `protons` feed of services/ingest/feeds.mjs: ge1, ge5, ...,
 * ge500, in pfu; null where there is no value).
 */
import { bandInt } from '../../../model/src/sep.js';
import { rigidity } from '../../../model/src/kinematics.js';
import { RULES, CONVENTIONS } from './conventions.js';

const C = CONVENTIONS;
const MIN = 60e3;
const ms = (t) => (typeof t === 'number' ? t : Date.parse(t));
const iso = (t) => new Date(t).toISOString().replace('.000Z', 'Z');

/** Rows as { t: ms[], col(name): (number|null)[] }, sorted by time. */
export function protonSeries(fields, rows) {
  const names = fields.map((f) => (typeof f === 'string' ? f : f.name));
  const sorted = rows.map((r) => [ms(r[0]), ...r.slice(1)]).sort((a, b) => a[0] - b[0]);
  const t = sorted.map((r) => r[0]);
  const cols = {};
  names.forEach((n, i) => (cols[n] = sorted.map((r) => (typeof r[i + 1] === 'number' ? r[i + 1] : null))));
  return { t, col: (n) => cols[n] || null };
}

/** Index of the last time at or before t, or -1. */
function lastAtOrBefore(ts, t) {
  let lo = 0,
    hi = ts.length - 1,
    k = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (ts[m] <= t) {
      k = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  return k;
}

/**
 * Proton events in a series, by NOAA's definition: each { start, end, on } in ms, `end` the last
 * point at or above the threshold (null while the event is on at the series' end).
 */
export function events(series) {
  const { channel, pfu, points } = RULES.sepEvent;
  const t = series.t,
    v = series.col(channel) || [],
    gap = C.eventGapMaxMin * MIN;
  const out = [];
  let run = [], // consecutive points at or above the threshold while off
    cur = null;
  for (let i = 0; i < t.length; i++) {
    const x = v[i];
    if (x == null) continue;
    if (cur) {
      if (x >= pfu) cur.end = t[i];
      else {
        cur.on = false;
        out.push(cur);
        cur = null;
      }
      continue;
    }
    if (x >= pfu) {
      if (run.length && t[i] - run[run.length - 1] > gap) run = [];
      run.push(t[i]);
      if (run.length >= points) {
        cur = { start: run[0], end: t[i], on: true };
        run = [];
      }
    } else run = [];
  }
  if (cur) out.push(cur);
  return out;
}

/** The event on at t, from the points at or before t, or null. */
export function eventAt(series, t) {
  const k = lastAtOrBefore(series.t, t);
  if (k < 0) return null;
  const upto = { t: series.t.slice(0, k + 1), col: (n) => series.col(n)?.slice(0, k + 1) ?? null };
  const ev = events(upto),
    last = ev[ev.length - 1];
  return last && last.on ? { ...last, previous: ev.slice(0, -1) } : null;
}

const median = (a) => {
  const s = a.slice().sort((x, y) => x - y),
    n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : 0.5 * (s[n / 2 - 1] + s[n / 2])) : null;
};

/**
 * Each fitted channel's median over the sepBackgroundHours before `start`, with the number of
 * points it rests on. Channels with no point there get B = 0.
 */
export function background(series, start) {
  const t0 = start - C.sepBackgroundHours * 3600e3,
    expect = (C.sepBackgroundHours * 60) / 5;
  const out = {};
  for (const [name] of C.sepFitChannels) {
    const col = series.col(name) || [],
      vals = [];
    for (let i = 0; i < series.t.length; i++)
      if (series.t[i] >= t0 && series.t[i] < start && col[i] != null && col[i] >= 0) vals.push(col[i]);
    out[name] = { B: vals.length ? median(vals) : 0, n: vals.length, coverage: vals.length / expect };
  }
  return out;
}

/**
 * Each fitted channel at t (its newest value no older than protonsMaxAgeMin): a point at
 * 4 pi (I - B) when I - B >= B, otherwise an upper limit at 4 pi I. Channels with no value are
 * left out.
 */
export function channelsAt(series, t, bg) {
  const k = lastAtOrBefore(series.t, t),
    out = {};
  for (const [name, E] of C.sepFitChannels) {
    const col = series.col(name) || [];
    let I = null;
    for (let i = k; i >= 0 && t - series.t[i] <= C.protonsMaxAgeMin * MIN; i--)
      if (col[i] != null) {
        I = col[i];
        break;
      }
    if (!(I > 0)) continue;
    const B = bg[name]?.B ?? 0,
      point = I - B >= C.sepPointIfAbove * B;
    out[name] = { E, I, B, point, J: 4 * Math.PI * (point ? I - B : I) };
  }
  return out;
}

// --------------------------------------------------------------------------------- the fit
const RofE = (E) => rigidity(E, 1);
/** Band parameters [J0, g1, g2, R0] from the fit variables [ln J0, g1, g2 - g1, ln R0]. */
const band = (x) => [Math.exp(x[0]), x[1], x[1] + x[2], Math.exp(x[3])];
const B_ = C.sepFitBounds;
const LO = [Math.log(B_.J0[0]), B_.g1[0], B_.dg[0], Math.log(B_.R0[0])],
  HI = [Math.log(B_.J0[1]), B_.g1[1], B_.dg[1], Math.log(B_.R0[1])];
const clamp = (x) => x.map((v, i) => Math.min(HI[i], Math.max(LO[i], v)));

function residuals(x, data) {
  const p = band(x);
  return data.map(({ R, lnJ, point }) => {
    const m = bandInt(R, p),
      r = (m > 0 ? Math.log(m) : -700) - lnJ;
    return point ? r : Math.max(r, 0);
  });
}
const cost = (r) => r.reduce((s, v) => s + v * v, 0);

/** Solve the 4 x 4 system A d = b by Gaussian elimination with partial pivoting. */
function solve(A, b) {
  const n = b.length,
    M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-300) return null;
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const d = new Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * d[k];
    d[r] = s / M[r][r];
  }
  return d;
}

/** Levenberg-Marquardt from x0, numerical Jacobian, variables held inside the bounds. */
function levenbergMarquardt(x0, data) {
  let x = clamp(x0),
    r = residuals(x, data),
    f = cost(r),
    lambda = 1e-3;
  for (let iter = 0; iter < 200; iter++) {
    const J = data.map(() => new Array(4));
    for (let j = 0; j < 4; j++) {
      const h = 1e-6 * Math.max(1, Math.abs(x[j])),
        xh = x.slice();
      xh[j] += h;
      const rh = residuals(xh, data);
      for (let i = 0; i < data.length; i++) J[i][j] = (rh[i] - r[i]) / h;
    }
    const A = [0, 1, 2, 3].map((a) =>
      [0, 1, 2, 3].map((b) => data.reduce((s, _, i) => s + J[i][a] * J[i][b], 0)),
    );
    const g = [0, 1, 2, 3].map((a) => data.reduce((s, _, i) => s + J[i][a] * r[i], 0));
    let improved = false;
    while (lambda < 1e12) {
      const Ad = A.map((row, i) => row.map((v, k) => v + (i === k ? lambda * (A[i][i] + 1e-12) : 0)));
      const d = solve(
        Ad,
        g.map((v) => -v),
      );
      if (!d) {
        lambda *= 10;
        continue;
      }
      const xn = clamp(x.map((v, i) => v + d[i])),
        rn = residuals(xn, data),
        fn = cost(rn);
      if (fn < f) {
        const done = f - fn < 1e-14 * (1 + f);
        x = xn;
        r = rn;
        f = fn;
        lambda = Math.max(lambda / 10, 1e-12);
        improved = !done;
        break;
      }
      lambda *= 10;
    }
    if (!improved) break;
  }
  return { x, cost: f };
}

/**
 * Band fit to integral channels.
 * @param {Array<{E: number, J: number, point: boolean}>} chans threshold energies (MeV) and J
 *   in cm^-2 s^-1: points, or upper limits when `point` is false
 * @returns {{band: number[], cost: number, ratios: number[], accepted: boolean, worst: number}}
 *   `ratios`: model over observation per channel, in order; `worst`: the ratio furthest from 1
 *   among the points; `accepted` by CONVENTIONS.sepAccept (points within it, limits not above its top)
 */
export function fitBand(chans) {
  const data = chans.map((c) => ({ R: RofE(c.E), lnJ: Math.log(c.J), point: c.point }));
  const pts = chans.filter((c) => c.point);
  const ref = pts.find((c) => c.E >= 10) || pts[0];
  let best = null;
  for (const g1 of C.sepFitStarts.g1)
    for (const R0 of C.sepFitStarts.R0) {
      // J0 from the reference channel, with g2 - g1 = 4: the middle of the reference events
      const R = RofE(ref.E),
        J0 = ref.J * Math.pow(R, g1) * Math.exp(R / R0);
      const s = levenbergMarquardt([Math.log(J0), g1, 4, Math.log(R0)], data);
      if (!best || s.cost < best.cost) best = s;
    }
  const p = band(best.x);
  const ratios = chans.map((c) => bandInt(RofE(c.E), p) / c.J);
  const [lo, hi] = CONVENTIONS.sepAccept;
  let worst = 1;
  chans.forEach((c, i) => {
    if (c.point && Math.abs(Math.log(ratios[i])) > Math.abs(Math.log(worst))) worst = ratios[i];
  });
  const accepted = chans.every((c, i) => (c.point ? ratios[i] >= lo && ratios[i] <= hi : ratios[i] <= hi));
  return { band: p, cost: best.cost, ratios, accepted, worst };
}

/**
 * The points as a table of integral intensity, for evaluate(): energies ascending, intensities
 * strictly falling (a point that does not fall below the one before is dropped), at least two
 * rows. The tail above the last row is left to model/src/sep.js, which fits the exponential to
 * the top two. Returns null when fewer than two rows remain.
 */
export function pointTable(chans) {
  const rows = [];
  for (const c of chans.filter((x) => x.point).sort((a, b) => a.E - b.E))
    if (!rows.length || c.J < rows[rows.length - 1][1]) rows.push([c.E, c.J]);
  return rows.length >= 2 ? rows : null;
}

const sig = (v) => Number(v.toPrecision(4));

/**
 * The SEP input at time t, or null outside an event.
 * @param {{fields: Array<string|{name: string}>, rows: Array}} protons proton rows reaching back
 *   at least sepBackgroundHours before the event start
 * @param {number} t time, ms
 * @param {{since?: number|string}} [opts] the event start when the caller knows it and the rows do
 *   not reach it (the live job keeps it between runs)
 * @returns {null|{state: 'unknown', flags: string[]}|object} null outside an event; `unknown`
 *   when the newest >=10 MeV point is older than protonsMaxAgeMin; during an event:
 *   { measured: true, since: ISO start, band: [J0, g1, g2, R0] | null, table: [[E, J], ...] | null,
 *   tail: 'point' | 'limit' | null (>=500 MeV), worst_ratio: fit over observation furthest from
 *   1 (null when no fit ran), fallback: boolean, spectrum: the evaluate() object or null,
 *   channels: { ge5: { I, B, J, point, fit }, ... } (I and B in pfu, J and fit in cm^-2 s^-1),
 *   flags }
 */
export function sepAt(protons, t, opts = {}) {
  const series = protonSeries(protons.fields, protons.rows);
  const k = lastAtOrBefore(series.t, t),
    v10 = series.col(RULES.sepEvent.channel) || [];
  let fresh = false;
  for (let i = k; i >= 0 && t - series.t[i] <= C.protonsMaxAgeMin * MIN; i--)
    if (v10[i] != null) {
      fresh = true;
      break;
    }
  if (!fresh) return { state: 'unknown', flags: ['protons_missing'] };
  const ev = eventAt(series, t);
  if (!ev) return null;
  const flags = ['sep_isotropy'];
  let start = ev.start;
  if (opts.since != null && ms(opts.since) < start) start = ms(opts.since);
  const bg = background(series, start);
  const cov = Math.min(...C.sepFitChannels.map(([n]) => bg[n].coverage));
  if (cov === 0) flags.push('sep_no_background');
  else if (cov < C.sepBackgroundMinCoverage) flags.push('sep_background_partial');
  const bgFrom = start - C.sepBackgroundHours * 3600e3;
  if (ev.previous.some((p) => p.end >= bgFrom)) flags.push('sep_background_event');
  const ch = channelsAt(series, t, bg),
    list = C.sepFitChannels.filter(([n]) => ch[n]).map(([n]) => ({ name: n, ...ch[n] }));
  const hi = ch.ge500 ? (ch.ge500.point ? 'point' : 'limit') : null;
  if (hi === 'limit') flags.push('sep_ge500_limit');
  else if (!hi) flags.push('sep_ge500_absent');
  const out = {
    measured: true,
    since: iso(start),
    band: null,
    table: null,
    tail: hi,
    worst_ratio: null,
    fallback: false,
    spectrum: null,
    channels: {},
    flags,
  };
  const pts = list.filter((c) => c.point);
  let fit = null;
  if (pts.length >= C.sepFitMinPoints) fit = fitBand(list);
  if (fit) out.worst_ratio = sig(fit.worst);
  if (fit && fit.accepted) {
    out.band = fit.band.map(sig);
    out.spectrum = { kind: 'band', band: out.band };
  } else {
    const table = pointTable(list);
    out.fallback = true;
    if (table) {
      out.table = table.map(([E, J]) => [E, sig(J)]);
      out.spectrum = { kind: 'table', table: out.table, tail: null };
      flags.push('sep_fallback');
    } else flags.push('sep_not_modeled');
  }
  for (const [i, c] of list.entries())
    out.channels[c.name] = {
      I: sig(c.I),
      B: sig(c.B),
      J: sig(c.J),
      point: c.point,
      fit: fit ? sig(c.J * fit.ratios[i]) : null,
    };
  return out;
}
