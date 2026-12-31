// Reference spacecraft orbits (the probe's Earth-orbit list) and the instantaneous radiation state of a
// spacecraft on them: altitude, dipole L and B/B0 in the eccentric-dipole frame, AP8/AE8 trapped flux and the
// Störmer cutoff. Plain math (no three.js), so the test script can run it in Node.
import { gmst, GEOMAG, sph, R_E_KM } from './astro.js';

const D2R = Math.PI / 180,
  MU = 398600.4418;

// key = probe orbit key (web/orbit_data.js). Angles in degrees. raan/w/M0 are illustrative; GEO sits at 75 W.
export const ORBIT_DEFS = [
  {
    key: 'c_400_51.6',
    name: 'ISS',
    cls: 'LEO',
    label: 'ISS orbit · 400 km, 51.6°',
    a: R_E_KM + 400,
    e: 0,
    i: 51.6,
    raan: 40,
    w: 0,
    M0: 0,
    info: 'Crosses the South Atlantic Anomaly on about 5 of its 15 daily orbits. That is where most of its trapped-proton dose comes from.',
  },
  {
    key: 'c_800_98',
    name: 'SSO 800 km',
    cls: 'LEO',
    label: 'Sun-synchronous · 800 km, 98°',
    a: R_E_KM + 800,
    e: 0,
    i: 98,
    raan: 300,
    w: 0,
    M0: 2,
    info: 'Polar: SAA passes plus the horn of the outer electron belt at high latitude, and little geomagnetic shielding over the poles.',
  },
  {
    key: 'c_1400_51.6',
    name: '1400 km',
    cls: 'LEO',
    label: '1400 km circular, 51.6°',
    a: R_E_KM + 1400,
    e: 0,
    i: 51.6,
    raan: 160,
    w: 0,
    M0: 4,
    info: 'Climbs into the inner proton belt. Trapped protons dominate the dose, roughly 100× the ISS orbit.',
  },
  {
    key: 'c_20200_51.6',
    name: 'GPS',
    cls: 'MEO',
    label: 'GPS-like · 20 200 km, 51.6° (GPS flies at 55°)',
    a: R_E_KM + 20200,
    e: 0,
    i: 51.6,
    raan: 120,
    w: 0,
    M0: 1,
    info: 'Sits in the heart of the outer electron belt; internal charging and electron dose dominate.',
  },
  {
    key: 'geo',
    name: 'Geostationary',
    cls: 'GEO',
    label: 'Geostationary · 35 786 km, over 75° W',
    a: 42164.2,
    e: 0,
    i: 0,
    raan: 0,
    w: 0,
    lon: -75,
    info: 'Outer edge of the electron belt, hot substorm plasma, almost no geomagnetic shielding from cosmic rays or SEPs.',
  },
  {
    key: 'molniya',
    name: 'Molniya',
    cls: 'HEO',
    label: 'Molniya · 600 × 39 500 km, 63.4°',
    a: R_E_KM + 20050,
    e: 0.7357,
    i: 63.4,
    raan: 200,
    w: 270,
    M0: 3,
    info: 'Dives through both belts twice a day; apogee over the northern hemisphere.',
  },
  {
    key: 'gto',
    name: 'Transfer orbit',
    cls: 'HEO',
    label: 'Geostationary transfer · 300 × 35 786 km, 27°',
    a: R_E_KM + 18043,
    e: 0.7268,
    i: 27,
    raan: 250,
    w: 180,
    M0: 5,
    info: 'Crosses the inner and outer belts on every orbit; one of the harshest common orbits for total dose.',
  },
];
// Orbit classes, in order of altitude. Colors pass 3:1 against the scene background and stay apart
// for the common color-vision deficiencies.
export const ORBIT_CLASSES = {
  LEO: { name: 'Low Earth orbit', color: 0x5cc8ff, css: '#5cc8ff' },
  MEO: { name: 'Medium Earth orbit', color: 0xb49cff, css: '#b49cff' },
  GEO: { name: 'Geostationary orbit', color: 0xffc35c, css: '#ffc35c' },
  HEO: { name: 'Highly elliptical orbit', color: 0xff7f9e, css: '#ff7f9e' },
};
export const ORBIT_BY_KEY = Object.fromEntries(ORBIT_DEFS.map((o) => [o.key, o]));

export const period = (o) => 2 * Math.PI * Math.sqrt(Math.pow(o.a, 3) / MU); // s

export function meanAnom(o, ms) {
  if (o.lon !== undefined) return gmst(ms) + o.lon * D2R; // geostationary: fixed longitude
  const n = (2 * Math.PI) / period(o);
  return ((((n * ms) / 1000 + o.M0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
}

// Position in the equatorial inertial frame, Earth radii
export function kep(o, M) {
  const a = o.a / R_E_KM,
    e = o.e;
  let E = M;
  for (let k = 0; k < 14; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e),
    yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = o.w * D2R,
    O = o.raan * D2R,
    i = o.i * D2R;
  const cw = Math.cos(w),
    sw = Math.sin(w),
    cO = Math.cos(O),
    sO = Math.sin(O),
    ci = Math.cos(i),
    si = Math.sin(i);
  const x1 = cw * xp - sw * yp,
    y1 = sw * xp + cw * yp;
  return [cO * x1 - sO * ci * y1, sO * x1 + cO * ci * y1, si * y1];
}

// Eccentric-dipole frame: rotate geographic z onto the dipole axis (same minimal rotation three.js uses for
// earth.magE), with the dipole center offset. toMag() applies the inverse.
const POLE = sph(GEOMAG.poleLat, GEOMAG.poleLon),
  OFF = sph(GEOMAG.offsetLat, GEOMAG.offsetLon, GEOMAG.offsetKm / R_E_KM);
const AX = (() => {
  const v = [-POLE[1], POLE[0], 0],
    n = Math.hypot(...v);
  return v.map((c) => c / n);
})();
const ANG = Math.acos(POLE[2]);
function rot(v, axis, ang) {
  // Rodrigues
  const c = Math.cos(ang),
    s = Math.sin(ang),
    d = axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2];
  const cx = [
    axis[1] * v[2] - axis[2] * v[1],
    axis[2] * v[0] - axis[0] * v[2],
    axis[0] * v[1] - axis[1] * v[0],
  ];
  return [0, 1, 2].map((k) => v[k] * c + cx[k] * s + axis[k] * d * (1 - c));
}
export function eqToGeo(v, ms) {
  const g = -gmst(ms),
    c = Math.cos(g),
    s = Math.sin(g);
  return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]];
}
export const geoToMag = (g) => rot([g[0] - OFF[0], g[1] - OFF[1], g[2] - OFF[2]], AX, -ANG);

// AP8/AE8 flux at (L, B/B0) from the precomputed tables (linear in L, log-B interpolation of the B/B0 profile)
export function trappedFlux(TR, key, L, bb0) {
  const T = TR[key],
    BB = TR.BB;
  if (!T || L < T.L[0] || L > T.L[T.L.length - 1]) return 0;
  let k = 1;
  while (k < T.L.length - 1 && T.L[k] < L) k++;
  const f = (L - T.L[k - 1]) / (T.L[k] - T.L[k - 1]);
  const at = (row) => {
    if (bb0 >= BB[BB.length - 1]) return 0;
    let m = 1;
    while (m < BB.length - 1 && BB[m] < bb0) m++;
    const g = Math.log(bb0 / BB[m - 1]) / Math.log(BB[m] / BB[m - 1]);
    return row[m - 1] + g * (row[m] - row[m - 1]);
  };
  const j0 = T.jeq[k - 1] * at(T.cdf[k - 1]),
    j1 = T.jeq[k] * at(T.cdf[k]);
  return Math.max(0, j0 + f * (j1 - j0));
}

// Radiation state at a point given in magnetic-frame coordinates (R_E) plus geographic coordinates
export function stateAtMag(TR, m, g, solar) {
  const r = Math.hypot(...m),
    rg = Math.hypot(...g),
    lam = Math.asin(m[2] / r),
    cl = Math.cos(lam);
  const L = r / (cl * cl),
    bb0 = Math.sqrt(1 + 3 * Math.sin(lam) ** 2) / cl ** 6;
  const p = trappedFlux(TR, `p_${solar}_10_100`, L, bb0) + trappedFlux(TR, `p_${solar}_100_400`, L, bb0);
  const e = trappedFlux(TR, `e_${solar}_0.5_2`, L, bb0) + trappedFlux(TR, `e_${solar}_2_7`, L, bb0);
  const Rc = (14.5 * cl ** 4) / (r * r),
    Ep = (Math.sqrt(Rc * Rc + 0.938272 ** 2) - 0.938272) * 1000;
  return {
    alt: (rg - 1) * R_E_KM,
    L,
    bb0,
    mlat: lam / D2R,
    glat: Math.asin(g[2] / rg) / D2R,
    glon: Math.atan2(g[1], g[0]) / D2R,
    p,
    e,
    Rc,
    Ep,
  };
}

export function stateAt(TR, o, ms, solar) {
  const g = eqToGeo(kep(o, meanAnom(o, ms)), ms);
  return stateAtMag(TR, geoToMag(g), g, solar);
}

// Profile over a fixed window [t0, t0 + W] (the sparkline pages forward instead of scrolling):
// LEO 6 h, otherwise one orbit, at most 24 h
export function windowSec(o) {
  const P = period(o);
  return Math.min(86400, Math.max(P, Math.min(4 * P, 6 * 3600)));
}
export function profile(TR, o, t0, solar, n = 240) {
  const W = windowSec(o),
    out = { t: [], p: [], e: [], W, t0 };
  for (let k = 0; k < n; k++) {
    const t = t0 + (W * 1000 * k) / (n - 1),
      s = stateAt(TR, o, t, solar);
    out.t.push(t);
    out.p.push(s.p);
    out.e.push(s.e);
  }
  return out;
}

// Trapped differential spectra at one point (for the probe's "pinned point"): AP8/AE8 band integrals at
// (L, B/B0) turned into a piecewise power law in the integral flux F(>E) through the band edges, then
// j = -dF/dE on the probe's grids. Below the first edge the first slope is extended.
const PB = [
    [1, 10, '1_10'],
    [10, 100, '10_100'],
    [100, 400, '100_400'],
  ],
  EB = [
    [0.04, 0.5, '0.04_0.5'],
    [0.5, 2, '0.5_2'],
    [2, 7, '2_7'],
  ];
function bandSpectrum(TR, key, bands, L, bb0, grid) {
  const I = bands.map((b) => trappedFlux(TR, `${key}_${b[2]}`, L, bb0)),
    nb = bands.length;
  const ed = [bands[0][0], ...bands.map((b) => b[1])],
    F = ed.map((_, i) => I.slice(i).reduce((a, v) => a + v, 0));
  const g = ed
    .slice(0, nb)
    .map((_, i) =>
      F[i] > 0 && F[i + 1] > 0 ? Math.log(F[i] / F[i + 1]) / Math.log(ed[i + 1] / ed[i]) : null,
    );
  for (let i = nb - 1; i >= 0; i--)
    if (g[i] === null)
      g[i] = F[i] > 0 && i > 0 && g[i - 1] !== null && F[i + 1] === 0 && i === nb - 1 ? g[i - 1] : 4;
  return grid.map((E) => {
    if (E > ed[nb]) return 0;
    let i = 0;
    while (i < nb - 1 && E > ed[i + 1]) i++;
    if (!(F[i] > 0)) return 0;
    const Fe = F[i] * Math.pow(E / ed[i], -g[i]);
    return (g[i] * Fe) / E;
  });
}
export function pointEntry(TR, s, solar, EP, EE) {
  const L = Math.min(s.L, 60),
    p = bandSpectrum(TR, `p_${solar}`, PB, s.L, s.bb0, EP),
    e = bandSpectrum(TR, `e_${solar}`, EB, s.L, s.bb0, EE);
  return {
    key: 'pin',
    label: 'point',
    alt: Math.max(0, s.alt),
    Lh: [[L, 1]],
    mh: [[Math.abs(s.mlat), 1]],
    eclipse: 0,
    ['p_' + solar]: p,
    ['p_' + solar + '_raw']: p,
    ['e_' + solar]: e,
  };
}
