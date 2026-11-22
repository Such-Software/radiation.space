/**
 * Deep-space probes: positions from the JPL Horizons table in data/spacecraft.json, interpolated
 * with cubic Hermite polynomials on the tabulated positions and velocities. Frame: heliocentric
 * J2000 ecliptic, AU, as everywhere in the explorer.
 *
 * Heliosphere boundaries: where a probe crossed one, the measured date decides its region
 * [ref:stone_2005] [ref:stone_2008] [ref:stone_2013] [ref:stone_2019]. Elsewhere the region
 * follows the model's distances, which are not measurements in that direction.
 */
import DATA from '../../../data/spacecraft.json' with { type: 'json' };
import { HELIOPAUSE } from '../../../model/src/gcr.js';
import { TERMINATION_SHOCK } from '../../../model/src/plasma.js';

const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const DAY_MS = 86400000;
export const AU_PER_LIGHT_DAY = (299792.458 * 86400) / 1.495978707e8;
/** Model boundary distances (AU) used where no probe measured the crossing: the model's own. */
export const TS_MODEL_AU = TERMINATION_SHOCK;
export const HP_MODEL_AU = HELIOPAUSE;

export const PROBES = DATA.probes.map((p) => ({
  ...p,
  startMs: J2000_MS + p.t[0] * DAY_MS,
  endMs: J2000_MS + p.t[p.t.length - 1] * DAY_MS,
  crossings: p.crossings.map((c) => ({ ...c, ms: Date.parse(c.date + 'T00:00:00Z') })),
}));
export const PROBE_BY_KEY = Object.fromEntries(PROBES.map((p) => [p.key, p]));

/**
 * State at ms: { pos: [AU], vel: [AU/day], extrapolated } or null before the table starts.
 * After the table ends the last state is carried on in a straight line, which is what an escaping
 * probe does to within the precision shown.
 */
export function probeState(p, ms) {
  const td = (ms - J2000_MS) / DAY_MS,
    t = p.t,
    s = p.s,
    n = t.length;
  if (td < t[0]) return null;
  if (td >= t[n - 1]) {
    const k = 6 * (n - 1),
      dtd = td - t[n - 1];
    return {
      pos: [s[k] + s[k + 3] * dtd, s[k + 1] + s[k + 4] * dtd, s[k + 2] + s[k + 5] * dtd],
      vel: [s[k + 3], s[k + 4], s[k + 5]],
      extrapolated: dtd > 0,
    };
  }
  let lo = 0,
    hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= td) lo = mid;
    else hi = mid;
  }
  const h = t[hi] - t[lo],
    u = (td - t[lo]) / h,
    u2 = u * u,
    u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1,
    h10 = u3 - 2 * u2 + u,
    h01 = -2 * u3 + 3 * u2,
    h11 = u3 - u2;
  const d00 = (6 * u2 - 6 * u) / h,
    d10 = 3 * u2 - 4 * u + 1,
    d01 = (-6 * u2 + 6 * u) / h,
    d11 = 3 * u2 - 2 * u;
  const a = 6 * lo,
    b = 6 * hi,
    pos = [0, 0, 0],
    vel = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const p0 = s[a + i],
      v0 = s[a + 3 + i],
      p1 = s[b + i],
      v1 = s[b + 3 + i];
    pos[i] = h00 * p0 + h10 * h * v0 + h01 * p1 + h11 * h * v1;
    vel[i] = d00 * p0 + d10 * v0 + d01 * p1 + d11 * v1;
  }
  return { pos, vel, extrapolated: false };
}

/** Tabulated positions up to ms (past) and after (future), for drawing the trajectory. */
export function trackPoints(p) {
  const out = new Float32Array(p.t.length * 3);
  for (let i = 0; i < p.t.length; i++) {
    out[3 * i] = p.s[6 * i];
    out[3 * i + 1] = p.s[6 * i + 1];
    out[3 * i + 2] = p.s[6 * i + 2];
  }
  return out;
}

/**
 * Where the probe is relative to the heliosphere at ms:
 * { key: 'inner'|'heliosheath'|'interstellar', measured: bool, crossings: [...] }.
 */
export function region(p, ms, r) {
  const ts = p.crossings.find((c) => c.kind === 'termination_shock');
  const hp = p.crossings.find((c) => c.kind === 'heliopause');
  if (ts || hp) {
    if (hp && ms >= hp.ms) return { key: 'interstellar', measured: true, since: hp };
    if (ts && ms >= ts.ms) return { key: 'heliosheath', measured: true, since: ts };
    return { key: 'inner', measured: true };
  }
  return {
    key: r >= HP_MODEL_AU ? 'interstellar' : r >= TS_MODEL_AU ? 'heliosheath' : 'inner',
    measured: false,
  };
}
