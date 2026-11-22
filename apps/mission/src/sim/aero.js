/**
 * The aerocapture run, as a small deterministic simulation with no units.
 *
 * The ship arrives faster than Mars's escape speed and must lose enough of it in one pass through
 * the atmosphere to be captured. Air density grows exponentially with depth. Drag slows the ship
 * (the capture bar). While the ship is faster than circular speed it tends to rise out of the
 * atmosphere; the lift vector, steered up or down (the one control), holds it in, with more
 * authority deeper where the air is thicker. Too high and it skips back out to space; too deep
 * and the heating bar fills. Either way a propulsive backup burn captures it, with no star.
 *
 * Faster transits arrive with a higher hyperbolic excess speed (the Lambert solution, shown on
 * the Plan screen) and get a narrower corridor and a harder push out: arrival speed is the cost
 * of a fast trip. The course corrections' leftover miss sets how steep the entry is.
 */
import { setting } from '../settings.js';

export const AERO = {
  H: 8, // density scale, corridor units
  kD: 0.0126, // drag
  vc: 0.8, // circular speed (entry speed is 1)
  vCap: 0.74, // captured: slow enough for the planned orbit
  C: 2.2, // push out while faster than circular
  L: 6.5, // lift at the corridor's center density
  h0: 34, // start: above the atmosphere
  vh0: -9.5, // descent rate at the start
  skipH: 26, // above this, rising and still fast: skipped out
  heatK: 0.8, // heating
};

/** Difficulty from the arrival excess speed, km/s: 0 (slow) to 1 (fast). */
export const difficulty = (vinfArr) => Math.max(0, Math.min(1, (vinfArr - 2.6) / 6.5));

/**
 * Start a run.
 * @param {number} vinfArr arrival excess speed, km/s
 * @param {number} entryErr leftover aim error from the course corrections, signed, window radii
 *   (positive: steeper)
 */
export function aeroStart(vinfArr, entryErr = 0) {
  const d = difficulty(vinfArr);
  const a = setting('aero');
  const w = a.corridorWide + (a.corridorNarrow - a.corridorWide) * d;
  const err = Math.max(-2.5, Math.min(2.5, entryErr));
  return {
    d,
    w, // corridor half-width: the band from -w to +w
    C: AERO.C * (1 + 0.45 * d),
    h: AERO.h0,
    vh: AERO.vh0 * (1 + 0.25 * d) * (1 + 0.2 * err),
    v: 1,
    t: 0,
    x: 0,
    heat: 0,
    capture: 0,
    phase: 'fly', // fly | captured | skipped | burned
    u: 0,
    inBand: 0, // seconds spent inside the corridor
  };
}

export const density = (h) => Math.exp(-h / AERO.H);
/** Heating rate: grows as the square root of density and the cube of speed. */
export const heating = (h, v) => Math.sqrt(density(h)) * v * v * v;
/**
 * Load against what the ship can take, 1 at the corridor's floor at entry speed: the larger of
 * the heating rate and the deceleration, each over its value there. The heating bar fills above 1.
 */
export function load(s) {
  const floor = density(-s.w);
  return Math.max(heating(s.h, s.v) / Math.sqrt(floor), (density(s.h) * s.v * s.v) / floor);
}

/** Advance by `dt` seconds with control `u` in [-1, 1] (lift up positive). */
export function aeroStep(s, u, dt) {
  if (s.phase !== 'fly') return s;
  u = Math.max(-1, Math.min(1, u || 0));
  s.u = u;
  s.t += dt;
  const rho = density(s.h);
  const v2 = s.v * s.v;
  // Push out while faster than circular, lift (more authority in thicker air), a little damping.
  const a =
    s.C * (v2 / (AERO.vc * AERO.vc) - 1) +
    AERO.L * Math.min(rho, 6) * v2 * u -
    0.09 * s.vh * Math.min(rho, 3);
  s.vh += a * dt;
  s.h += s.vh * dt;
  s.v = Math.max(0, s.v - AERO.kD * (1 + 0.3 * s.d) * rho * v2 * dt);
  s.x += s.v * dt;
  s.heat = Math.min(1, s.heat + Math.max(0, load(s) - 1) * AERO.heatK * dt);
  if (Math.abs(s.h) <= s.w) s.inBand += dt;
  s.capture = Math.min(1, (1 - s.v) / (1 - AERO.vCap));
  if (s.capture >= 1) s.phase = 'captured';
  else if (s.heat >= 1) s.phase = 'burned';
  else if (s.h > AERO.skipH && s.vh > 0 && s.v > AERO.vc) s.phase = 'skipped';
  else if (s.t > 90) s.phase = s.h > 0 ? 'skipped' : 'burned';
  return s;
}

/** Assist: hold the corridor's center, a proportional-derivative law on height. */
export function aeroAssist(s) {
  return Math.max(-1, Math.min(1, -(0.16 * s.h + 0.3 * s.vh)));
}

/** Run a whole pass with a control law (for tests): returns the final state. */
export function aeroRun(vinfArr, entryErr, control, dt = 1 / 120) {
  const s = aeroStart(vinfArr, entryErr);
  while (s.phase === 'fly') aeroStep(s, control(s), dt);
  return s;
}
