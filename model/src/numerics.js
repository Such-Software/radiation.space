/**
 * Interpolation and integration on the shared logarithmic energy grid.
 *
 * Spectra span dozens of decades, so everything here interpolates log flux against log energy.
 * These routines mirror Result.binned and shielding._bin_weights in the Python reference engine.
 */

/** Log-log interpolation of tabulated (xs, ys) at x. Zero outside the table or where the table is zero. */
export function interpLogLog(xs, ys, x) {
  if (x < xs[0] || x > xs[xs.length - 1]) return 0;
  let i = 1;
  while (i < xs.length - 1 && xs[i] < x) i++;
  const a = xs[i - 1],
    b = xs[i],
    fa = ys[i - 1],
    fb = ys[i];
  if (fa <= 0 || fb <= 0) return ((fa + fb) / 2) * 0;
  return Math.exp(
    Math.log(fa) +
      ((Math.log(x) - Math.log(a)) / (Math.log(b) - Math.log(a))) * (Math.log(fb) - Math.log(fa)),
  );
}

/**
 * Integral of a spectrum over each energy bin, by the trapezoid rule in ln E.
 * @param {ArrayLike<number>} E the grid, MeV (must be uniformly spaced in log E)
 * @param {ArrayLike<number>} F differential flux on the grid, per MeV
 * @param {number[]} edges bin edges, MeV, ascending
 * @returns {Float64Array} one integral per bin
 */
export function binIntegrals(E, F, edges) {
  // integral of F dE over bins (trapezoid in ln E on the grid, cumulative)
  const n = E.length,
    C = new Float64Array(n);
  for (let i = 1; i < n; i++)
    C[i] = C[i - 1] + 0.5 * (F[i] * E[i] + F[i - 1] * E[i - 1]) * Math.log(E[i] / E[i - 1]);
  const lE0 = Math.log(E[0]),
    dl = Math.log(E[1] / E[0]);
  const cum = (x) => {
    if (x <= E[0]) return 0;
    if (x >= E[n - 1]) return C[n - 1];
    const u = (Math.log(x) - lE0) / dl,
      k = Math.floor(u);
    return C[k] + (u - k) * (C[k + 1] - C[k]);
  };
  const out = new Float64Array(edges.length - 1);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(cum(edges[i + 1]) - cum(edges[i]), 0);
  return out;
}

/**
 * Weights of a spectrum on the incident bins of a shielding response matrix. Each matrix row is
 * roughly the response at the log center of its bin. A steep spectrum sits near the low edge of
 * a bin, so the flux in nsub sub-bins is shared log-linearly between the two bracketing centers.
 */
export function binWeights(E, F, edges, nsub = 8) {
  // same as shielding._bin_weights: sub-bin flux shared between bin centers
  const li = edges.map(Math.log),
    fine = [];
  for (let i = 0; i < edges.length - 1; i++)
    for (let k = 0; k < nsub; k++) fine.push(Math.exp(li[i] + ((li[i + 1] - li[i]) * k) / nsub));
  fine.push(edges[edges.length - 1]);
  const b = binIntegrals(E, F, fine),
    nb = edges.length - 1,
    lc = [],
    B = new Float64Array(nb);
  for (let i = 0; i < nb; i++) lc.push(0.5 * (li[i] + li[i + 1]));
  for (let s = 0; s < b.length; s++) {
    if (!(b[s] > 0)) continue;
    const x = 0.5 * (Math.log(fine[s]) + Math.log(fine[s + 1]));
    let k = 0;
    while (k < nb - 2 && lc[k + 1] < x) k++;
    const w = Math.min(Math.max((x - lc[k]) / (lc[k + 1] - lc[k]), 0), 1);
    B[k] += b[s] * (1 - w);
    B[k + 1] += b[s] * w;
  }
  return B;
}

/** Sum of all components of species sp in a result, on the grid. */
export function total(res, sp) {
  const t = new Float64Array(res.E.length);
  const d = res.data[sp] || {};
  for (const c in d) for (let i = 0; i < t.length; i++) t[i] += d[c][i] || 0;
  return t;
}

/**
 * Integral of a spectrum between two energies, with log-log interpolation and refinement of
 * narrow intervals to at least npt points.
 * @param {ArrayLike<number>} E the grid, MeV
 * @param {ArrayLike<number>} F differential flux on the grid, per MeV
 * @param {number} a lower limit, MeV
 * @param {number} b upper limit, MeV
 * @returns {number} integral flux, in the units of F times MeV
 */
export function integrate(E, F, a, b, npt = 24) {
  a = Math.max(a, E[0]);
  b = Math.min(b, E[E.length - 1]);
  if (b <= a) return 0;
  const la = Math.log(a),
    lb = Math.log(b),
    xs = [la];
  for (const e of E) {
    const l = Math.log(e);
    if (l > la && l < lb) xs.push(l);
  }
  xs.push(lb);
  if (xs.length < npt) {
    for (let i = 1; i < npt - 1; i++) xs.push(la + ((lb - la) * i) / (npt - 1));
    xs.sort((p, q) => p - q);
  }
  const lE = E.map(Math.log),
    f = (x) => {
      let i = 1;
      while (i < lE.length - 1 && lE[i] < x) i++;
      const fa = Math.max(F[i - 1], 1e-300),
        fb = Math.max(F[i], 1e-300);
      const v = Math.exp(
        Math.log(fa) + ((x - lE[i - 1]) / (lE[i] - lE[i - 1])) * (Math.log(fb) - Math.log(fa)),
      );
      return v < 1e-250 ? 0 : v;
    };
  let s = 0,
    px = xs[0],
    pf = f(px) * Math.exp(px);
  for (let k = 1; k < xs.length; k++) {
    const x = xs[k],
      fx = f(x) * Math.exp(x);
    s += 0.5 * (fx + pf) * (x - px);
    px = x;
    pf = fx;
  }
  return s;
}
