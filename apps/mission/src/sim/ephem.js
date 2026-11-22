/**
 * Positions for the minimap and the cosmic-ray distance: Earth and Mars from the model's planet
 * table [ref:standish_williams_1992], the ship by Kepler propagation of the transfer conic the
 * generator stored (a, e, i, node, argument of perihelion, mean anomaly at departure).
 */
import { helioXYZ, keplerXYZ } from '../../../../model/src/planets.js';
import { DAY_MS } from '../data.js';

/** Gaussian gravitational constant: the Sun's GM in AU³/day² is its square. */
const K_GAUSS = 0.01720209895;

/** Heliocentric [x, y, z] (AU, J2000 ecliptic) of the ship `ms` after departure on `conic`. */
export function shipXYZ(conic, depMs, ms) {
  const { a, e, i, node, peri, M } = conic;
  const n = K_GAUSS / Math.sqrt(a * a * a); // rad/day
  const dM = n * ((ms - depMs) / DAY_MS);
  return keplerXYZ([a, e, i, M + peri + node, peri + node, node], dM);
}

export const earthXYZ = (ms) => helioXYZ('earth', ms);
export const marsXYZ = (ms) => helioXYZ('mars', ms);
export const rOf = (p) => Math.hypot(p[0], p[1], p[2]);

/**
 * Points of the transfer arc from departure to arrival, for drawing: [[x, y], ...].
 * @param {number} n number of points
 */
export function arcPoints(conic, depMs, arrMs, n = 96) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const p = shipXYZ(conic, depMs, depMs + ((arrMs - depMs) * k) / n);
    pts.push([p[0], p[1]]);
  }
  return pts;
}
