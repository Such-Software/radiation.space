// Heliospheric populations as GPU tracers (heliocentric ecliptic frame, AU).
import * as THREE from 'three';
import { makePoints, f32 } from './tracers.js';
import { rng, gauss, isoDir, C_AU_S, OMEGA_SUN, SPIRAL_A, R_SUN_AU } from './astro.js';
import * as SR from '../../../model/index.js';

const LOGR0 = -1.3,
  LOGR1 = 2.5,
  NW = 64; // radial profile table: 0.05 .. 316 AU, past the heliopause where Voyager is

// ---------------------------------------------------------------- isotropic populations (GCR, ACR)
// Points fill a ball around the camera focus whose radius follows the camera distance, so the
// cloud reads the same at every zoom. Each point is shown with probability w(r), the log-scaled
// intensity at its heliocentric position (1 = band maximum, 0 = 10^-3 of it). No net motion:
// these populations are isotropic to <1 %.
export function isotropicCloud({ count = 40000, color, seed = 1, size = 2.0 }) {
  const r = rng(seed),
    q = f32(count, 3),
    ph = f32(count, 2);
  for (let i = 0; i < count; i++) {
    const d = isoDir(r),
      u = Math.cbrt(r());
    q[3 * i] = d[0] * u;
    q[3 * i + 1] = d[1] * u;
    q[3 * i + 2] = d[2] * u;
    ph[2 * i] = r();
    ph[2 * i + 1] = r();
  }
  const pts = makePoints({
    count,
    color,
    size: size + 0.6,
    opacity: 0.7,
    attributes: { aQ: [q, 3], aPh: [ph, 2] },
    uniforms: { uR: { value: 1 }, uW: { value: new Float32Array(NW) } },
    body: /* glsl */ `
attribute vec3 aQ; attribute vec2 aPh; uniform float uR; uniform float uW[${NW}];
float wAt(float r){ float x = (log(max(r, 1e-6)) / log(10.0) - (${LOGR0.toFixed(3)})) / ${(LOGR1 - LOGR0).toFixed(3)} * ${NW - 1}.0;
  x = clamp(x, 0.0, ${NW - 1}.0); int i = int(floor(x)); float f = x - float(i);
  float a = 0.0, b = 0.0; for (int k = 0; k < ${NW}; k++){ if (k == i) a = uW[k]; if (k == i + 1) b = uW[k]; }
  return mix(a, i + 1 < ${NW} ? b : a, f); }
vec3 tracer(inout float a){
  vec3 rel = aQ * uR * (1.0 + 0.015 * sin(uFlow * (0.7 + aPh.y) + 6.283 * aPh.x));
  vec3 helio = uOrigin + rel;
  float w = wAt(length(helio));
  a = step(aPh.x, w) * (0.35 + 0.65 * (0.5 + 0.5 * sin(uFlow * (1.5 + 2.0 * aPh.y) + 40.0 * aPh.x)));
  if (length(helio) < ${(R_SUN_AU * 1.5).toExponential(3)}) a = 0.0;
  return helio;   // the ball is built around the focus, so subtracting uOrigin leaves only rel
}`,
  });
  return pts;
}

/** Radial weight table for an isotropic population: fn(r_AU) -> intensity. */
export function radialWeights(fn) {
  const w = new Float32Array(NW),
    lj = [];
  for (let k = 0; k < NW; k++)
    lj.push(Math.log10(Math.max(fn(Math.pow(10, LOGR0 + ((LOGR1 - LOGR0) * k) / (NW - 1))), 1e-300)));
  const mx = Math.max(...lj);
  for (let k = 0; k < NW; k++) w[k] = Math.max(0, Math.min(1, (lj[k] - mx + 3) / 3));
  return { w, max: Math.pow(10, mx) };
}

export function bandIntensity(Z, lo, hi, phi, r, kind = 'gcr') {
  // cm^-2 s^-1 sr^-1, integral over band
  const n = 20;
  let s = 0,
    pe = null,
    pf = null;
  for (let k = 0; k <= n; k++) {
    const e = lo * Math.pow(hi / lo, k / n);
    let f = 0;
    if (kind === 'gcr') {
      const zs = Z === 'heavy' ? Array.from({ length: 26 }, (_, i) => i + 3) : [Z];
      for (const z of zs) f += SR.forceField(z, e, SR.phiAtR(phi, r));
    } else if (kind === 'acr') f = SR.acrJ(8, e, phi, r) + SR.acrJ(2, e, phi, r);
    else if (kind === 'jov') f = SR.jovJ(e, r, 1);
    if (pe !== null) s += 0.5 * (f + pf) * (e - pe);
    pe = e;
    pf = f;
  }
  return s;
}

// ---------------------------------------------------------------- solar wind (radial outflow)
export function solarWind({ count = 60000, color, seed = 2 }) {
  const r = rng(seed),
    dir = f32(count, 3),
    ph = f32(count, 2);
  for (let i = 0; i < count; i++) {
    let d;
    do {
      d = isoDir(r);
    } while (Math.abs(d[2]) > 0.75 && r() < 0.6); // mild ecliptic concentration
    dir.set(d, 3 * i);
    ph[2 * i] = r();
    ph[2 * i + 1] = 0.85 + 0.3 * r();
  }
  return makePoints({
    count,
    color,
    size: 2.4,
    opacity: 0.55,
    attributes: { aD: [dir, 3], aPh: [ph, 2] },
    uniforms: { uRmax: { value: 8.0 } },
    body: /* glsl */ `
attribute vec3 aD; attribute vec2 aPh; uniform float uRmax;
vec3 tracer(inout float a){
  float r0 = 0.02;
  float f = fract(aPh.x + uFlow * 0.045 * aPh.y / uRmax);
  float r = r0 + (uRmax - r0) * f;
  a = smoothstep(0.0, 0.02, f) * (1.0 - smoothstep(0.85, 1.0, f));
  return aD * r;
}`,
  });
}

// ---------------------------------------------------------------- Parker spiral field lines
export function parkerSpiral({ nLon = 12, lats = [-20, 0, 20], rmax = 12, color = 0x8f8c84 }) {
  const grp = new THREE.Group(),
    mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.32, depthWrite: false });
  for (const lat of lats)
    for (let k = 0; k < nLon; k++) {
      const pts = [],
        phi0 = (2 * Math.PI * k) / nLon,
        la = (lat * Math.PI) / 180;
      for (let i = 0; i <= 400; i++) {
        const rr = R_SUN_AU * 2 + rmax * Math.pow(i / 400, 1.6),
          ph = phi0 - SPIRAL_A * rr;
        pts.push(
          new THREE.Vector3(
            rr * Math.cos(la) * Math.cos(ph),
            rr * Math.cos(la) * Math.sin(ph),
            rr * Math.sin(la),
          ),
        );
      }
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
      l.frustumCulled = false;
      grp.add(l);
    }
  return grp; // rotate about z by OMEGA_SUN * t (co-rotating pattern)
}

// ---------------------------------------------------------------- Jovian electrons
// Steady streams along the Parker field line through Jupiter, inward and outward, spreading
// perpendicular to the field (kappa_perp/kappa_par ~ 0.02 -> angular spread ~0.14 of path).
export function jovianElectrons({ count = 24000, color, seed = 3, speed = 1.0 }) {
  const r = rng(seed),
    a = f32(count, 4);
  for (let i = 0; i < count; i++) a.set([r() < 0.62 ? -1 : 1, r(), gauss(r), gauss(r)], 4 * i);
  return makePoints({
    count,
    color,
    size: 2.6,
    opacity: 0.85,
    attributes: { aJ: [a, 4] },
    uniforms: { uJup: { value: new THREE.Vector3(5, 0, 0) }, uSpeed: { value: speed } },
    body: /* glsl */ `
attribute vec4 aJ; uniform vec3 uJup; uniform float uSpeed;
vec3 tracer(inout float a){
  float rJ = length(uJup.xy), phJ = atan(uJup.y, uJup.x);
  float tau = fract(aJ.y + uFlow * 0.02 * uSpeed);
  float s = sqrt(tau);                                   // diffusive: fills near the source first
  float rr = aJ.x < 0.0 ? rJ - (rJ - 0.08) * s : rJ + 9.0 * s;
  float ds = abs(spiralS(rr) - spiralS(rJ));
  float sig = 0.03 + 0.14 * ds / max(rr, 0.3);
  float ph = phJ - SPIRAL_A * (rr - rJ) + aJ.z * sig;
  float la = aJ.w * sig * 0.8;
  a = (1.0 - 0.75 * s) * smoothstep(0.0, 0.03, tau);
  return vec3(rr * cos(la) * cos(ph), rr * cos(la) * sin(ph), rr * sin(la));
}`,
  });
}

// ---------------------------------------------------------------- SEP event: field-aligned outflow
// Injected near the Sun over ~6 h into a +-40 deg cone of field lines around the flare footpoint;
// travel along co-rotating Parker lines with speed beta*c, ballistic at first and diffusive after
// ~lambda = 0.3 AU (s = v t / sqrt(1 + v t / lambda)); intensity decays over ~1.5 days.
export function sepEvent({ count = 26000, color, seed = 4, beta = 0.43 }) {
  const r = rng(seed),
    a = f32(count, 4),
    b = f32(count, 2);
  for (let i = 0; i < count; i++) {
    a.set([6 * 3600 * Math.pow(r(), 2.2), gauss(r) * 0.35, gauss(r) * 0.3, 0.25 + 0.75 * r()], 4 * i);
    b.set([r(), r()], 2 * i);
  }
  return makePoints({
    count,
    color,
    size: 2.6,
    opacity: 0.9,
    attributes: { aS: [a, 4], aB: [b, 2] },
    uniforms: { uLonSrc: { value: 0 }, uBeta: { value: beta }, uOn: { value: 0 } },
    body: /* glsl */ `
attribute vec4 aS; attribute vec2 aB; uniform float uLonSrc; uniform float uBeta; uniform float uOn;
vec3 tracer(inout float a){
  float t = uTau - aS.x;
  if (uOn < 0.5 || t < 0.0) { a = 0.0; return vec3(0.0); }
  float v = uBeta * ${C_AU_S.toExponential(6)} * aS.w;
  float s = v * t / sqrt(1.0 + v * t / 0.3) + 0.02;
  float rr = spiralR(s);
  float ph = uLonSrc + aS.y + ${OMEGA_SUN.toExponential(6)} * uTau - SPIRAL_A * rr;
  float la = aS.z;
  a = exp(-uTau / (1.5 * 86400.0)) * (1.0 - smoothstep(9.0, 14.0, rr)) * (0.4 + 0.6 * aB.x);
  return vec3(rr * cos(la) * cos(ph), rr * cos(la) * sin(ph), rr * sin(la));
}`,
  });
}

// ---------------------------------------------------------------- flare photons: expanding shells at c
export function flarePhotons({ count = 20000, color, seed = 5, duration = 1200, size = 1.8 }) {
  const r = rng(seed),
    d = f32(count, 3),
    t = f32(count, 1);
  for (let i = 0; i < count; i++) {
    d.set(isoDir(r), 3 * i);
    t[i] = duration * Math.sqrt(r()) * (r() < 0.5 ? 0.6 : 1.0);
  }
  return makePoints({
    count,
    color,
    size,
    opacity: 0.9,
    attributes: { aD: [d, 3], aT: [t, 1] },
    uniforms: { uSrc: { value: new THREE.Vector3(1, 0, 0) }, uOn: { value: 0 } },
    body: /* glsl */ `
attribute vec3 aD; attribute float aT; uniform vec3 uSrc; uniform float uOn;
vec3 tracer(inout float a){
  float t = uTau - aT;
  if (uOn < 0.5 || t <= 0.0 || dot(aD, uSrc) < -0.1) { a = 0.0; return vec3(0.0); }   // limb occultation
  float rr = ${(R_SUN_AU * 1.02).toExponential(4)} + ${C_AU_S.toExponential(6)} * t;
  a = 1.0 - smoothstep(30.0, 45.0, rr);
  return aD * rr;
}`,
  });
}

// ---------------------------------------------------------------- solar-flare neutrons (decaying)
export function solarNeutrons({ count = 20000, color, seed = 6 }) {
  const r = rng(seed),
    d = f32(count, 3),
    p = f32(count, 3);
  // energy from the Chupp (1990) emission spectrum (inverse CDF on a grid, 1-2000 MeV)
  const Eg = [],
    cdf = [0];
  for (let k = 0; k <= 400; k++) Eg.push(Math.pow(10, (3.3 * k) / 400));
  const Q = (e) => Math.pow(e, 0.375) * Math.exp(-Math.pow(e / 0.016, 0.25));
  for (let k = 1; k < Eg.length; k++)
    cdf.push(cdf[k - 1] + 0.5 * (Q(Eg[k]) + Q(Eg[k - 1])) * (Eg[k] - Eg[k - 1]));
  const tot = cdf[cdf.length - 1];
  for (let i = 0; i < count; i++) {
    d.set(isoDir(r), 3 * i);
    const u = r() * tot;
    let k = 1;
    while (cdf[k] < u) k++;
    const E = Eg[k - 1] + ((u - cdf[k - 1]) / (cdf[k] - cdf[k - 1])) * (Eg[k] - Eg[k - 1]);
    const g = 1 + E / 939.565,
      beta = Math.sqrt(1 - 1 / (g * g));
    p.set([beta, 600 * r() * r(), -g * 878.4 * Math.log(1 - r())], 3 * i); // beta, emission time, decay time
  }
  return makePoints({
    count,
    color,
    size: 2.4,
    opacity: 0.95,
    attributes: { aD: [d, 3], aP: [p, 3] },
    uniforms: { uSrc: { value: new THREE.Vector3(1, 0, 0) }, uOn: { value: 0 } },
    body: /* glsl */ `
attribute vec3 aD; attribute vec3 aP; uniform vec3 uSrc; uniform float uOn;
vec3 tracer(inout float a){
  float t = uTau - aP.y;
  if (uOn < 0.5 || t <= 0.0 || dot(aD, uSrc) < 0.0) { a = 0.0; return vec3(0.0); }
  if (t > aP.z) { a = 0.0; return vec3(0.0); }           // decayed into p + e + anti-nu
  float rr = ${(R_SUN_AU * 1.02).toExponential(4)} + aP.x * ${C_AU_S.toExponential(6)} * t;
  a = 1.0 - smoothstep(0.9, 1.0, t / aP.z);
  return aD * rr;
}`,
  });
}
