/**
 * Assemble every component into spectra, for an Earth orbit or for interplanetary space.
 *
 * This is the browser twin of spacerad.core in the Python reference engine. The browser cannot
 * run IRBEM, so trapped-particle spectra and the geomagnetic sampling of each orbit arrive
 * precomputed (data/orbit_data.json, built by engine/scripts/build_orbit_data.py).
 */

import { EL, E_GRID, R_E, M_P, M_E } from './constants.js';
import { rigidity, rigE } from './kinematics.js';
import { forceField, phiAtR, HELIOPAUSE } from './gcr.js';
import { cutoff, trans, openSky } from './geomagnetic.js';
import { EVENTS, SEP_ABUND, sepProton, checkMeasured } from './sep.js';
import { ACR_RATIO, ACR_K, ACR_EB, ACR_S, TACR, acrSolar, acrJ, acrRig } from './acr.js';
import {
  OGO6,
  kole,
  albedoPhoton,
  secP,
  secE,
  yieldAt,
  nShape,
  nShapeIntegral1to10,
  diskYield,
} from './albedo.js';
import { cxb, solarBB, flareNorm, flare, flareHXR, lineFluxes, flareLines } from './photons.js';
import { jovConn, jovJ } from './jovian.js';
import { solarNeutron } from './solar_neutrons.js';
import { GEO_WORST, dmax, solarWind, TERMINATION_SHOCK } from './plasma.js';
import { interpLogLog } from './numerics.js';

/**
 * Refuse a scenario the model cannot evaluate. Without this a NaN distance or potential flows
 * through every formula and comes out as a plausible small number, and an unknown event or belt
 * model fails deep inside with a TypeError that names neither.
 */
function checkScenario(sc) {
  const finite = (k, lo, hi) => {
    const v = sc[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi)
      throw new RangeError(`evaluate: ${k} must be a number from ${lo} to ${hi}; got ${v}`);
  };
  if (sc.where !== 'ip' && sc.where !== 'orbit')
    throw new RangeError(`evaluate: where must be 'orbit' or 'ip'; got ${sc.where}`);
  finite('phi', 0, 5000);
  if (sc.kp != null) finite('kp', 0, 9);
  if (sc.where === 'ip') finite('r_AU', 1e-3, 1e4);
  else if (!sc.orbit) throw new RangeError('evaluate: an orbit scenario needs sc.orbit');
  if (sc.where === 'orbit' && sc.solar !== 'min' && sc.solar !== 'max')
    throw new RangeError(`evaluate: solar must be 'min' or 'max'; got ${sc.solar}`);
  if (typeof sc.sep === 'string' && !Object.hasOwn(EVENTS, sc.sep))
    throw new RangeError(`evaluate: unknown SEP reference event ${sc.sep}`);
}

/**
 * Evaluate the environment for a scenario.
 *
 * @param {object} sc scenario
 * @param {'orbit'|'ip'} sc.where Earth orbit, or free interplanetary space
 * @param {object} [sc.orbit] entry of data/orbit_data.json `orbits` (where = 'orbit')
 * @param {number[]} [sc.EP] proton energy grid of the orbit data, MeV (where = 'orbit')
 * @param {number[]} [sc.EE] electron energy grid of the orbit data, MeV (where = 'orbit')
 * @param {number} [sc.r_AU] heliocentric distance, AU (where = 'ip')
 * @param {?number} [sc.hlon] heliocentric longitude, degrees, for the Jovian connection (where = 'ip')
 * @param {number} sc.phi modulation potential at 1 AU, MV, on the Usoskin et al. (2017) scale
 * @param {number} [sc.kp] planetary Kp index
 * @param {'min'|'max'} [sc.solar] AP8/AE8 solar-minimum or solar-maximum model
 * @param {?(string|object)} [sc.sep] key of EVENTS in sep.js, or a measured spectrum object
 *   ({kind: 'band', band} or {kind: 'table', table, tail}; see sep.js), which needs sepMode 'rate'
 * @param {'peak'|'average'|'fluence'|'rate'} [sc.sepMode] 'rate' for a measured spectrum; solar
 *   neutrons treat it as 'peak'
 * @param {number} [sc.sepHours] event duration for 'average', h
 * @param {?string} [sc.flare] GOES class, for example 'X5'
 * @param {?(string|number)} [sc.solarNeutrons] preset key or scale factor
 * @param {boolean} [sc.geoWorst] add the ECSS worst-case geostationary plasma
 * @param {boolean} [sc.openL5=true] treat L > 5 as geomagnetically unshielded
 * @param {boolean} [sc.trappedCorr=true] apply the Armstrong & Colborn (2000) proton correction
 * @param {'ogo6'|'kole2015'} [sc.neutronModel='ogo6']
 * @param {boolean} [sc.acr=true] include anomalous cosmic rays
 * @param {boolean} [sc.jovian=true] include Jovian electrons
 * @param {number} [sc.dateMs] time, milliseconds since the Unix epoch (Jovian connection)
 * @param {number} [sc.maxZ=28] heaviest nucleus to include
 * @returns {{E: number[], data: Object<string, Object<string, Float64Array>>, flags: string[],
 *   meta: object}} data[species][component] is the omnidirectional differential flux on E, in
 *   cm^-2 s^-1 MeV^-1 (per MeV/n for nuclei; cm^-2 MeV^-1 for event fluences). flags lists the
 *   caveats that apply to this particular scenario.
 */
export function evaluate(sc) {
  checkScenario(sc);
  const E = E_GRID,
    nE = E.length,
    data = {},
    flags = [],
    res_meta = {};
  const add = (sp, c, arr) => {
    (data[sp] = data[sp] || {})[c] = arr;
  };
  const maxZ = sc.maxZ || 28,
    phi = sc.phi;
  const ip = sc.where === 'ip',
    r = ip ? sc.r_AU : 1.0;
  const phiR = phiAtR(phi, r);
  let samples = [];
  // samples carry weights w (sum 1). Circular orbits: marginal histograms of L (cutoff, albedo
  // photons) and |mlat| (albedo neutrons); elliptical orbits: joint time samples.
  let nsamples = [];
  if (!ip) {
    const o = sc.orbit,
      ol5 = sc.openL5 !== false;
    if (o.Lh) {
      for (const [L, w] of o.Lh) samples.push({ L, alt: o.alt, w, Rc: cutoff(L, sc.kp, ol5) });
      for (const [m, w] of o.mh) nsamples.push({ mlat: m, alt: o.alt, w });
    } else {
      const n = o.L.length;
      for (let i = 0; i < n; i++)
        samples.push({
          L: o.L[i],
          mlat: o.mlat[i],
          alt: o.alt[i],
          w: 1 / n,
          Rc: cutoff(o.L[i], sc.kp, ol5),
        });
      nsamples = samples;
    }
  }
  const ns = 1;
  const avgT = (R, s) => {
    let t = 0;
    for (const p of samples) t += p.w * trans(R, p.Rc, s) * openSky(R_E + p.alt);
    return t;
  };
  const measured = !!sc.sep && typeof sc.sep === 'object';
  if (measured) {
    if (sc.sepMode !== 'rate') throw new Error("evaluate: a measured SEP spectrum needs sepMode 'rate'");
    checkMeasured(sc.sep);
    flags.push(
      'Measured SEP spectrum: protons as measured; heavier ions assume mean gradual-event abundances (Reames 2014), which underestimate iron in impulsive events.',
    );
  } else if (sc.sep && sc.sepMode === 'rate')
    throw new Error("evaluate: sepMode 'rate' takes a measured spectrum object, not a reference event");
  const sepOn = !!sc.sep && (measured || !(sc.sepMode === 'peak' && !EVENTS[sc.sep].peak));
  if (sc.sep && !sepOn)
    flags.push('No observed peak flux for this event: switch SEP mode to "event average" or "fluence".');
  for (let Z = 1; Z <= maxZ; Z++) {
    const sp = EL[Z - 1],
      g = new Float64Array(nE),
      s = new Float64Array(nE);
    let hasS = false;
    for (let i = 0; i < nE; i++) {
      const T = ip ? 1 : avgT(rigidity(E[i], Z), 12);
      g[i] = 4 * Math.PI * forceField(Z, E[i], phiR) * T;
      if (sepOn && SEP_ABUND[Z]) {
        s[i] = ((sepProton(sc.sep, E[i], sc.sepMode, sc.sepHours, r) * SEP_ABUND[Z]) / SEP_ABUND[1]) * T;
        hasS = true;
      }
    }
    add(sp, 'gcr', g);
    if (hasS) add(sp, 'sep', s);
    if (sc.acr !== false && ACR_RATIO[Z]) {
      const a = new Float64Array(nE);
      for (let i = 0; i < nE; i++)
        a[i] = 4 * Math.PI * acrJ(Z, E[i], phi, r) * (ip ? 1 : avgT(acrRig(Z, E[i]), 12));
      add(sp, 'acr', a);
    }
  }
  if (sc.acr !== false && phi > 700)
    flags.push('ACRs are suppressed ~×100–500 near solar maximum; the scaling there is uncertain by ~×3.');
  {
    const g = new Float64Array(nE);
    for (let i = 0; i < nE; i++)
      g[i] = 4 * Math.PI * forceField(-1, E[i], phiR) * (ip ? 1 : avgT(rigE(E[i]), 6));
    add('e-', 'gcr', g);
  }
  const dateMs = sc.dateMs != null ? sc.dateMs : Date.UTC(2025, 0, 1);
  if (sc.jovian !== false) {
    const conn = ip && sc.hlon == null ? 1 : jovConn(dateMs, r, ip ? sc.hlon : null),
      j = new Float64Array(nE);
    for (let i = 0; i < nE; i++) j[i] = 4 * Math.PI * jovJ(E[i], r, conn) * (ip ? 1 : avgT(rigE(E[i]), 6));
    add('e-', 'jovian', j);
    res_meta.jovian_connection = conn;
  }
  const sunlit0 = ip ? 1 : 1 - sc.orbit.eclipse;
  if (sc.solarNeutrons) {
    const n = new Float64Array(nE);
    for (let i = 0; i < nE; i++)
      n[i] = solarNeutron(E[i], sc.solarNeutrons, r, sc.sepMode, sc.sepHours) * sunlit0;
    add('n', 'solar_n', n);
  }
  const cx = new Float64Array(nE),
    sol = new Float64Array(nE);
  const sunlit = ip ? 1 : 1 - sc.orbit.eclipse;
  const mOpen = ip ? 1 : samples.reduce((a, p) => a + p.w * openSky(R_E + p.alt), 0);
  for (let i = 0; i < nE; i++) {
    cx[i] = 4 * Math.PI * cxb(E[i]) * mOpen;
    sol[i] = solarBB(E[i], r) * sunlit;
  }
  add('gamma', 'cxb', cx);
  add('gamma', 'solar', sol);
  if (sc.flare) {
    const fn = flareNorm(sc.flare),
      f = new Float64Array(nE),
      h = new Float64Array(nE),
      l = new Float64Array(nE),
      lf = lineFluxes(sc.flare);
    for (let i = 0; i < nE; i++) {
      f[i] = flare(E[i], fn, r) * sunlit;
      h[i] = flareHXR(E[i], sc.flare, r) * sunlit;
      l[i] = flareLines(E[i], lf, r) * sunlit;
    }
    add('gamma', 'flare', f);
    add('gamma', 'flare_hxr', h);
    add('gamma', 'flare_lines', l);
  }
  if (ip) {
    const sw = { H: new Float64Array(nE), He: new Float64Array(nE), 'e-': new Float64Array(nE) };
    for (let i = 0; i < nE; i++) {
      const w = solarWind(E[i], r);
      sw.H[i] = w.H;
      sw.He[i] = w.He;
      sw['e-'][i] = w['e-'];
    }
    for (const k in sw) add(k, 'solar_wind', sw[k]);
    if (r >= HELIOPAUSE)
      flags.push(
        'Beyond the heliopause (122 AU): galactic cosmic rays are the unmodulated interstellar spectrum, anchored on Voyager 1; no anomalous cosmic rays.',
      );
    else if (r > 5) flags.push('Beyond ~5 AU the GCR and ACR radial models are coarse extrapolations.');
    if (r >= TERMINATION_SHOCK)
      flags.push(
        'Beyond the termination shock (90 AU) the heliosheath and interstellar plasma are not modeled; both are below a few keV and carry no dose.',
      );
    if (r < 0.3) flags.push('Inside 0.3 AU all components are extrapolations.');
  } else {
    const o = sc.orbit;
    const tp = new Float64Array(nE),
      te = new Float64Array(nE);
    const P = o['p_' + sc.solar + (sc.trappedCorr === false ? '_raw' : '')],
      Ee = o['e_' + sc.solar];
    for (let i = 0; i < nE; i++) {
      tp[i] = interpLogLog(sc.EP, P, E[i]);
      te[i] = interpLogLog(sc.EE, Ee, E[i]);
    }
    add('H', 'trapped', tp);
    add('e-', 'trapped', te);
    {
      const fac = samples.reduce(
        (a, p) =>
          a +
          p.w *
            Math.exp(-Math.pow(p.L - TACR.L0, 2) / (2 * TACR.sig * TACR.sig)) *
            Math.min(1, Math.max(0, (p.alt - 300) / 300)),
        0,
      );
      if (fac > 1e-6)
        for (const Z of [7, 8, 10]) {
          const t = new Float64Array(nE);
          for (let i = 0; i < nE; i++) {
            const e = E[i];
            if (e < 8 || e > 100) continue;
            t[i] =
              ((2 * Math.PI * TACR.K * TACR.ratio[Z] * fac * ACR_K) / (1 + Math.pow(e / ACR_EB, ACR_S))) *
              acrSolar(phi);
          }
          add(EL[Z - 1], 'trapped_acr', t);
        }
    }
    if (sc.trappedCorr !== false && samples.some((p) => p.alt < 3000))
      flags.push(
        'AP8 protons below 2000 km ×2 above 15 MeV (Armstrong & Colborn 2000 flight-data calibration, ±25 %); below 15 MeV AP8 is uncorrected.',
      );
    const an = new Float64Array(nE),
      ag = new Float64Array(nE);
    if (sc.neutronModel === 'kole2015') {
      for (const p of nsamples) {
        const isq = Math.pow((R_E + 100) / (R_E + p.alt), 2);
        for (let i = 0; i < nE; i++) an[i] += p.w * kole(E[i], p.mlat, phi) * isq;
      }
    } else {
      const shp = E.map(nShape);
      const y0 = yieldAt(OGO6.Rc_lo, OGO6.phi),
        shape110 = nShapeIntegral1to10();
      for (const p of nsamples) {
        const isq = Math.pow((R_E + 100) / (R_E + p.alt), 2);
        const nrm = ((OGO6.flux_1_10 * diskYield(p.mlat, p.alt, phi, sc.kp)) / y0 / shape110) * isq;
        for (let i = 0; i < nE; i++) an[i] += p.w * nrm * shp[i];
      }
    }
    for (const p of samples)
      for (let i = 0; i < nE; i++) ag[i] += p.w * albedoPhoton(E[i], p.alt, p.Rc > 0 ? p.Rc : 0.5, phi);
    add('n', 'albedo', an);
    add('gamma', 'albedo', ag);
    if (sc.neutronModel === 'kole2015' && nsamples.some((p) => p.mlat < 50 && p.mlat > 40))
      flags.push(
        'Kole (2015) albedo-neutron latitude dependence is a near-step at ~45-50° magnetic latitude; mid-latitude values are coarse.',
      );
    const fleo = samples.reduce((a, p) => a + (p.alt < 2000 ? p.w : 0), 0);
    if (fleo > 0) {
      const a = new Float64Array(nE),
        b = new Float64Array(nE),
        c = new Float64Array(nE);
      for (let i = 0; i < nE; i++) {
        a[i] = 4 * Math.PI * secP(E[i]) * fleo;
        b[i] = 4 * Math.PI * secE(E[i], false) * fleo;
        c[i] = 4 * Math.PI * secE(E[i], true) * fleo;
      }
      add('H', 'secondary', a);
      add('e-', 'secondary', b);
      add('e+', 'secondary', c);
      if (samples.some((p) => p.alt < 2000 && p.Rc < 10.4))
        flags.push(
          'Secondary p/e± use the Mizuno (2004) low-latitude (Rc ≳ 10 GV) spectra; at lower cutoffs the true secondary flux is higher.',
        );
    }
    if (sc.geoWorst) {
      const fg = samples.reduce((a, p) => a + (p.L > 5 && p.L < 10 ? p.w : 0), 0);
      if (fg > 0) {
        const ge = new Float64Array(nE),
          gh = new Float64Array(nE);
        for (let i = 0; i < nE; i++) {
          ge[i] = fg * GEO_WORST['e-'].reduce((s, [n, T]) => s + dmax(E[i], n, T, 0, M_E), 0);
          gh[i] = fg * GEO_WORST.H.reduce((s, [n, T]) => s + dmax(E[i], n, T, 0, M_P), 0);
        }
        add('e-', 'geo_plasma', ge);
        add('H', 'geo_plasma', gh);
      }
    }
  }
  if (ip && sc.jovian !== false && sc.hlon == null)
    flags.push(
      'Jovian electrons: longitude-averaged (13-month connection modulation, max/min ~4, not applied).',
    );
  return { E, data, flags, meta: res_meta };
}
