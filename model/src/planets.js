/**
 * Approximate heliocentric positions of the planets from the Keplerian elements of Standish &
 * Williams [ref:standish_williams_1992], Table 1, valid 1800 to 2050. Errors are below about an
 * arcminute for the inner planets and a few arcminutes for Jupiter, far finer than the uses here:
 * the Jovian-electron connection, the 3D explorer's planets and the Mars game's transfer orbits.
 *
 * Frame: heliocentric J2000 ecliptic, AU. This is the one copy of the table in JavaScript; the
 * Python twin is engine/spacerad/planets.py, and the parity test compares positions.
 */

/**
 * Elements at J2000 and their rates per Julian century: semi-major axis (AU), eccentricity,
 * inclination, mean longitude, longitude of perihelion and longitude of the ascending node
 * (degrees). The Earth row is the Earth-Moon barycenter.
 */
export const PLANET_EL = {
  mercury: [
    [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  ],
  venus: [
    [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  ],
  earth: [
    [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0],
    [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
  ],
  mars: [
    [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  ],
  jupiter: [
    [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  ],
  saturn: [
    [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  ],
  uranus: [
    [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  ],
  neptune: [
    [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
  ],
};

const D2R = Math.PI / 180;

/** Julian centuries since J2000.0 (TT and UTC are not distinguished at this precision). */
const centuries = (dateMs) => (dateMs / 86400000 + 2440587.5 - 2451545.0) / 36525;

/**
 * Osculating elements of a planet at a date.
 * @param {string} planet key of {@link PLANET_EL}
 * @param {number} dateMs time, milliseconds since the Unix epoch
 * @returns {number[]} [a (AU), e, I, L, long. perihelion, long. node] (degrees)
 */
export function elementsAt(planet, dateMs) {
  const T = centuries(dateMs),
    [e0, rt] = PLANET_EL[planet];
  return e0.map((x, k) => x + rt[k] * T);
}

/**
 * Position on a Keplerian orbit given by elements in the table's form.
 * @param {number[]} el [a, e, I, L, long. perihelion, long. node], AU and degrees
 * @param {number} [dM=0] added to the mean anomaly, radians (an orbit polyline walks it round)
 * @returns {number[]} [x, y, z], AU, J2000 ecliptic
 */
export function keplerXYZ([a, e, I, L, wb, Om], dM = 0) {
  const w = (wb - Om) * D2R,
    o = Om * D2R,
    i = I * D2R;
  const M = (((((L - wb + 180) % 360) + 360) % 360) - 180) * D2R + dM;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 10; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e),
    yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w),
    sw = Math.sin(w),
    co = Math.cos(o),
    so = Math.sin(o),
    ci = Math.cos(i),
    si = Math.sin(i);
  return [
    (cw * co - sw * so * ci) * xp + (-sw * co - cw * so * ci) * yp,
    (cw * so + sw * co * ci) * xp + (-sw * so + cw * co * ci) * yp,
    sw * si * xp + cw * si * yp,
  ];
}

/**
 * Heliocentric position of a planet.
 * @param {string} planet key of {@link PLANET_EL}
 * @param {number} dateMs time, milliseconds since the Unix epoch
 * @returns {number[]} [x, y, z], AU, J2000 ecliptic
 */
export function helioXYZ(planet, dateMs) {
  return keplerXYZ(elementsAt(planet, dateMs));
}

/**
 * Heliocentric ecliptic longitude (J2000).
 * @param {string} planet key of {@link PLANET_EL}
 * @param {number} dateMs time, milliseconds since the Unix epoch
 * @returns {number} longitude, degrees in [0, 360)
 */
export function helioLon(planet, dateMs) {
  const [x, y] = helioXYZ(planet, dateMs);
  return (((Math.atan2(y, x) / D2R) % 360) + 360) % 360;
}
