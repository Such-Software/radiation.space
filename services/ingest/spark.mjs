/**
 * Sparklines for the summary: the last 24 hours of five conditions in 30-minute buckets, small
 * enough to ride in summary.json so a first paint needs one request.
 *
 *   { t0, step_s: 1800, n: 48, protons: [...], xrays: [...], kp: [...], speed: [...], bz: [...] }
 *
 * Bucket k covers [t0 + k step, t0 + (k + 1) step), aligned to UTC half hours; the last bucket
 * holds the present and is still filling. A bucket with no value is null, drawn as a gap. Each
 * series keeps what matters for its quantity:
 *
 *   protons  >=10 MeV integral flux, pfu: the maximum (a peak must show; drawn on a log scale)
 *   xrays    0.1 to 0.8 nm flux, W m-2: the maximum
 *   kp       the Kp of the 3-hour interval holding the bucket, repeated; null until published
 *   speed    solar wind speed, km/s: the mean
 *   bz       IMF Bz (GSM), nT: the minimum (southward field drives geomagnetic storms)
 *
 * Values keep three significant digits: a sparkline is a shape, and the card prints its numbers
 * from the summary's own fields. Pure: feed documents in, object out.
 */

export const STEP_S = 1800;
export const N = 48;

const round3 = (v) => (v == null ? null : Number(v.toPrecision(3)));
const nulls = () => new Array(N).fill(null);

function column(doc, name) {
  if (!doc || !Array.isArray(doc.rows) || !Array.isArray(doc.fields)) return null;
  const i = doc.fields.findIndex((f) => f.name === name);
  return i < 0 ? null : i + 1;
}

/** Aggregate one field of a feed document into the buckets: 'max', 'min' or 'mean'. */
function buckets(doc, name, how, t0, step) {
  const out = nulls();
  const col = column(doc, name);
  if (col == null) return out;
  const sum = new Array(N).fill(0);
  const cnt = new Array(N).fill(0);
  for (const r of doc.rows) {
    const v = r[col];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const k = Math.floor((Date.parse(r[0]) - t0) / step);
    if (!(k >= 0 && k < N)) continue;
    if (how === 'mean') {
      sum[k] += v;
      cnt[k]++;
    } else if (out[k] === null || (how === 'max' ? v > out[k] : v < out[k])) out[k] = v;
  }
  if (how === 'mean') for (let k = 0; k < N; k++) out[k] = cnt[k] ? sum[k] / cnt[k] : null;
  return out.map(round3);
}

/** Kp per bucket: the value of the interval [t, t + 3 h) that holds the bucket's start. */
function kpBuckets(doc, t0, step) {
  const out = nulls();
  const col = column(doc, 'kp');
  if (col == null) return out;
  const span = 3 * 3600e3;
  for (const r of doc.rows) {
    const v = r[col];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const s = Date.parse(r[0]);
    for (let k = Math.max(0, Math.ceil((s - t0) / step)); k < N && t0 + k * step < s + span; k++) out[k] = v;
  }
  return out;
}

/** The summary's spark entry from this run's feed documents ({ [feed id]: document }). */
export function spark(docs, now) {
  const step = STEP_S * 1e3;
  const t0 = Math.floor(now / step) * step - (N - 1) * step;
  return {
    t0: new Date(t0).toISOString().replace('.000Z', 'Z'),
    step_s: STEP_S,
    n: N,
    protons: buckets(docs.protons, 'ge10', 'max', t0, step),
    xrays: buckets(docs.xrays, 'long', 'max', t0, step),
    kp: kpBuckets(docs.kp, t0, step),
    speed: buckets(docs.wind, 'speed', 'mean', t0, step),
    bz: buckets(docs.mag, 'bz_gsm', 'min', t0, step),
  };
}
