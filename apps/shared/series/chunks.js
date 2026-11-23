/**
 * Chunks: one file of one tier of a feed, parsed into columns.
 *
 * A row on disk is a JSON array, [ISO time, ...values] in a day file or a feed's latest window, and
 * [bucket start, n, min..., max..., mean..., last...] in a rollup (services/ingest/rollup.mjs). A
 * chunk holds the times as a Float64Array of UTC ms, sorted, and one column per field: numbers as
 * a Float64Array with NaN for null, a field that holds text (the alerts) as a plain array. A
 * rollup chunk keeps `last` as its columns, the value a replay clock reads at the end of the
 * bucket, and min, max and mean beside them for charts.
 *
 * Day files are appended to by the ingest job, which is not atomic, so a read can end inside a
 * row: only complete lines count, and the unterminated tail is dropped. A line that does not parse
 * to a row is skipped and counted in `bad`, never fatal (services/ingest/store.mjs parseRows is the
 * server's twin of parseLines).
 *
 * Pure: text or rows in, columns out.
 */

/** Rows of an ndjson text: complete lines only, each a JSON array whose first item is a time string. */
export function parseLines(text) {
  const rows = [];
  let bad = 0;
  const end = typeof text === 'string' ? text.lastIndexOf('\n') : -1;
  if (end < 0) return { rows, bad };
  let i = 0;
  while (i < end) {
    let j = text.indexOf('\n', i);
    if (j < 0 || j > end) j = end;
    const line = text.slice(i, j);
    i = j + 1;
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (Array.isArray(r) && typeof r[0] === 'string' && Number.isFinite(Date.parse(r[0]))) rows.push(r);
      else bad++;
    } catch {
      bad++;
    }
  }
  return { rows, bad };
}

const byTime = (a, b) => a[1] - b[1] || a[2] - b[2];

/** Rows with their parsed time, sorted by time (stable: rows at one time keep their file order). */
function sorted(rows) {
  const keyed = [];
  for (let i = 0; i < rows.length; i++) {
    const ms = Date.parse(rows[i][0]);
    if (Number.isFinite(ms)) keyed.push([rows[i], ms, i]);
  }
  let inOrder = true;
  for (let i = 1; i < keyed.length && inOrder; i++) if (keyed[i][1] < keyed[i - 1][1]) inOrder = false;
  if (!inOrder) keyed.sort(byTime);
  return keyed;
}

/** One column from the values at `at` of each row: Float64Array, or an array when any value is text. */
function column(keyed, at) {
  let text = false;
  for (const [r] of keyed)
    if (typeof r[at] === 'string') {
      text = true;
      break;
    }
  if (text) return keyed.map(([r]) => (r[at] === undefined ? null : r[at]));
  const c = new Float64Array(keyed.length);
  for (let i = 0; i < keyed.length; i++) {
    const v = keyed[i][0][at];
    c[i] = typeof v === 'number' && Number.isFinite(v) ? v : NaN;
  }
  return c;
}

/** Rough bytes a chunk holds in memory, for the cache budget. */
function sizeOf(chunk) {
  let b = 64 + chunk.t.length * 8;
  const add = (c) => {
    if (c instanceof Float64Array) b += c.byteLength;
    else for (const v of c) b += 16 + (typeof v === 'string' ? v.length * 2 : 0);
  };
  for (const c of chunk.cols) add(c);
  for (const k of ['min', 'max', 'mean']) if (chunk[k]) for (const c of chunk[k]) add(c);
  if (chunk.count) b += chunk.count.byteLength;
  return b;
}

/**
 * A chunk from rows of [ISO time, ...values] (a day file, or the rows of latest/<feed>.json).
 * `nFields` is the number of values a row carries (the feed's fields).
 */
export function fromRows(rows, nFields, { tier = 'day', key = null, bad = 0 } = {}) {
  const keyed = sorted(rows);
  const t = Float64Array.from(keyed, (k) => k[1]);
  const cols = [];
  for (let f = 0; f < nFields; f++) cols.push(column(keyed, f + 1));
  const chunk = { tier, key, nFields, n: t.length, t, cols, bad };
  chunk.bytes = sizeOf(chunk);
  return chunk;
}

/** A chunk from rollup rows [bucket start, n, min..., max..., mean..., last...]. */
export function fromRollupRows(rows, nFields, { tier, key = null, bad = 0 } = {}) {
  const keyed = sorted(rows).filter(([r]) => r.length === 2 + 4 * nFields);
  const t = Float64Array.from(keyed, (k) => k[1]);
  const block = (b) => Array.from({ length: nFields }, (_, f) => column(keyed, 2 + b * nFields + f));
  const chunk = {
    tier,
    key,
    nFields,
    n: t.length,
    t,
    count: column(keyed, 1),
    min: block(0),
    max: block(1),
    mean: block(2),
    cols: block(3),
    bad: bad + (rows.length - keyed.length),
  };
  chunk.bytes = sizeOf(chunk);
  return chunk;
}

/** A chunk from the text of a file of a tier. */
export function parseChunk(text, nFields, { tier = 'day', key = null } = {}) {
  const { rows, bad } = parseLines(text);
  return tier === 'day' || tier === 'latest'
    ? fromRows(rows, nFields, { tier, key, bad })
    : fromRollupRows(rows, nFields, { tier, key, bad });
}

/** An empty chunk: a file that does not exist, or a day with no rows. */
export function emptyChunk(nFields, { tier = 'day', key = null } = {}) {
  return fromRows([], nFields, { tier, key });
}

/** Index of the last time at or before `ms` in ascending `t`; -1 when none. */
export function indexAt(t, ms) {
  let lo = 0;
  let hi = t.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= ms) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** Index of the first time at or after `ms` in ascending `t` (t.length when none). */
export function indexFrom(t, ms) {
  let lo = 0;
  let hi = t.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t[mid] < ms) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The values of row `i` of a chunk as { field: value }, NaN read back as null. */
export function valuesAt(chunk, i, fields) {
  const out = {};
  for (let f = 0; f < fields.length; f++) {
    const v = chunk.cols[f][i];
    out[fields[f]] = typeof v === 'number' ? (Number.isNaN(v) ? null : v) : v === undefined ? null : v;
  }
  return out;
}

/**
 * Rows of a chunk back as [ISO time, ...values] for rows with time in [t0, t1] (a rollup reads its
 * `last` values, or another block such as `max`, stamped at the bucket start). The summary code of
 * the ingest job takes this shape.
 */
export function rowsOf(chunk, t0 = -Infinity, t1 = Infinity, cols = chunk.cols) {
  const out = [];
  for (let i = indexFrom(chunk.t, t0); i < chunk.n && chunk.t[i] <= t1; i++) {
    const r = [new Date(chunk.t[i]).toISOString().replace('.000Z', 'Z')];
    for (const c of cols) {
      const v = c[i];
      r.push(typeof v === 'number' ? (Number.isNaN(v) ? null : v) : v === undefined ? null : v);
    }
    out.push(r);
  }
  return out;
}

const isNum = (c) => c instanceof Float64Array;

/**
 * Columns of rows [i0, i1) of several chunks of one tier, joined in time order, as plain arrays of
 * parts: { t: Float64Array, cols, min?, max? }. Chunks must not overlap in time (one tier's files
 * never do).
 */
export function join(parts, nFields) {
  let n = 0;
  for (const p of parts) n += p.i1 - p.i0;
  const t = new Float64Array(n);
  const text = Array.from({ length: nFields }, (_, f) => parts.some((p) => !isNum(p.chunk.cols[f])));
  const mk = (f) => (text[f] ? new Array(n) : new Float64Array(n));
  const cols = Array.from({ length: nFields }, (_, f) => mk(f));
  const rollup = parts.length > 0 && parts.every((p) => p.chunk.min);
  const min = rollup ? Array.from({ length: nFields }, () => new Float64Array(n)) : null;
  const max = rollup ? Array.from({ length: nFields }, () => new Float64Array(n)) : null;
  let o = 0;
  for (const { chunk, i0, i1 } of parts) {
    for (let i = i0; i < i1; i++, o++) {
      t[o] = chunk.t[i];
      for (let f = 0; f < nFields; f++) {
        const v = chunk.cols[f][i];
        cols[f][o] = text[f] ? (typeof v === 'number' && Number.isNaN(v) ? null : v) : v;
        if (rollup) {
          min[f][o] = chunk.min[f][i];
          max[f][o] = chunk.max[f][i];
        }
      }
    }
  }
  return { t, cols, min, max, n };
}

/**
 * Min/max decimation to at most `maxPoints` points, keeping a shared time axis.
 *
 * The span [t0, t1] is cut into maxPoints / 2 equal time buckets. Each bucket with rows becomes two
 * points, at the times of its first and last row, and each numeric field puts its lowest and its
 * highest value of the bucket there, in the order they occurred, so no spike or dip is lost and an
 * outage stays an outage (no point is moved into a bucket that had no rows). A text field keeps
 * its first and last value. A bucket with one row stays one point.
 *
 * For rollup input (`lo` and `hi` are the rollup's min and max columns), the extremes come from
 * those, so an hour's spike survives a chart of a year; a rollup row on its own becomes two points
 * half a bucket apart, its min and its max, ordered to continue from the previous point.
 *
 * Returns { t, cols, decimated }.
 */
export function decimate({ t, cols, min: lo = null, max: hi = null }, t0, t1, maxPoints, bucketMs = 0) {
  const n = t.length;
  const nF = cols.length;
  const rollup = !!(lo && hi);
  const pairs = rollup ? 2 * n : n;
  if (pairs <= maxPoints) {
    if (!rollup) return { t, cols, decimated: false };
    return expandRollup(t, cols, lo, hi, bucketMs);
  }
  const B = Math.max(1, Math.floor(maxPoints / 2));
  const w = Math.max(1, (t1 - t0) / B);
  const ot = [];
  const oc = cols.map(() => []);
  const prev = new Array(nF).fill(NaN);
  let i = 0;
  while (i < n) {
    const b = Math.min(B - 1, Math.max(0, Math.floor((t[i] - t0) / w)));
    let j = i;
    while (j + 1 < n && Math.min(B - 1, Math.max(0, Math.floor((t[j + 1] - t0) / w))) === b) j++;
    const single = i === j && !rollup;
    ot.push(t[i]);
    if (!single) ot.push(rollup && i === j ? t[i] + bucketMs / 2 : t[j]);
    for (let f = 0; f < nF; f++) {
      const c = cols[f];
      if (!isNum(c)) {
        oc[f].push(c[i]);
        if (!single) oc[f].push(c[j]);
        continue;
      }
      if (single) {
        oc[f].push(c[i]);
        prev[f] = c[i];
        continue;
      }
      const L = rollup ? lo[f] : c;
      const H = rollup ? hi[f] : c;
      let iMin = -1;
      let iMax = -1;
      for (let k = i; k <= j; k++) {
        if (!Number.isNaN(L[k]) && (iMin < 0 || L[k] < L[iMin])) iMin = k;
        if (!Number.isNaN(H[k]) && (iMax < 0 || H[k] > H[iMax])) iMax = k;
      }
      if (iMin < 0) {
        oc[f].push(NaN, NaN);
        continue;
      }
      const a = L[iMin];
      const z = H[iMax];
      const minFirst = iMin < iMax || (iMin === iMax && !(Math.abs(prev[f] - z) < Math.abs(prev[f] - a)));
      oc[f].push(minFirst ? a : z, minFirst ? z : a);
      prev[f] = minFirst ? z : a;
    }
    i = j + 1;
  }
  return {
    t: Float64Array.from(ot),
    cols: oc.map((v, f) => (isNum(cols[f]) ? Float64Array.from(v) : v)),
    decimated: true,
  };
}

/** Each rollup row as its min and its max, half a bucket apart, ordered to continue the line. */
function expandRollup(t, cols, lo, hi, bucketMs) {
  const n = t.length;
  const ot = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    ot[2 * i] = t[i];
    ot[2 * i + 1] = t[i] + bucketMs / 2;
  }
  const oc = cols.map((c, f) => {
    if (!isNum(c)) return Array.from({ length: 2 * n }, (_, k) => c[k >> 1]);
    const out = new Float64Array(2 * n);
    let prev = NaN;
    for (let i = 0; i < n; i++) {
      const a = lo[f][i];
      const z = hi[f][i];
      const minFirst = !(Math.abs(prev - z) < Math.abs(prev - a));
      out[2 * i] = minFirst ? a : z;
      out[2 * i + 1] = minFirst ? z : a;
      if (!Number.isNaN(z)) prev = minFirst ? z : a;
    }
    return out;
  });
  return { t: ot, cols: oc, decimated: false };
}

/**
 * Outages in [t0, t1] as [from, to] pairs: before the first point, between two points further
 * apart than `gapMs`, and after the last point up to `end` (t1, or now when the span reaches past
 * it). No points at all: the whole span. gapMs null (event feeds): none.
 */
export function gapsOf(t, t0, t1, gapMs, end = t1) {
  if (gapMs == null) return [];
  const stop = Math.min(t1, end);
  if (!t.length) return stop > t0 ? [[t0, stop]] : [];
  const out = [];
  if (t[0] - t0 > gapMs) out.push([t0, t[0]]);
  for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] > gapMs) out.push([t[i - 1], t[i]]);
  if (stop - t[t.length - 1] > gapMs) out.push([t[t.length - 1], stop]);
  return out;
}
