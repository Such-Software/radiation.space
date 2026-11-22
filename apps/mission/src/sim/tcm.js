/**
 * A trajectory-correction maneuver, as a small deterministic simulation.
 *
 * Real cruises to Mars coast for months between a handful of short burns that trim the aim at
 * the planet. Here the ship must turn to the burn attitude with its thrusters (one axis: nose up
 * or down, with rotational momentum), hold it steady, and keep holding it while the main engine
 * fires: a thrust offset twists the ship during the burn. Pointing error sends the predicted
 * arrival sideways out of the target window. Thruster use and the burn cost fuel. No units: the
 * window, the fuel gauge and the forces are game settings, and no radiation is at stake.
 */
import { setting } from '../settings.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Start a TCM.
 * @param {{turn: number, miss: number, twist: number, side: number}} tcm from the plan
 * @param {number} fuel fuel left (0 to 100)
 */
export function tcmStart(tcm, fuel) {
  const c = setting('tcm');
  const R0 = 3 * tcm.miss;
  return {
    err: tcm.turn, // attitude minus burn attitude, rad
    om: 0,
    t: 0,
    fuel,
    fuel0: fuel,
    phase: 'turn',
    settle: 0,
    left: c.windowSec,
    burnT: 0,
    twist: tcm.twist,
    R0,
    x: R0, // predicted arrival in the target scope, window radii (window centered at 0, 0)
    y: 0.3 * tcm.side,
    u: 0,
    late: false,
  };
}

/**
 * Advance a TCM by `dt` seconds with control `u` in [-1, 1] (nose up positive).
 * Returns the same object, updated.
 */
export function tcmStep(s, u, dt) {
  if (s.phase === 'done') return s;
  const c = setting('tcm');
  u = Math.max(-1, Math.min(1, u || 0));
  if (s.fuel <= 0) u = 0;
  s.u = u;
  s.t += dt;
  let alpha = c.rcsAccel * u;
  if (s.phase === 'burn') alpha += c.disturb * s.twist * (0.75 + 0.35 * Math.sin(2.1 * s.burnT + 0.6));
  s.om = Math.max(-c.maxRate, Math.min(c.maxRate, s.om + alpha * dt));
  s.err = wrap(s.err + s.om * dt);
  s.fuel = Math.max(0, s.fuel - c.rcsFuelPerSec * Math.abs(u) * dt);
  const tol = (c.tolDeg * Math.PI) / 180;
  if (s.phase === 'turn') {
    s.left -= dt;
    s.settle = Math.abs(s.err) < tol && Math.abs(s.om) < 0.3 ? s.settle + dt : 0;
    if (s.settle >= c.settleSec || s.left <= 0) {
      s.late = s.left <= 0;
      s.phase = 'burn';
    }
  } else if (s.phase === 'burn') {
    const f = Math.min(dt, c.burnSec - s.burnT) / c.burnSec;
    s.burnT += dt;
    // Thrust along the nose: the part along the correction closes the miss, the rest pushes the
    // predicted arrival sideways.
    s.x -= s.R0 * Math.cos(s.err) * f;
    s.y += s.R0 * Math.sin(s.err) * f;
    s.fuel = Math.max(0, s.fuel - c.burnFuel * (s.R0 / 3) * f);
    if (s.burnT >= c.burnSec) s.phase = 'done';
  }
  return s;
}

/** Miss distance in window radii; under 1 is on target. */
export const tcmMiss = (s) => Math.hypot(s.x, s.y);
export const tcmBurning = (s) => s.phase === 'burn';
export const tcmTol = () => (setting('tcm').tolDeg * Math.PI) / 180;

/**
 * Assist: a steady hand on the thrusters. A proportional-derivative law on the attitude error,
 * with the burn's twist countered once it is felt.
 */
export function tcmAssist(s) {
  const c = setting('tcm');
  let u = -(2.2 * s.err + 1.9 * s.om) / c.rcsAccel;
  if (s.phase === 'burn') u -= (c.disturb * s.twist * 0.9) / c.rcsAccel;
  return Math.max(-1, Math.min(1, u));
}
