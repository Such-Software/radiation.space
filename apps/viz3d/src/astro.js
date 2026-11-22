// Time, ephemerides and Earth orientation. Frame: heliocentric J2000 ecliptic, AU, z = ecliptic north.
// Planet positions come from the model's one element table (model/src/planets.js).
import { elementsAt, keplerXYZ, helioXYZ } from '../../../model/src/planets.js';

export const AU_KM = 1.495978707e8;
export const R_E_KM = 6371.2;
export const R_E_AU = R_E_KM / AU_KM;
export const R_SUN_AU = 695700 / AU_KM;
export const C_AU_S = 299792.458 / AU_KM; // speed of light, AU/s
export const OBLIQ = (23.4392911 * Math.PI) / 180;
export const OMEGA_SUN = (2 * Math.PI) / (25.38 * 86400); // sidereal (Carrington) rotation, rad/s
export const V_SW_KMS = 400;
export const SPIRAL_A = (OMEGA_SUN * AU_KM) / V_SW_KMS; // Parker spiral winding, rad per AU (~1.07)
const D2R = Math.PI / 180;

export const PLANETS = [
  { key: 'mercury', name: 'Mercury', r_km: 2439.7, color: 0x9a948c },
  { key: 'venus', name: 'Venus', r_km: 6051.8, color: 0xd8c39a },
  { key: 'earth', name: 'Earth', r_km: 6371.0, color: 0x3a6fb0 },
  { key: 'mars', name: 'Mars', r_km: 3389.5, color: 0xc0623a },
  { key: 'jupiter', name: 'Jupiter', r_km: 69911, color: 0xc9a77c },
  { key: 'saturn', name: 'Saturn', r_km: 58232, color: 0xd9c48f },
  { key: 'uranus', name: 'Uranus', r_km: 25362, color: 0x9fd3dc },
  { key: 'neptune', name: 'Neptune', r_km: 24622, color: 0x5577d6 },
];

export const jdOf = (ms) => ms / 86400000 + 2440587.5;

export function helio(planet, ms) {
  return helioXYZ(planet, ms);
}

// Orbit polyline (n points) at the elements of epoch ms
export function orbitPath(planet, ms, n = 360) {
  const el = elementsAt(planet, ms),
    pts = [];
  for (let k = 0; k <= n; k++) pts.push(keplerXYZ(el, (2 * Math.PI * k) / n));
  return pts;
}

/**
 * Geocentric Moon, J2000 ecliptic, AU. Low-precision series of the Astronomical Almanac (about
 * 0.3 deg in longitude, 0.2 deg in latitude and 0.2 Earth radii in distance), with ecliptic
 * longitude of date carried back to J2000 by general precession (1.397 deg per century).
 */
export function moonGeo(ms) {
  const T = (jdOf(ms) - 2451545.0) / 36525,
    s = (a, b) => Math.sin((a + b * T) * D2R),
    c = (a, b) => Math.cos((a + b * T) * D2R);
  const lam =
    218.32 +
    481267.881 * T +
    6.29 * s(134.9, 477198.85) -
    1.27 * s(259.2, -413335.38) +
    0.66 * s(235.7, 890534.23) +
    0.21 * s(269.9, 954397.7) -
    0.19 * s(357.5, 35999.05) -
    0.11 * s(186.6, 966404.05) -
    1.397 * T;
  const bet =
    5.13 * s(93.3, 483202.03) +
    0.28 * s(228.2, 960400.87) -
    0.28 * s(318.3, 6003.18) -
    0.17 * s(217.6, -407332.2);
  const par =
    0.9508 +
    0.0518 * c(134.9, 477198.85) +
    0.0095 * c(259.2, -413335.38) +
    0.0078 * c(235.7, 890534.23) +
    0.0028 * c(269.9, 954397.7);
  const r = 6378.14 / Math.sin(par * D2R) / 149597870.7,
    L = lam * D2R,
    B = bet * D2R;
  return [r * Math.cos(B) * Math.cos(L), r * Math.cos(B) * Math.sin(L), r * Math.sin(B)];
}
export const MOON = { key: 'moon', name: 'Moon', r_km: 1737.4, color: 0xb8b4ac };

export const lonDeg = (p) => (((Math.atan2(p[1], p[0]) / D2R) % 360) + 360) % 360;

// Greenwich mean sidereal angle (rad)
export function gmst(ms) {
  const d = jdOf(ms) - 2451545.0;
  return ((((280.46061837 + 360.98564736629 * d) % 360) + 360) % 360) * D2R;
}

// Geomagnetic dipole (IGRF-13, epoch ~2025): north geomagnetic pole and eccentric-dipole offset.
// Offset ~570 km toward ~21 N, 145 E (approximate; places the South Atlantic Anomaly correctly).
export const GEOMAG = { poleLat: 80.8, poleLon: -72.6, offsetKm: 570, offsetLat: 21, offsetLon: 145 };

export function sph(latDeg, lonDeg_, r = 1) {
  const la = latDeg * D2R,
    lo = lonDeg_ * D2R;
  return [r * Math.cos(la) * Math.cos(lo), r * Math.cos(la) * Math.sin(lo), r * Math.sin(la)];
}

/**
 * Magnetopause of Shue et al. (1997) [ref:shue_1997]: r(theta) = r0 (2 / (1 + cos theta))^alpha, in
 * Earth radii, with theta measured from the Sun-Earth line. Dp is the solar-wind dynamic pressure
 * (nPa) and Bz the north-south field component (nT). Same form as geomag.magnetopause_r in the
 * Python reference engine.
 */
export function shue(Dp = 2.0, Bz = 0.0) {
  const r0 = (11.4 + (Bz >= 0 ? 0.013 : 0.14) * Bz) * Math.pow(Dp, -1 / 6.6);
  const alpha = (0.58 - 0.01 * Bz) * (1 + 0.01 * Dp);
  return { r0, alpha, r: (th) => r0 * Math.pow(2 / (1 + Math.cos(th)), alpha) };
}

export function fmtDate(ms) {
  const d = new Date(ms);
  return d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

// deterministic RNG
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function gauss(r) {
  let u = 0,
    v = 0;
  while (u === 0) u = r();
  v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
export function isoDir(r) {
  const z = 2 * r() - 1,
    p = 2 * Math.PI * r(),
    s = Math.sqrt(1 - z * z);
  return [s * Math.cos(p), s * Math.sin(p), z];
}
