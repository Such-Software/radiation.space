// Scales: a domain (data units) onto a range (pixels), forward and back. Pure.
//
//   'log'     base-10 logarithmic; values at or below zero map to NaN (a gap)
//   'linear'  linear
//   'time'    linear in UTC milliseconds
//
// A scale works in "scale units" internally (log10 of the value for 'log', the value itself
// otherwise), which is also the unit zoom steps and padding are taken in.

/** Value to scale units (log10 for a log scale), NaN where the value cannot be placed. */
export const toUnit = (type, v) => (type === 'log' ? (v > 0 ? Math.log10(v) : NaN) : v == null ? NaN : +v);

/** Scale units back to a value. */
export const fromUnit = (type, u) => (type === 'log' ? 10 ** u : u);

/**
 * A scale from `domain` [d0, d1] to `range` [r0, r1]. r0 may be greater than r1 (a y axis, where
 * larger values sit higher, at smaller pixel y).
 */
export function makeScale(type, domain, range) {
  const u0 = toUnit(type, domain[0]);
  const u1 = toUnit(type, domain[1]);
  const [r0, r1] = range;
  const k = u1 === u0 ? 0 : (r1 - r0) / (u1 - u0);
  const fwdUnit = (u) => r0 + (u - u0) * k;
  const invUnit = (p) => (k === 0 ? u0 : u0 + (p - r0) / k);
  return {
    type,
    domain: [domain[0], domain[1]],
    range: [r0, r1],
    /** units of the domain ends: [log10 d0, log10 d1] for a log scale */
    units: [u0, u1],
    /** data value to pixel; NaN for a value the scale cannot place */
    fwd: (v) => fwdUnit(toUnit(type, v)),
    /** pixel to data value */
    inv: (p) => fromUnit(type, invUnit(p)),
    fwdUnit,
    invUnit,
    /** pixels per scale unit (per decade on a log scale), always positive */
    density: Math.abs(k),
    /** clamp a data value into the domain */
    clamp: (v) => {
      const lo = Math.min(domain[0], domain[1]);
      const hi = Math.max(domain[0], domain[1]);
      return v < lo ? lo : v > hi ? hi : v;
    },
  };
}

/**
 * A domain padded on both ends by `pad` scale units (decades on a log scale, a fraction of the
 * span otherwise). A domain of zero width is widened so it can be drawn.
 */
export function padDomain(type, [lo, hi], pad) {
  let u0 = toUnit(type, lo);
  let u1 = toUnit(type, hi);
  if (!Number.isFinite(u0) || !Number.isFinite(u1)) return null;
  if (u1 < u0) [u0, u1] = [u1, u0];
  if (u1 === u0) {
    const w = type === 'log' ? 0.5 : Math.abs(u0) * 0.1 || 1;
    u0 -= w;
    u1 += w;
  }
  const d = type === 'log' ? pad : (u1 - u0) * pad;
  return [fromUnit(type, u0 - d), fromUnit(type, u1 + d)];
}

/**
 * The domain [lo, hi] of a zoom from pixel a to pixel b on scale `s`, in data units, ordered.
 * Spans narrower than `minUnits` scale units are widened around their center.
 */
export function zoomDomain(s, a, b, minUnits = 0) {
  let u0 = s.invUnit(Math.min(a, b));
  let u1 = s.invUnit(Math.max(a, b));
  if (u1 < u0) [u0, u1] = [u1, u0];
  if (u1 - u0 < minUnits) {
    const c = (u0 + u1) / 2;
    u0 = c - minUnits / 2;
    u1 = c + minUnits / 2;
  }
  return [fromUnit(s.type, u0), fromUnit(s.type, u1)];
}

/**
 * Scale a domain by `factor` around the value `at` (in scale units: factor 0.5 halves the span in
 * decades on a log scale), kept inside `limit` when given. Returns null when the result covers all
 * of `limit` (nothing left to zoom out to).
 */
export function scaleDomain(type, [lo, hi], factor, at, limit) {
  const u0 = toUnit(type, lo);
  const u1 = toUnit(type, hi);
  const c = toUnit(type, at ?? fromUnit(type, (u0 + u1) / 2));
  let a = c - (c - u0) * factor;
  let b = c + (u1 - c) * factor;
  if (limit) {
    const l0 = toUnit(type, limit[0]);
    const l1 = toUnit(type, limit[1]);
    const w = b - a;
    if (w >= l1 - l0) return null;
    if (a < l0) [a, b] = [l0, l0 + w];
    if (b > l1) [a, b] = [l1 - w, l1];
  }
  return [fromUnit(type, a), fromUnit(type, b)];
}
