/**
 * Approximate heliocentric longitudes of Earth and Jupiter from the Keplerian elements of
 * Standish & Williams [ref:standish_williams_1992], Table 1, valid 1800 to 2050. Errors are below about an
 * arcminute for Earth and a few arcminutes for Jupiter, far finer than the Jovian-electron
 * connection model that consumes them.
 */

/**
 * Elements at J2000 and their rates per century: semi-major axis (AU), eccentricity, inclination,
 * mean longitude, longitude of perihelion and longitude of the ascending node (degrees).
 */
export const PLANET_EL = {
  earth: [
    [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0],
    [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
  ],
  jupiter: [
    [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  ],
};

/**
 * Heliocentric ecliptic longitude (J2000).
 * @param {'earth'|'jupiter'} planet
 * @param {number} dateMs time, milliseconds since the Unix epoch
 * @returns {number} longitude, degrees in [0, 360)
 */
export function helioLon(planet, dateMs) {
  const T = (dateMs / 86400000 + 2440587.5 - 2451545.0) / 36525,
    [e0, rt] = PLANET_EL[planet];
  const [a, e, I, L, wb, Om] = e0.map((x, k) => x + rt[k] * T),
    rad = Math.PI / 180;
  const M = (((((L - wb + 180) % 360) + 360) % 360) - 180) * rad;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 8; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e),
    yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = (wb - Om) * rad,
    o = Om * rad,
    i = I * rad;
  const x =
    (Math.cos(w) * Math.cos(o) - Math.sin(w) * Math.sin(o) * Math.cos(i)) * xp +
    (-Math.sin(w) * Math.cos(o) - Math.cos(w) * Math.sin(o) * Math.cos(i)) * yp;
  const y =
    (Math.cos(w) * Math.sin(o) + Math.sin(w) * Math.cos(o) * Math.cos(i)) * xp +
    (-Math.sin(w) * Math.sin(o) + Math.cos(w) * Math.cos(o) * Math.cos(i)) * yp;
  return (((Math.atan2(y, x) / rad) % 360) + 360) % 360;
}
