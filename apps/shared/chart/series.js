// Series helpers: where a line breaks, the nearest point, the extent of the data, and per-pixel
// min/max decimation. Pure; x and y may be plain arrays or typed arrays.

/**
 * Unit groups of a spec's series, primary first: [{ key, label, csv, domain, series }]. The
 * primary group is the Total's (role 'total'), else the first series'. A group's label and CSV unit
 * come from spec.units[key], a string (the label) or { label, csv, domain, floor }; a second group
 * is drawn on its own y scale (the right axis), with that domain and floor when given. With
 * `hidden`, only visible series are listed and groups left empty are dropped.
 */
export function unitGroups(spec, hidden = null) {
  const all = spec.series ?? [];
  const total = all.find((s) => s.role === 'total');
  const primary = total?.unit ?? all[0]?.unit ?? null;
  const keys = [primary];
  for (const s of all) if (!keys.includes(s.unit ?? null)) keys.push(s.unit ?? null);
  return keys
    .map((key) => {
      const u = key == null ? null : spec.units?.[key];
      return {
        key,
        primary: key === primary,
        label: typeof u === 'string' ? u : (u?.label ?? null),
        csv: typeof u === 'object' && u ? (u.csv ?? null) : null,
        domain: typeof u === 'object' && u ? (u.domain ?? null) : null,
        series: all.filter((s) => (s.unit ?? null) === key && !hidden?.has(s.id)),
      };
    })
    .filter((g) => g.series.length || !hidden);
}

/** The floor of a series: its unit group's (spec.units[unit].floor), else the spec's. */
export const floorOf = (spec, s) => spec.units?.[s.unit]?.floor ?? spec.floor ?? null;

/** True when (x, y) can be drawn: finite, above the floor, positive on a log axis. */
export function valid(x, y, { xType = 'linear', yType = 'linear', floor = null } = {}) {
  if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (floor != null && y <= floor) return false;
  if (yType === 'log' && y <= 0) return false;
  if (xType === 'log' && x <= 0) return false;
  return true;
}

/**
 * Runs of drawable points, as inclusive index pairs [[i0, i1], ...]. A run breaks at a missing,
 * non-finite or floor value, and on a time axis wherever two consecutive points are more than
 * `gapMs` apart (an outage must not be drawn as a straight line across it). A run may be a single
 * point. `from` and `to` limit the indexes looked at.
 */
export function segments(x, y, { xType, yType, floor = null, gapMs = null, from = 0, to = null } = {}) {
  const out = [];
  const n = Math.min(x.length, y.length);
  const end = to == null ? n - 1 : Math.min(to, n - 1);
  const o = { xType, yType, floor };
  let start = -1;
  for (let i = Math.max(0, from); i <= end; i++) {
    const ok = valid(x[i], y[i], o);
    const gap = ok && start >= 0 && gapMs != null && x[i] - x[i - 1] > gapMs;
    if (start >= 0 && (!ok || gap)) {
      out.push([start, i - 1]);
      start = -1;
    }
    if (ok && start < 0) start = i;
  }
  if (start >= 0) out.push([start, end]);
  return out;
}

/** Index of the first x at or after v in ascending x (x.length when none). */
export function lowerBound(x, v) {
  let lo = 0;
  let hi = x.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (x[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Index of the x nearest to v in ascending x, compared in log10 on a log axis (so on an uneven
 * model grid the snap is to the visually nearest point). -1 for an empty array.
 */
export function nearestIndex(x, v, type = 'linear') {
  const n = x.length;
  if (!n) return -1;
  const i = lowerBound(x, v);
  if (i <= 0) return 0;
  if (i >= n) return n - 1;
  const t = type === 'log' ? (q) => Math.log10(q) : (q) => q;
  return t(v) - t(x[i - 1]) <= t(x[i]) - t(v) ? i - 1 : i;
}

/**
 * [min, max] of the drawable y of the given series, optionally only where x is inside `xRange`;
 * null when there is none. Series in `hidden` are skipped. `floor` may be a function of the series.
 */
export function yExtent(series, { xType, yType, floor = null, hidden = null, xRange = null } = {}) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    if (hidden?.has(s.id)) continue;
    const o = { xType, yType, floor: typeof floor === 'function' ? floor(s) : floor };
    const { x, y } = s;
    let i0 = 0;
    let i1 = Math.min(x.length, y.length) - 1;
    if (xRange) {
      i0 = lowerBound(x, xRange[0]);
      i1 = Math.min(i1, lowerBound(x, xRange[1] * (1 + 1e-12)) - 1);
    }
    for (let i = i0; i <= i1; i++) {
      if (!valid(x[i], y[i], o)) continue;
      if (y[i] < lo) lo = y[i];
      if (y[i] > hi) hi = y[i];
    }
  }
  return lo <= hi ? [lo, hi] : null;
}

/** [min, max] of the x of drawable points of the given series (`floor` as in yExtent), or null. */
export function xExtent(series, { xType, yType, floor = null, hidden = null } = {}) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    if (hidden?.has(s.id)) continue;
    const o = { xType, yType, floor: typeof floor === 'function' ? floor(s) : floor };
    const n = Math.min(s.x.length, s.y.length);
    for (let i = 0; i < n; i++)
      if (valid(s.x[i], s.y[i], o)) {
        lo = Math.min(lo, s.x[i]);
        break;
      }
    for (let i = n - 1; i >= 0; i--)
      if (valid(s.x[i], s.y[i], o)) {
        hi = Math.max(hi, s.x[i]);
        break;
      }
  }
  return lo <= hi ? [lo, hi] : null;
}

/**
 * Per-pixel min/max decimation of one run of points already in pixels (px ascending). For every
 * pixel column it keeps the first, the lowest, the highest and the last point, in their original
 * order, so every spike and dip survives and the line still enters and leaves each column where
 * it did. Returns { x, y, n } with n points kept.
 */
export function decimate(px, py, i0 = 0, i1 = px.length - 1) {
  const cap = Math.max(0, (i1 - i0 + 1) * 1);
  const ox = new Float64Array(cap);
  const oy = new Float64Array(cap);
  let n = 0;
  let i = i0;
  while (i <= i1) {
    const col = Math.floor(px[i]);
    let j = i;
    let iMin = i;
    let iMax = i;
    while (j + 1 <= i1 && Math.floor(px[j + 1]) === col) {
      j++;
      if (py[j] < py[iMin]) iMin = j;
      if (py[j] > py[iMax]) iMax = j;
    }
    const keep = [...new Set([i, iMin, iMax, j])].sort((a, b) => a - b);
    for (const k of keep) {
      ox[n] = px[k];
      oy[n] = py[k];
      n++;
    }
    i = j + 1;
  }
  return { x: ox, y: oy, n };
}
