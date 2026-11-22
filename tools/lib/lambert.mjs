/**
 * Earth to Mars transfers: a Lambert solver and the search for launch windows.
 *
 * Positions come from the model's one element table (model/src/planets.js, Standish & Williams,
 * reference standish_williams_1992). Two-body heliocentric conics, no planetary gravity beyond
 * the patched-conic hyperbolic excess speeds, which is the usual first cut of mission design and
 * ample for a game's "which window, how fast".
 *
 * Constants:
 *   - the Sun's GM from the Gaussian gravitational constant k = 0.01720209895 AU^1.5 / day
 *     (a defining constant of the IAU 1976 system), mu = k^2 AU^3 / day^2;
 *   - the astronomical unit, 149 597 870.7 km (IAU 2012 Resolution B2);
 *   - Earth's nominal GM, 3.986004e5 km^3 / s^2, and nominal equatorial radius, 6378.1 km
 *     (IAU 2015 Resolution B3, Prsa et al. 2016, reference prsa_2016), for the departure burn
 *     from a 400 km circular parking orbit.
 *
 * The Lambert problem is solved with universal variables and bisection on psi (Bate, Mueller &
 * White 1971, section 5.3; the bisection form of Vallado), zero revolutions, prograde. Bisection
 * is slower than Newton but cannot diverge, and the search below needs a few thousand solutions.
 */
import { helioXYZ } from '../../model/src/planets.js';

export const K_GAUSS = 0.01720209895;
export const MU_SUN = K_GAUSS * K_GAUSS; // AU^3 / day^2
export const AU_KM = 149597870.7;
export const DAY_S = 86400;
export const MU_EARTH = 3.986004e5; // km^3 / s^2
export const R_EARTH = 6378.1; // km
export const PARKING_ALT = 400; // km
const AUD_KMS = AU_KM / DAY_S; // 1 AU/day in km/s
const DAY_MS = 86400000;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => Math.sqrt(dot(a, a));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Stumpff functions C(psi), S(psi). */
function stumpff(psi) {
  if (psi > 1e-6) {
    const s = Math.sqrt(psi);
    return [(1 - Math.cos(s)) / psi, (s - Math.sin(s)) / (s * psi)];
  }
  if (psi < -1e-6) {
    const s = Math.sqrt(-psi);
    return [(1 - Math.cosh(s)) / psi, (Math.sinh(s) - s) / (s * -psi)];
  }
  return [1 / 2 - psi / 24, 1 / 6 - psi / 120];
}

/**
 * Lambert's problem: the conic from r1 to r2 in a time of flight, prograde, zero revolutions.
 * @param {number[]} r1 start position
 * @param {number[]} r2 end position
 * @param {number} tof time of flight (time units of mu)
 * @param {number} [mu=MU_SUN] gravitational parameter (AU^3/day^2 by default)
 * @returns {{v1: number[], v2: number[]}|null} velocities at both ends, or null without a solution
 */
export function lambert(r1, r2, tof, mu = MU_SUN) {
  const n1 = norm(r1),
    n2 = norm(r2);
  const cosNu = Math.max(-1, Math.min(1, dot(r1, r2) / (n1 * n2)));
  // Prograde: the transfer turns the way the planets do (positive z of r1 x r2 means under 180 deg)
  const tm = cross(r1, r2)[2] >= 0 ? 1 : -1;
  const A = tm * Math.sqrt(n1 * n2 * (1 + cosNu));
  if (Math.abs(A) < 1e-12) return null; // 180 degrees: the plane is undefined
  let lo = -4 * Math.PI,
    hi = 4 * Math.PI * Math.PI,
    psi = 0,
    y = 0;
  for (let it = 0; it < 200; it++) {
    psi = (lo + hi) / 2;
    const [c2, c3] = stumpff(psi);
    y = n1 + n2 + (A * (psi * c3 - 1)) / Math.sqrt(c2);
    if (y < 0) {
      lo = psi;
      continue;
    }
    const chi = Math.sqrt(y / c2);
    const t = (chi * chi * chi * c3 + A * Math.sqrt(y)) / Math.sqrt(mu);
    if (Math.abs(t - tof) < 1e-10 * tof) break;
    if (t < tof) lo = psi;
    else hi = psi;
  }
  if (!(y > 0)) return null;
  const f = 1 - y / n1,
    g = A * Math.sqrt(y / mu),
    gd = 1 - y / n2;
  return {
    v1: [(r2[0] - f * r1[0]) / g, (r2[1] - f * r1[1]) / g, (r2[2] - f * r1[2]) / g],
    v2: [(gd * r2[0] - r1[0]) / g, (gd * r2[1] - r1[1]) / g, (gd * r2[2] - r1[2]) / g],
  };
}

/** Heliocentric position (AU) and velocity (AU/day) of a planet, the velocity by central difference. */
export function planetState(planet, ms) {
  const h = 0.01 * DAY_MS,
    a = helioXYZ(planet, ms - h),
    b = helioXYZ(planet, ms + h);
  return { r: helioXYZ(planet, ms), v: b.map((x, k) => (x - a[k]) / 0.02) };
}

/** Departure burn from the circular parking orbit for a hyperbolic excess speed (km/s). */
export function departureDv(vinf) {
  const r = R_EARTH + PARKING_ALT;
  return Math.sqrt(vinf * vinf + (2 * MU_EARTH) / r) - Math.sqrt(MU_EARTH / r);
}

/**
 * Classical elements of a heliocentric state, in the form the game's minimap propagates.
 * @returns {{a: number, e: number, i: number, node: number, peri: number, M: number}} a in AU,
 *   angles in degrees (i inclination, node longitude of the ascending node, peri argument of
 *   perihelion, M mean anomaly at the state's epoch)
 */
export function elementsFromState(r, v, mu = MU_SUN) {
  const h = cross(r, v),
    nr = norm(r),
    nh = norm(h);
  const evec = sub(
    cross(v, h).map((x) => x / mu),
    r.map((x) => x / nr),
  );
  const e = norm(evec);
  const a = 1 / (2 / nr - dot(v, v) / mu);
  const i = Math.acos(h[2] / nh);
  const nodeVec = [-h[1], h[0], 0],
    nn = norm(nodeVec);
  const deg = (x) => (x * 180) / Math.PI;
  const wrap = (x) => ((x % 360) + 360) % 360;
  // Near-ecliptic orbits: the node is still defined unless i is exactly zero.
  const node = nn > 1e-14 ? Math.atan2(nodeVec[1], nodeVec[0]) : 0;
  const nhat = nn > 1e-14 ? nodeVec.map((x) => x / nn) : [1, 0, 0];
  let peri = Math.acos(Math.max(-1, Math.min(1, dot(nhat, evec) / e)));
  if (evec[2] < 0) peri = 2 * Math.PI - peri;
  let nu = Math.acos(Math.max(-1, Math.min(1, dot(evec, r) / (e * nr))));
  if (dot(r, v) < 0) nu = 2 * Math.PI - nu;
  const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  const M = E - e * Math.sin(E);
  return { a, e, i: deg(i), node: wrap(deg(node)), peri: wrap(deg(peri)), M: wrap(deg(M)) };
}

/**
 * One Earth to Mars transfer.
 * @param {number} depMs departure, ms since the Unix epoch
 * @param {number} tofDays time of flight, days
 * @returns {?{depMs: number, arrMs: number, tof: number, c3: number, vinfDep: number,
 *   vinfArr: number, dv: number, r1: number[], v1: number[]}} km/s and km^2/s^2; null without a
 *   solution
 */
export function transfer(depMs, tofDays) {
  const arrMs = depMs + tofDays * DAY_MS;
  const E = planetState('earth', depMs),
    M = planetState('mars', arrMs);
  const sol = lambert(E.r, M.r, tofDays);
  if (!sol) return null;
  const vinfDep = norm(sub(sol.v1, E.v)) * AUD_KMS,
    vinfArr = norm(sub(sol.v2, M.v)) * AUD_KMS;
  return {
    depMs,
    arrMs,
    tof: tofDays,
    c3: vinfDep * vinfDep,
    vinfDep,
    vinfArr,
    dv: departureDv(vinfDep),
    r1: E.r,
    v1: sol.v1,
  };
}

/** Day number (UTC midnight) of a time. */
const dayOf = (ms) => Math.floor(ms / DAY_MS);

/**
 * The best transfer by departure C3 in a region of (departure day, time of flight) on a whole-day
 * grid: a coarse scan, then every day around the coarse minimum.
 * @param {number} d0 first departure day number, @param {number} d1 last
 * @param {number} t0 shortest flight, days, @param {number} t1 longest
 */
function cheapest(d0, d1, t0, t1, coarse = 4) {
  let best = null;
  const take = (d, t) => {
    if (d < d0 || d > d1 || t < t0 || t > t1) return;
    const x = transfer(d * DAY_MS, t);
    if (x && (!best || x.c3 < best.c3)) best = x;
  };
  for (let d = d0; d <= d1; d += coarse) for (let t = t0; t <= t1; t += coarse) take(d, t);
  if (!best) return null;
  for (let pass = 0; pass < 3; pass++) {
    const bd = dayOf(best.depMs),
      bt = best.tof;
    for (let d = bd - coarse; d <= bd + coarse; d++)
      for (let t = bt - coarse; t <= bt + coarse; t++) take(d, t);
  }
  return best;
}

/** Defaults of the window search; the game's transit choices are defined here. */
export const WINDOW = {
  /** Fast is the cheapest transfer whose flight is at most this many days. */
  fastDays: 150,
  /** Shortest and longest flights considered, days. Longer type II transfers save little C3 and
   * add months of cosmic rays; a year is the longest Economy cruise. */
  minTof: 90,
  maxTof: 360,
  /** A departure day is inside the window when its cheapest departure burn is within this of the
   * window's best, km/s (about 2.3 km^2/s^2 of C3). */
  dvMargin: 0.1,
  /** Half-width of the departure search around the guess, days. */
  span: 200,
};

/**
 * Search one Mars launch window around a guess.
 * @param {number} guessMs a date near the window's best departure
 * @returns {{open: number, close: number, eco: object, std: object, fast: object}} open and close
 *   are departure times (ms) of the first and last day inside the window; eco, std and fast are
 *   transfers from {@link transfer}
 */
export function searchWindow(guessMs, opt = {}) {
  const o = { ...WINDOW, ...opt },
    g = dayOf(guessMs);
  const eco = cheapest(g - o.span, g + o.span, o.minTof, o.maxTof);
  const fast = cheapest(g - o.span, g + o.span, o.minTof, o.fastDays);
  const mid = Math.round((eco.tof + fast.tof) / 2);
  const std = cheapest(g - o.span, g + o.span, o.minTof, Math.min(mid, eco.tof));
  // Window extent: walk out from the best departure day while the day's cheapest burn stays close.
  const limit = eco.dv + o.dvMargin;
  const dayBest = (d) => cheapest(d, d, o.minTof, o.maxTof, 6)?.dv ?? Infinity;
  const ed = dayOf(eco.depMs);
  let open = ed,
    close = ed;
  while (dayBest(open - 1) <= limit) open--;
  while (dayBest(close + 1) <= limit) close++;
  return { open: open * DAY_MS, close: close * DAY_MS, eco, std, fast };
}

/**
 * The three transits for one departure day: Economy, the cheapest flight of at most a year;
 * Fast, the cheapest of at most {@link WINDOW}.fastDays; Standard, the cheapest at or below the
 * midpoint of the two flight times.
 * @param {number} depMs departure (any time on the day; the day's 00:00 UTC is used)
 * @returns {{eco: object, std: object, fast: object}} transfers from {@link transfer}
 */
export function transitsOn(depMs, opt = {}) {
  const o = { ...WINDOW, ...opt },
    d = dayOf(depMs);
  const eco = cheapest(d, d, o.minTof, o.maxTof, 3),
    fast = cheapest(d, d, o.minTof, o.fastDays, 3);
  const std = cheapest(d, d, o.minTof, Math.min(Math.round((eco.tof + fast.tof) / 2), eco.tof), 3);
  return { eco, std, fast };
}
