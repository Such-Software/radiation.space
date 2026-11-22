/**
 * Rollups: a feed's rows summarized per UTC hour and per UTC day, so a long chart or a fast replay
 * reads one file per month or per year instead of hundreds of day files.
 *
 * A rollup row is
 *
 *   [bucket start (ISO UTC), n, min..., max..., mean..., last...]
 *
 * with one value per field in each block, in the feed's field order: n rows fell in the bucket;
 * min and max are what a chart draws, so a spike inside an hour is never hidden; mean is the
 * average of the values present; last is the newest value present, what a replay clock reads.
 * A field with no value in the bucket is null in every block. Values keep DIGITS significant
 * digits: the day files keep every row as recorded, and a rollup is for drawing and replay.
 *
 * Pure: rows in, rows out. index.mjs reads and writes the files.
 */

export const TIERS = Object.freeze({ '1h': 3600e3, '1d': 86400e3 });
export const ROW = Object.freeze(['t', 'n', 'min', 'max', 'mean', 'last']);
export const DIGITS = 4;

export const round = (v) => (v == null ? null : Number(v.toPrecision(DIGITS)));

const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');

/**
 * Roll rows of [ISO time, ...values] (one feed, any order) up into buckets of `bucketMs`, aligned
 * to UTC. Only numeric values count; strings and nulls are skipped. Returns rows sorted by time,
 * one per bucket that holds at least one row.
 */
export function rollup(rows, nFields, bucketMs) {
  const buckets = new Map();
  for (const r of rows) {
    const ms = Date.parse(r[0]);
    if (!Number.isFinite(ms)) continue;
    const b = Math.floor(ms / bucketMs) * bucketMs;
    let acc = buckets.get(b);
    if (!acc) {
      acc = {
        n: 0,
        min: new Array(nFields).fill(null),
        max: new Array(nFields).fill(null),
        sum: new Array(nFields).fill(0),
        cnt: new Array(nFields).fill(0),
        last: new Array(nFields).fill(null),
        lastT: new Array(nFields).fill(-Infinity),
      };
      buckets.set(b, acc);
    }
    acc.n++;
    for (let i = 0; i < nFields; i++) {
      const v = r[i + 1];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (acc.min[i] === null || v < acc.min[i]) acc.min[i] = v;
      if (acc.max[i] === null || v > acc.max[i]) acc.max[i] = v;
      acc.sum[i] += v;
      acc.cnt[i]++;
      if (ms >= acc.lastT[i]) {
        acc.last[i] = v;
        acc.lastT[i] = ms;
      }
    }
  }
  return [...buckets.keys()]
    .sort((a, b) => a - b)
    .map((b) => {
      const a = buckets.get(b);
      const mean = a.sum.map((s, i) => (a.cnt[i] ? s / a.cnt[i] : null));
      return [
        iso(b),
        a.n,
        ...a.min.map(round),
        ...a.max.map(round),
        ...mean.map(round),
        ...a.last.map(round),
      ];
    });
}

/**
 * Replace the rows of the given UTC days in a rollup file's rows with `fresh` rows, keeping the
 * order by time. `days` is a Set of 'YYYY-MM-DD'.
 */
export function splice(existing, days, fresh) {
  return existing
    .filter((r) => !days.has(r[0].slice(0, 10)))
    .concat(fresh)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/** The file of a tier holding a UTC day, relative to archive/<feed>/. */
export function rollupPath(tier, day) {
  if (tier === '1h') return `rollup/1h/${day.slice(0, 4)}/${day.slice(0, 7)}.ndjson`;
  if (tier === '1d') return `rollup/1d/${day.slice(0, 4)}.ndjson`;
  throw new Error(`unknown rollup tier ${tier}`);
}
