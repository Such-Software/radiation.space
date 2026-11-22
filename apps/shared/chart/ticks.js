// Tick sets for log, linear and UTC time axes, with labels thinned by their measured size. Pure:
// text size comes from an injected `measure(text) -> px` (canvas measureText in the browser, a
// fixed width per character in tests).
//
// Each function returns { ticks, grid } where
//   ticks: [{ v, p, label, kind }]  kind 'major' (decades, round values, time steps),
//                                   'mid' (2 and 5 times a decade) or 'minor' (2 to 9, unlabeled)
//   grid:  [{ v, p, kind }]          the lines to draw across the plot
// and p is the pixel position on the scale.

import { decade } from '../format.js';

const EPS = 1e-9;

/** Space between neighboring labels, in px. */
const GAP = 8;

/**
 * Keep the labels that fit: drop 'mid' labels first, then keep every n-th major label, n the
 * smallest of 1, 2, 3, 4, 5, ... that leaves no two labels closer than half their sizes plus GAP.
 * `key(t, i)` gives the index the step counts on (the decade exponent on a log axis, so labels
 * stay on multiples of the step), `size(t)` the label's extent along the axis.
 */
export function thin(ticks, size, key = (t, i) => i) {
  const labeled = ticks.filter((t) => t.label);
  const fits = (list) => {
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1];
      const b = list[i];
      if (Math.abs(b.p - a.p) < (size(a) + size(b)) / 2 + GAP) return false;
    }
    return true;
  };
  if (fits(labeled)) return ticks;
  const majors = ticks.filter((t) => t.kind === 'major' && t.label);
  const pool = majors.length ? majors : labeled;
  const at = majors.length ? key : (t, i) => i;
  let keep = null;
  for (let n = 1; n <= Math.max(1, pool.length); n++) {
    const sel = pool.filter((t, i) => ((at(t, i) % n) + n) % n === 0);
    if (fits(sel) || sel.length <= 1) {
      keep = new Set(sel);
      break;
    }
  }
  return ticks.map((t) => (t.label && !keep.has(t) ? { ...t, label: null } : t));
}

const sizeOf = (orient, measure, lineHeight) => (t) => (orient === 'x' ? measure(t.label) : lineHeight);

/** A mantissa label for 2 and 5 times a decade: "2", "5" next to decade labels, else the value. */
function midLabel(m, k, withDecades) {
  if (withDecades) return String(m);
  return plain(m * 10 ** k);
}

/** A round value as short text: 0.002, 0.5, 20, 5000, or 2×10⁶ outside 1e-3 to 1e5. */
export function plain(v) {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-3 && a < 1e5) return String(Number(v.toPrecision(6)));
  const k = Math.floor(Math.log10(a) + EPS);
  const m = Number((v / 10 ** k).toPrecision(3));
  return m === 1 ? decade(k) : m + '×' + decade(k);
}

/**
 * Ticks for a log scale `s` (from scale.js). Decades are labeled 10ⁿ; with fewer than 3 decades in
 * view 2 and 5 are labeled too; with less than about two labels' worth of span the axis falls
 * back to round linear values. Minor ticks 2 to 9 appear when a decade is at least 40 px, minor
 * grid lines when it is at least 80 px.
 */
export function logTicks(s, { measure, orient = 'x', lineHeight = 14 } = {}) {
  const [u0, u1] = [Math.min(...s.units), Math.max(...s.units)];
  const span = u1 - u0;
  const k0 = Math.ceil(u0 - EPS);
  const k1 = Math.floor(u1 + EPS);
  const inside = (v) => {
    const u = Math.log10(v);
    return u >= u0 - EPS && u <= u1 + EPS;
  };
  const ticks = [];
  const withDecades = k1 >= k0;
  for (let k = Math.floor(u0) - 1; k <= Math.ceil(u1); k++) {
    const v = 10 ** k;
    if (k >= k0 && k <= k1) ticks.push({ v, p: s.fwd(v), label: decade(k), kind: 'major', k });
    for (let m = 2; m <= 9; m++) {
      const w = m * 10 ** k;
      if (!inside(w)) continue;
      const mid = span < 3 && (m === 2 || m === 5);
      ticks.push({
        v: w,
        p: s.fwd(w),
        label: mid ? midLabel(m, k, withDecades) : null,
        kind: mid ? 'mid' : 'minor',
        k,
      });
    }
  }
  ticks.sort((a, b) => a.v - b.v);
  const labeled = ticks.filter((t) => t.label).length;
  if (labeled < 2) return linearTicks(s, { measure, orient, lineHeight, log: true });
  const minor = s.density >= 40;
  const out = ticks.filter((t) => t.kind !== 'minor' || minor);
  const grid = out
    .filter((t) => t.kind === 'major' || (s.density >= 80 && t.kind !== 'major'))
    .map(({ v, p, kind }) => ({ v, p, kind }));
  const size = sizeOf(orient, measure, lineHeight);
  return { ticks: thin(out, size, (t) => t.k), grid };
}

/** A round step near `raw`: 1, 2 or 5 times a power of ten. */
export function niceStep(raw) {
  const k = Math.floor(Math.log10(raw));
  const f = raw / 10 ** k;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * 10 ** k;
}

/**
 * Ticks for a linear scale (or a log scale spanning less than a few labels): round values 1, 2 or
 * 5 times a power of ten apart, about one per 80 px on x and one per 40 px on y.
 */
export function linearTicks(s, { measure, orient = 'x', lineHeight = 14, log = false } = {}) {
  const [lo, hi] = [Math.min(...s.domain), Math.max(...s.domain)];
  const length = Math.abs(s.range[1] - s.range[0]);
  const target = Math.max(2, Math.floor(length / (orient === 'x' ? 80 : 40)));
  const step = niceStep((hi - lo) / target || 1);
  const ticks = [];
  for (let i = Math.ceil(lo / step - EPS); i * step <= hi + step * EPS; i++) {
    const v = Number((i * step).toPrecision(12));
    if (log && v <= 0) continue;
    ticks.push({ v, p: s.fwd(v), label: plain(v), kind: 'major' });
  }
  const size = sizeOf(orient, measure, lineHeight);
  return { ticks: thin(ticks, size), grid: ticks.map(({ v, p, kind }) => ({ v, p, kind })) };
}

const MIN = 60e3;
const HOUR = 3600e3;
const DAY = 86400e3;
/** Time steps, smallest first. */
export const TIME_STEPS = [
  MIN,
  2 * MIN,
  5 * MIN,
  10 * MIN,
  15 * MIN,
  30 * MIN,
  HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
  2 * DAY,
  7 * DAY,
  14 * DAY,
  30 * DAY,
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Nov 21": a UTC date as a short label (US style). */
export const dayLabel = (ms) => {
  const d = new Date(ms);
  return MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate();
};

/** "14:25": UTC clock time. */
const clock = (ms) => new Date(ms).toISOString().slice(11, 16);

/**
 * Ticks for a UTC time scale: the smallest step from TIME_STEPS whose labels fit, HH:MM labels and
 * the date ("Nov 21") at each UTC midnight. Steps of a day and more are aligned to UTC midnights
 * and labeled with dates only.
 */
export function timeTicks(s, { measure } = {}) {
  const [t0, t1] = [Math.min(...s.domain), Math.max(...s.domain)];
  const room = Math.max(measure('00:00'), measure('Nov 30')) + GAP * 2;
  const pxPerMs = s.density;
  let step = TIME_STEPS.find((d) => d * pxPerMs >= room) ?? TIME_STEPS.at(-1);
  const ticks = [];
  const first = Math.ceil(t0 / step) * step;
  for (let t = first; t <= t1; t += step) {
    const midnight = t % DAY === 0;
    ticks.push({
      v: t,
      p: s.fwd(t),
      label: midnight || step >= DAY ? dayLabel(t) : clock(t),
      kind: 'major',
      day: midnight,
    });
  }
  return {
    ticks: thin(ticks, (t) => measure(t.label)),
    grid: ticks.map(({ v, p, kind }) => ({ v, p, kind })),
  };
}

/** Ticks for any scale type. */
export function ticksFor(s, opts) {
  if (s.type === 'log') return logTicks(s, opts);
  if (s.type === 'time') return timeTicks(s, opts);
  return linearTicks(s, opts);
}
