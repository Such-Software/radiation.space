/**
 * Which tier of the archive answers a request, and which files of a tier cover a span.
 *
 * Tiers (docs/architecture/live-data.md, "Rollups"):
 *
 *   day   archive/<feed>/YYYY/YYYY-MM-DD.ndjson            the rows as recorded
 *   1h    archive/<feed>/rollup/1h/YYYY/YYYY-MM.ndjson     one row per UTC hour, a file per month
 *   1d    archive/<feed>/rollup/1d/YYYY.ndjson             one row per UTC day, a file per year
 *
 * A replay clock at up to an hour per second reads day files: a minute-cadence feed moves one
 * day file a day of replay, every 24 seconds. Faster, the hourly tier, then the daily one, so a
 * prefetch of the chunk at t and the next is at most two files per feed at any rate (architecture
 * 6.4). A chart picks by span the same way. Feeds without rollups (Kp, scales, alerts) always read
 * day files; theirs are small at any span.
 *
 * Pure: no I/O, no clock.
 */

export const DAY_MS = 86400e3;
export const HOUR_MS = 3600e3;

/** The tiers, finest first. `bucket`: the time one row stands for (0: a row is a row). */
export const TIERS = Object.freeze(['day', '1h', '1d']);
export const BUCKET_MS = Object.freeze({ day: 0, '1h': HOUR_MS, '1d': DAY_MS });

/** Replay rates, in simulated seconds per second, up to which a tier is used. */
export const RATE_LIMIT = Object.freeze({ day: 3600, '1h': 86400 });
/** Spans up to which a tier is used for a chart (architecture 6.4): 3 days of rows, 90 days of hours. */
export const SPAN_LIMIT = Object.freeze({ day: 3 * DAY_MS, '1h': 90 * DAY_MS });

/**
 * The tier for a replay rate (simulated seconds per real second; a negative rate runs back).
 * `rollups` lists the coarser tiers the feed has; without them the answer is always 'day'.
 */
export function tierFor(rate, rollups = ['1h', '1d']) {
  const r = Math.abs(Number(rate) || 0);
  const want = r <= RATE_LIMIT.day ? 'day' : r <= RATE_LIMIT['1h'] ? '1h' : '1d';
  return available(want, rollups);
}

/**
 * The tier for a chart over `spanMs`. The finest tier whose rows over the span stay within
 * SPAN_LIMIT, or, when `maxPoints` asks for more detail than the fixed limits allow, the finest
 * tier with no more rows than maxPoints (a long, wide chart may still read hours).
 */
export function tierForSpan(spanMs, maxPoints = 2000, rollups = ['1h', '1d']) {
  const span = Math.abs(Number(spanMs) || 0);
  let want = span <= SPAN_LIMIT.day ? 'day' : span <= SPAN_LIMIT['1h'] ? '1h' : '1d';
  if (want === '1d' && span / HOUR_MS <= maxPoints) want = '1h';
  return available(want, rollups);
}

/** `want`, or the nearest finer tier the feed has ('day' always exists). */
function available(want, rollups) {
  const have = new Set(['day', ...(rollups || [])]);
  for (let i = TIERS.indexOf(want); i >= 0; i--) if (have.has(TIERS[i])) return TIERS[i];
  return 'day';
}

const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/** The key of the chunk of a tier holding time `ms`: 'YYYY-MM-DD', 'YYYY-MM' or 'YYYY'. */
export function chunkKey(tier, ms) {
  const d = isoDay(ms);
  if (tier === 'day') return d;
  if (tier === '1h') return d.slice(0, 7);
  if (tier === '1d') return d.slice(0, 4);
  throw new Error(`unknown tier ${tier}`);
}

/** [start, end) of a chunk in ms. */
export function chunkSpan(tier, key) {
  if (tier === 'day') {
    const s = Date.parse(`${key}T00:00:00Z`);
    return [s, s + DAY_MS];
  }
  if (tier === '1h') {
    const [y, m] = key.split('-').map(Number);
    return [Date.UTC(y, m - 1, 1), Date.UTC(y, m, 1)];
  }
  if (tier === '1d') {
    const y = Number(key);
    return [Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1)];
  }
  throw new Error(`unknown tier ${tier}`);
}

/** The key of the chunk after (step 1) or before (step -1) `key`. */
export function stepKey(tier, key, step = 1) {
  const [s, e] = chunkSpan(tier, key);
  return chunkKey(tier, step > 0 ? e : s - 1);
}

/** Keys of the chunks of a tier that cover [t0, t1], in time order. */
export function chunkKeys(tier, t0, t1) {
  const out = [];
  if (!(t1 >= t0)) return out;
  let k = chunkKey(tier, t0);
  const last = chunkKey(tier, t1);
  for (let guard = 0; guard < 100000; guard++) {
    out.push(k);
    if (k === last) break;
    k = stepKey(tier, k, 1);
  }
  return out;
}

/** Path of a chunk relative to the live directory, as index.mjs writes it. */
export function chunkPath(feed, tier, key) {
  if (tier === 'day') return `archive/${feed}/${key.slice(0, 4)}/${key}.ndjson`;
  if (tier === '1h') return `archive/${feed}/rollup/1h/${key.slice(0, 4)}/${key}.ndjson`;
  if (tier === '1d') return `archive/${feed}/rollup/1d/${key}.ndjson`;
  throw new Error(`unknown tier ${tier}`);
}

/** The UTC days ('YYYY-MM-DD') a chunk of a tier covers. */
export function daysOf(tier, key) {
  if (tier === 'day') return [key];
  const [s, e] = chunkSpan(tier, key);
  const out = [];
  for (let t = s; t < e; t += DAY_MS) out.push(isoDay(t));
  return out;
}

/** 'YYYY-MM-DD' of a time. */
export { isoDay };
