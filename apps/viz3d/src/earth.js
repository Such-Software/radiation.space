// Earth system: globe, geomagnetic field, radiation belts, magnetopause, albedo neutrons, cutoff-filtered
// cosmic rays, satellite orbits. Units inside the group: Earth radii. The group is scaled by
// (display magnification x R_E in AU) and placed at Earth's heliocentric position minus the origin.
import * as THREE from 'three';
import { feature } from 'topojson-client';
import land from 'world-atlas/land-110m.json' with { type: 'json' };
import { makePoints, f32 } from './tracers.js';
import { disposeTree } from './scene/dispose.js';
import { rng, gauss, isoDir, sph, GEOMAG, OBLIQ, gmst, shue, R_E_KM } from './astro.js';
import TRAPPED from '../../../data/trapped.json' with { type: 'json' };
import * as SR from '../../../model/index.js';
import { ORBIT_CLASSES, ORBIT_DEFS, kep, meanAnom, period, trappedFlux } from './orbits.js';

const D2R = Math.PI / 180;

function earthTexture() {
  const W = 2048,
    H = 1024,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#0d2a4a';
  g.fillRect(0, 0, W, H);
  const geo = feature(land, land.objects.land);
  g.fillStyle = '#3d5a3a';
  g.strokeStyle = '#7f9c74';
  g.lineWidth = 1.2;
  const X = (lon) => ((lon + 180) / 360) * W,
    Y = (lat) => ((90 - lat) / 180) * H;
  for (const f of geo.features) {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    for (const poly of polys)
      for (const ring of poly) {
        g.beginPath();
        let prev = null;
        ring.forEach(([lo, la], i) => {
          if (i === 0 || (prev !== null && Math.abs(lo - prev) > 180)) g.moveTo(X(lo), Y(la));
          else g.lineTo(X(lo), Y(la));
          prev = lo;
        });
        g.closePath();
        g.fill();
        g.stroke();
      }
  }
  g.strokeStyle = 'rgba(255,255,255,0.10)';
  g.lineWidth = 1;
  for (let lo = -180; lo <= 180; lo += 30) {
    g.beginPath();
    g.moveTo(X(lo), 0);
    g.lineTo(X(lo), H);
    g.stroke();
  }
  for (let la = -60; la <= 60; la += 30) {
    g.beginPath();
    g.moveTo(0, Y(la));
    g.lineTo(W, Y(la));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// z-up sphere with equirectangular UVs (u = (lon+180)/360, v = (lat+90)/180)
export function zSphere(r = 1, nlon = 96, nlat = 48) {
  const pos = [],
    uv = [],
    idx = [];
  for (let j = 0; j <= nlat; j++) {
    const la = -Math.PI / 2 + (Math.PI * j) / nlat;
    for (let i = 0; i <= nlon; i++) {
      const lo = -Math.PI + (2 * Math.PI * i) / nlon;
      pos.push(r * Math.cos(la) * Math.cos(lo), r * Math.cos(la) * Math.sin(lo), r * Math.sin(la));
      uv.push(i / nlon, j / nlat);
    }
  }
  for (let j = 0; j < nlat; j++)
    for (let i = 0; i < nlon; i++) {
      const a = j * (nlon + 1) + i,
        b = a + nlon + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      pos.map((v) => v / r),
      3,
    ),
  );
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// dipole latitude of the field-line footpoint for shell L at radius r: cos^2(lat) = r/L
const bOverB0 = (la) => Math.sqrt(1 + 3 * Math.sin(la) ** 2) / Math.cos(la) ** 6;
function mirrorLat(bm) {
  // invert B/B0(lat) = bm
  let lo = 0,
    hi = 1.5;
  for (let k = 0; k < 40; k++) {
    const m = 0.5 * (lo + hi);
    if (bOverB0(m) < bm) lo = m;
    else hi = m;
  }
  return 0.5 * (lo + hi);
}

export class EarthSystem {
  constructor() {
    this.root = new THREE.Group(); // positioned/scaled each frame (ecliptic axes)
    this.eq = new THREE.Group();
    this.eq.rotation.x = OBLIQ;
    this.root.add(this.eq); // equatorial inertial (ECI)
    this.geo = new THREE.Group();
    this.eq.add(this.geo); // rotates with Earth
    this.gse = new THREE.Group();
    this.root.add(this.gse); // x toward the Sun
    // geomagnetic frames: magC (centered dipole), magE (eccentric dipole, used for the belts)
    const m = new THREE.Vector3(...sph(GEOMAG.poleLat, GEOMAG.poleLon));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), m);
    this.magC = new THREE.Group();
    this.magC.quaternion.copy(q);
    this.geo.add(this.magC);
    this.magE = new THREE.Group();
    this.magE.quaternion.copy(q);
    this.magE.position.set(...sph(GEOMAG.offsetLat, GEOMAG.offsetLon, GEOMAG.offsetKm / R_E_KM));
    this.geo.add(this.magE);

    this.globe = new THREE.Mesh(
      zSphere(1),
      new THREE.MeshStandardMaterial({ map: earthTexture(), roughness: 0.9, metalness: 0 }),
    );
    this.geo.add(this.globe);
    const atm = new THREE.Mesh(
      zSphere(1.016, 64, 32),
      new THREE.MeshBasicMaterial({
        color: 0x6fa8ff,
        transparent: true,
        opacity: 0.1,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.geo.add(atm);
    this.layers = {};
    this.context = {};
    this._fieldLines();
    this._magnetopause(2.0, 0.0);
    this._orbits();
  }

  _fieldLines() {
    const grp = new THREE.Group();
    const mat = new THREE.LineBasicMaterial({
      color: 0x7f93ad,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    for (const L of [1.5, 2, 3, 4.5, 6.6])
      for (let k = 0; k < 8; k++) {
        const lo = (2 * Math.PI * k) / 8,
          lam = Math.acos(Math.sqrt(1 / L)),
          pts = [];
        for (let i = 0; i <= 120; i++) {
          const la = -lam + (2 * lam * i) / 120,
            rr = L * Math.cos(la) ** 2;
          pts.push(
            new THREE.Vector3(
              rr * Math.cos(la) * Math.cos(lo),
              rr * Math.cos(la) * Math.sin(lo),
              rr * Math.sin(la),
            ),
          );
        }
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
        l.frustumCulled = false;
        grp.add(l);
      }
    this.magE.add(grp);
    this.context.field = grp;
  }

  _magnetopause(Dp, Bz) {
    // Rebuilt on every slider input and recorded wind change: free the old outline's buffers.
    if (this.context.mp) {
      this.gse.remove(this.context.mp);
      disposeTree(this.context.mp);
    }
    const s = shue(Dp, Bz),
      grp = new THREE.Group();
    // thMax: how far around from the nose the outline goes. Both stop a little past the dawn-dusk
    // plane, about 17 and 22 Earth radii out, so the camera of the default view at Earth (30 Earth
    // radii, where the magnetopause is on) looks at a cap facing the Sun from outside it, instead
    // of sitting inside the far flanks with their arcs across the screen.
    const mk = (rf, color, opacity, thMax, rings) => {
      // outline: meridians + a few rings, faint (it is on by default, so it stays in the background)
      const g = new THREE.Group(),
        mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      const P = (th, p) => {
        const rr = rf(th);
        return new THREE.Vector3(
          rr * Math.cos(th),
          rr * Math.sin(th) * Math.cos(p),
          rr * Math.sin(th) * Math.sin(p),
        );
      };
      for (let j = 0; j < 8; j++) {
        const p = (2 * Math.PI * j) / 8,
          pts = [];
        for (let i = 0; i <= 80; i++) pts.push(P((thMax * i) / 80, p));
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
        l.frustumCulled = false;
        g.add(l);
      }
      for (const th of rings) {
        const pts = [];
        for (let j = 0; j <= 96; j++) pts.push(P(th, (2 * Math.PI * j) / 96));
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
        l.frustumCulled = false;
        g.add(l);
      }
      return g;
    };
    grp.add(mk(s.r, 0x7aa3d6, 0.24, 1.75, [0.7, 1.2, 1.75]));
    const rbs = 1.3 * s.r0,
      eps = 0.81; // bow shock: conic, standoff ~1.3 x magnetopause (approx.)
    const bsMax = Math.acos(Math.max(-1, Math.min(1, ((rbs * (1 + eps)) / 22 - 1) / eps)));
    grp.add(mk((th) => (rbs * (1 + eps)) / (1 + eps * Math.cos(th)), 0xd6a37a, 0.1, bsMax, [bsMax]));
    this.gse.add(grp);
    this.context.mp = grp;
    this.mp = s;
  }

  _orbits() {
    // Reference orbits = the probe's Earth-orbit list. Rings are static targets for hover and click;
    // the moving dots are only markers. The selected orbit gets a comet trail behind its spacecraft.
    const grp = new THREE.Group();
    this.sats = [];
    for (const o of ORBIT_DEFS) {
      const pts = [],
        pick = [];
      for (let k = 0; k <= 360; k++) pts.push(new THREE.Vector3(...kep(o, (2 * Math.PI * k) / 360)));
      for (let k = 0; k < 180; k++) pick.push(new THREE.Vector3(...kep(o, (2 * Math.PI * k) / 180)));
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({
          color: ORBIT_CLASSES[o.cls].color,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        }),
      );
      line.frustumCulled = false;
      grp.add(line);
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.03, 12, 8),
        new THREE.MeshBasicMaterial({ color: ORBIT_CLASSES[o.cls].color, transparent: true, opacity: 0.8 }),
      );
      grp.add(m);
      this.sats.push({ o, line, m, pick, k: 1 });
    }
    const N = 96,
      tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.trail = new THREE.Line(
      tg,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.trail.frustumCulled = false;
    this.trail.visible = false;
    grp.add(this.trail);
    this.eq.add(grp);
    this.context.orbits = grp;
    this.selKey = null;
    this.hovKey = null;
  }

  // ring styling: every ring in its orbit class's color; the selected one bright, a hovered one
  // white, the rest faint so the selected orbit reads at a glance
  styleOrbits(selKey, hovKey) {
    if (selKey === this.selKey && hovKey === this.hovKey) return;
    this.selKey = selKey;
    this.hovKey = hovKey;
    for (const s of this.sats) {
      const sel = s.o.key === selKey,
        hov = s.o.key === hovKey,
        mat = s.line.material,
        c = ORBIT_CLASSES[s.o.cls].color;
      mat.color.setHex(hov && !sel ? 0xffffff : c);
      mat.opacity = sel ? 0.95 : hov ? 0.75 : hovKey || selKey ? 0.16 : 0.3;
      s.m.material.color.setHex(c);
      s.m.material.opacity = sel ? 1 : 0.55;
      s.k = sel ? 1.9 : hov ? 1.5 : 1;
    }
  }

  // ------------------------------------------------------------ trapped particles (AP8/AE8 structure)
  // Each tracer: shell L drawn in proportion to the log of the equatorial flux times shell volume,
  // mirror field B_m drawn from the AP8/AE8 B-dependence at that L, bounce between mirror
  // latitudes and drift in longitude (protons west, electrons east). Motion is slowed for display.
  trappedLayer(sp, band, solar, { count = 26000, color, seed = 10 }) {
    const key = `${sp}_${solar}_${band[0]}_${band[1]}`,
      T = TRAPPED[key],
      BB = TRAPPED.BB;
    const r = rng(seed),
      L = T.L,
      n = L.length;
    const jmax = Math.max(...T.jeq),
      w = T.jeq.map((j, k) => (j > 0 ? Math.max(0, Math.log10(j / jmax) + 3) / 3 : 0) * Math.pow(L[k], 2.0)); // shell volume ~ L^2 dL
    const cw = [0];
    for (let k = 1; k < n; k++) cw.push(cw[k - 1] + 0.5 * (w[k] + w[k - 1]) * (L[k] - L[k - 1]));
    const a = f32(count, 4),
      b = f32(count, 2);
    const Emid = Math.sqrt(band[0] * band[1]),
      m0 = sp === 'p' ? 938.272 : 0.511,
      g = 1 + Emid / m0;
    const wd = (0.05 * Math.sqrt(Emid / (sp === 'p' ? 30 : 1)) * (g + 1)) / (2 * g); // display drift rate ~ E (rel. corr.)
    let k2 = 0;
    for (let i = 0; i < count; i++) {
      let Lv = 0,
        la = 0,
        ok = false;
      for (let tries = 0; tries < 30 && !ok; tries++) {
        const u = r() * cw[n - 1];
        let k = 1;
        while (k < n - 1 && cw[k] < u) k++;
        const f = (u - cw[k - 1]) / Math.max(cw[k] - cw[k - 1], 1e-30);
        Lv = L[k - 1] + f * (L[k] - L[k - 1]);
        // mirror field: P(B_m >= B) = j(L,B)/j(L,1) (nearest shell)
        const cdf = T.cdf[f < 0.5 ? k - 1 : k],
          v = r();
        let m = 1;
        while (m < BB.length && cdf[m] > v) m++;
        const bm =
          m >= BB.length
            ? BB[BB.length - 1]
            : BB[m - 1] * Math.pow(BB[m] / BB[m - 1], (cdf[m - 1] - v) / Math.max(cdf[m - 1] - cdf[m], 1e-9));
        la = mirrorLat(bm);
        ok = Lv * Math.cos(la) ** 2 > 1.015;
      }
      if (!ok) {
        la = 0;
        Lv = Math.max(Lv, 1.05);
      }
      a.set([Lv, la, r(), 2 * Math.PI * r()], 4 * i);
      b.set([(sp === 'p' ? -1 : 1) * wd * Lv * (0.8 + 0.4 * r()), 0.6 + 0.8 * r()], 2 * i);
      k2++;
    }
    const pts = makePoints({
      count,
      color,
      size: 2.0,
      opacity: 0.55,
      helio: false,
      attributes: { aT: [a, 4], aR: [b, 2] },
      body: /* glsl */ `
attribute vec4 aT; attribute vec2 aR;
vec3 tracer(inout float a){
  float la = aT.y * sin(6.2831853 * (aT.z + uFlow * 0.35 * aR.y));
  float ph = aT.w + uFlow * aR.x;
  float rr = aT.x * cos(la) * cos(la);
  return vec3(rr * cos(la) * cos(ph), rr * cos(la) * sin(ph), rr * sin(la));
}`,
    });
    this.magE.add(pts);
    pts.userData = { jmax, key };
    return pts;
  }

  // ------------------------------------------------------------ albedo neutrons (outward from 100 km)
  albedoLayer(phi, { count = 18000, color, seed = 11 }) {
    const r = rng(seed),
      d = f32(count, 3),
      p = f32(count, 2);
    const wmax = SR.yieldAt(0.3, phi);
    for (let i = 0; i < count; i++) {
      let v, w;
      do {
        v = isoDir(r);
        const lam = Math.asin(v[2]);
        w = SR.yieldAt(14.5 * Math.cos(lam) ** 4, phi) / wmax;
      } while (r() > w);
      d.set(v, 3 * i);
      p.set([r(), 0.7 + 0.6 * r()], 2 * i);
    }
    const pts = makePoints({
      count,
      color,
      size: 2.2,
      opacity: 0.7,
      helio: false,
      attributes: { aD: [d, 3], aP: [p, 2] },
      body: /* glsl */ `
attribute vec3 aD; attribute vec2 aP;
vec3 tracer(inout float a){
  float f = fract(aP.x + uFlow * 0.06 * aP.y);
  float rr = 1.016 + 7.0 * f;
  a = (1.0 - smoothstep(0.6, 1.0, f));
  return aD * rr;
}`,
    });
    this.magC.add(pts);
    return pts;
  }

  // ------------------------------------------------------------ cosmic-ray access (Stormer cutoff)
  // Isotropic points around Earth; a point is shown only where a particle of the band's minimum
  // rigidity can reach: R > R_c = 14.5 cos^4(lat) / r^2 GV (vertical Stormer, dipole), and not inside
  // the planet.
  cutoffLayer(Rmin, { count = 26000, color, seed = 12 }) {
    const r = rng(seed),
      q = f32(count, 3),
      ph = f32(count, 1);
    for (let i = 0; i < count; i++) {
      const v = isoDir(r),
        rr = 1.02 + 11 * Math.pow(r(), 0.75);
      q.set(
        v.map((x) => x * rr),
        3 * i,
      );
      ph[i] = r();
    }
    const pts = makePoints({
      count,
      color,
      size: 2.2,
      opacity: 0.6,
      helio: false,
      attributes: { aQ: [q, 3], aP: [ph, 1] },
      uniforms: { uRmin: { value: Rmin } },
      body: /* glsl */ `
attribute vec3 aQ; attribute float aP; uniform float uRmin;
vec3 tracer(inout float a){
  float rr = length(aQ), cl = length(aQ.xy) / rr;
  float Rc = 14.5 * pow(cl, 4.0) / (rr * rr);
  a = step(Rc, uRmin) * (0.4 + 0.6 * (0.5 + 0.5 * sin(uFlow * 2.0 + 50.0 * aP)));
  return aQ;
}`,
    });
    this.magC.add(pts);
    return pts;
  }

  // AP8/AE8 omnidirectional integral flux at (L, B/B0) from the precomputed structure (dipole field):
  // j(L, B) = j_eq(L) * [j(L,B)/j(L,1)], linear in L, log in B.
  localFlux(key, L, bb0) {
    return trappedFlux(TRAPPED, key, L, bb0);
  }

  update(ms, sunDirEcl, earthHelio, origin, scaleAU, trailSec = 0) {
    this.root.position.set(earthHelio[0] - origin[0], earthHelio[1] - origin[1], earthHelio[2] - origin[2]);
    this.root.scale.setScalar(scaleAU);
    this.geo.rotation.z = gmst(ms);
    this.gse.rotation.set(0, 0, Math.atan2(sunDirEcl[1], sunDirEcl[0]));
    for (const s of this.sats) s.m.position.set(...kep(s.o, meanAnom(s.o, ms)));
    // comet trail behind the selected spacecraft: the arc it covered in the last ~0.6 s of wall time
    const sel = this.sats.find((s) => s.o.key === this.selKey);
    this.trail.visible = !!sel;
    if (sel) {
      const P = period(sel.o),
        span = Math.min(0.93 * 2 * Math.PI, Math.max(0.12, (2 * Math.PI * trailSec) / P));
      const M = meanAnom(sel.o, ms),
        pa = this.trail.geometry.attributes.position,
        ca = this.trail.geometry.attributes.color,
        N = pa.count,
        c = new THREE.Color(ORBIT_CLASSES[sel.o.cls].color);
      for (let k = 0; k < N; k++) {
        const f = k / (N - 1),
          v = kep(sel.o, M - span * f),
          b = Math.pow(1 - f, 1.6);
        pa.setXYZ(k, v[0], v[1], v[2]);
        ca.setXYZ(k, c.r * b, c.g * b, c.b * b);
      }
      pa.needsUpdate = true;
      ca.needsUpdate = true;
    }
  }
}
