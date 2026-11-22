import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  PLANETS,
  helio,
  orbitPath,
  R_E_AU,
  R_SUN_AU,
  OMEGA_SUN,
  AU_KM,
  rng,
  isoDir,
  OBLIQ,
  R_E_KM,
  moonGeo,
  MOON,
} from './astro.js';
import {
  PROBES,
  PROBE_BY_KEY,
  probeState,
  trackPoints,
  AU_PER_LIGHT_DAY,
  TS_MODEL_AU,
  HP_MODEL_AU,
} from './spacecraft.js';
import { ProbeCraft } from './probecraft.js';
import { ORBIT_CLASSES, ORBIT_DEFS, ORBIT_BY_KEY, kep, meanAnom, period } from './orbits.js';
import {
  isotropicCloud,
  radialWeights,
  bandIntensity,
  solarWind,
  parkerSpiral,
  jovianElectrons,
  sepEvent,
  flarePhotons,
  solarNeutrons,
} from './helio.js';
import { EarthSystem, zSphere } from './earth.js';
import { ROWS, TOUR, EVERYTHING } from './layers.js';
import { showTipAt, hideTip, remember, fmt, esc, wikiLink } from './ui.js';
import { Probe } from './probe.js';
import { DosePanel, orbitDose, wallText } from './dose.js';
import { Station } from './station.js';
import * as SR from '../../../model/index.js';
import { offerHook } from './testhook.js';
import { moonPos, probePos, locate } from './scene/probes3d.js';
import { createStore } from './state/store.js';
import { createApp, expose } from './app.js';
import { RATES, installTime } from './time.js';
import { installControls } from './hud/controls.js';
import { installScale } from './hud/scale.js';
import { installLive } from './live/conditions.js';

const $ = (id) => document.getElementById(id);
const D2R = Math.PI / 180;

// ------------------------------------------------------------------ renderer, scene, camera
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  logarithmicDepthBuffer: true,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x05070b);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 1e-9, 2e5);
camera.up.set(0, 0, 1);
camera.position.set(1.2, -2.2, 1.1);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.zoomSpeed = 1.6;
controls.rotateSpeed = 0.6;
controls.minDistance = 1e-6;
controls.maxDistance = 400;
// The scene is drawn around the focused body, which sits at the origin; panning would move the
// controls' target off it and every later flight, zoom limit and chase view would be measured
// from the wrong point. Panning is on only in the free view (focus 'free'), where each frame
// moves the view center by the pan and puts the target back at the origin. Stopping just short of the poles keeps
// the view from flipping as the camera passes over them.
controls.enablePan = false;
controls.minPolarAngle = 0.03;
controls.maxPolarAngle = Math.PI - 0.03;
scene.add(new THREE.AmbientLight(0xffffff, 0.16));
const sunLight = new THREE.PointLight(0xffffff, 3.2, 0, 0);
scene.add(sunLight);

// ------------------------------------------------------------------ state
const params = new URLSearchParams(location.search);
// The explorer opens on the present, in real time, with measured conditions: live. Setting a time,
// changing the speed or pausing leaves live; the Live button returns to it.
const LIVE_DEFAULT = !['t', 'rate', 'pause', 'event', 'tour'].some((k) => params.has(k));
const store = createStore({
  ms: params.get('t') ? Date.parse(params.get('t')) : Date.now(),
  rate: +(params.get('rate') || (LIVE_DEFAULT ? 1 : 60)),
  live: LIVE_DEFAULT,
  highlights: !params.get('nohl'),
  glow: params.get('glow') !== '0',
  userCond: false,
  playing: params.get('pause') ? false : true,
  flow: 0,
  scripted: [...params.keys()].length > 0,
  focus: params.get('focus') && params.get('focus') !== 'free' ? params.get('focus') : 'earth',
  free: [0, 0, 0],
  orbit: params.get('orbit') || 'c_400_51.6',
  follow: null,
  pin: null,
  magnify: true,
  phi: +(params.get('phi') || 600),
  solar: 'min',
  Dp: 2.0,
  Bz: 0.0,
  animate: true,
  event: { key: 'sep2003_oct28', flare: 'X17', west: 60, neutrons: true, on: false, t0: 0 },
  on: new Set(),
  ctx: new Set((params.get('ctx') || 'spiral,orbits,sats,labels,stars,probes').split(',')),
});
const st = store.state;
// The context the extracted modules share (app.js): the store, the state, and the entry points
// each module publishes.
const app = createApp({ store });
// What the extracted modules call in main.js, until it moves too (app.js).
Object.assign(app, {
  buildOrbits,
  bandKey,
  clearLayers,
  draw,
  emphasize,
  endHighlight,
  flyTo,
  freeView,
  probeMenu,
  rebuild,
  setLayer,
  setLayers,
  spotlight,
  tourStep,
});
expose(app, {
  params: () => params,
  canvas: () => canvas,
  probe: () => probe,
  earth: () => earth,
  layers: () => layers,
  NAV: () => NAV,
  seen: () => seen,
  tour: () => tour,
  isProbe: () => isProbe,
  rowOn: () => rowOn,
});

// ------------------------------------------------------------------ Sun, planets, orbits, stars
const world = new THREE.Group();
scene.add(world); // heliocentric objects, shifted by -origin
const sunMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 } },
  vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`,
  fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uT; varying vec3 vN; varying vec3 vP;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  #include <logdepthbuf_fragment>
  float mu = clamp(abs(vN.z), 0.0, 1.0);
  float limb = 0.35 + 0.65 * pow(mu, 0.45);
  vec3 q = normalize(vP) * 9.0;
  float g = 0.65 * n3(q + uT * 0.02) + 0.35 * n3(q * 2.3 - uT * 0.03);
  vec3 c = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.92, 0.7), g) * limb;
  gl_FragColor = vec4(c, 1.0);
}`,
});
const sun = new THREE.Mesh(new THREE.SphereGeometry(R_SUN_AU, 64, 32), sunMat);
sun.layers.enable(1); // GLOW
world.add(sun);
const glowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,220,160,0.9)');
  gr.addColorStop(0.15, 'rgba(255,170,80,0.35)');
  gr.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
})();
const sunGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  }),
);
world.add(sunGlow);

const bodies = {};
for (const p of PLANETS) {
  if (p.key === 'earth') continue;
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(
    zSphere(1, 48, 24),
    new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.95, metalness: 0 }),
  );
  g.add(mesh);
  if (p.key === 'saturn') {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.24, 2.27, 96),
      new THREE.MeshBasicMaterial({
        color: 0xcdbb8f,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      }),
    );
    ring.rotation.x = 26.7 * D2R;
    g.add(ring);
  }
  world.add(g);
  bodies[p.key] = { def: p, group: g, r_AU: p.r_km / AU_KM };
}
const orbitLines = new THREE.Group();
world.add(orbitLines);
function buildOrbits() {
  orbitLines.clear();
  for (const p of PLANETS) {
    const pts = orbitPath(p.key, st.ms, 512).map((v) => new THREE.Vector3(...v));
    const l = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x5d6470, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    l.frustumCulled = false;
    orbitLines.add(l);
  }
}
buildOrbits();

// The Moon: a lit sphere at its true geocentric position, with its orbit over one sidereal month.
{
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(
      zSphere(1, 48, 24),
      new THREE.MeshStandardMaterial({ color: MOON.color, roughness: 1, metalness: 0 }),
    ),
  );
  world.add(g);
  bodies.moon = { def: MOON, group: g, r_AU: MOON.r_km / AU_KM, magK: 0.0035 };
}
const moonOrbit = new THREE.Line(
  new THREE.BufferGeometry(),
  new THREE.LineBasicMaterial({ color: 0x8a8780, transparent: true, opacity: 0.45, depthWrite: false }),
);
moonOrbit.frustumCulled = false;
world.add(moonOrbit);
let moonOrbitMs = null;
function buildMoonOrbit() {
  const pts = [];
  for (let k = 0; k <= 160; k++)
    pts.push(new THREE.Vector3(...moonGeo(st.ms + (k / 160 - 0.5) * 27.32 * 86400e3)));
  moonOrbit.geometry.dispose();
  moonOrbit.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  moonOrbitMs = st.ms;
}

// Deep-space probes: the JPL Horizons trajectory (past bright, future faint), a marker, and the
// heliosphere boundaries they crossed.
const probeGroup = new THREE.Group();
world.add(probeGroup);
const probeObjs = {};
for (const p of PROBES) {
  const attr = new THREE.BufferAttribute(trackPoints(p), 3);
  const mk = (op) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr);
    const l = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: op, depthWrite: false }),
    );
    l.frustumCulled = false;
    probeGroup.add(l);
    return l;
  };
  const past = mk(0.55),
    future = mk(0.16);
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const marker = new THREE.Points(
    mg,
    new THREE.PointsMaterial({ color: p.color, size: 7, sizeAttenuation: false, depthWrite: false }),
  );
  marker.frustumCulled = false;
  probeGroup.add(marker);
  const cross = p.crossings.map((c) => ({ ...c, pos: probeState(p, c.ms).pos }));
  probeObjs[p.key] = { p, past, future, marker, cross };
}
function boundaryRing(r, op) {
  const pts = [];
  for (let k = 0; k <= 256; k++) {
    const a = (k / 256) * 2 * Math.PI;
    pts.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), 0));
  }
  const l = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineDashedMaterial({
      color: 0x8fa4c4,
      transparent: true,
      opacity: op,
      dashSize: r / 40,
      gapSize: r / 60,
      depthWrite: false,
    }),
  );
  l.computeLineDistances();
  l.frustumCulled = false;
  probeGroup.add(l);
  return l;
}
const tsRing = boundaryRing(TS_MODEL_AU, 0.22),
  hpRing = boundaryRing(HP_MODEL_AU, 0.3);
const probeCraft = new ProbeCraft(scene);
const stars = (() => {
  const r = rng(99),
    n = 6000,
    pos = new Float32Array(n * 3),
    col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const d = isoDir(r),
      R = 2e4;
    pos.set(
      d.map((x) => x * R),
      3 * i,
    );
    const b = 0.25 + 0.75 * Math.pow(r(), 6);
    col.set([b, b * (0.9 + 0.1 * r()), b * (0.85 + 0.2 * r())], 3 * i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Points(
    g,
    new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true, depthWrite: false }),
  );
  m.frustumCulled = false;
  return m;
})();
scene.add(stars);

const spiral = parkerSpiral({});
world.add(spiral);
const earth = new EarthSystem();
scene.add(earth.root);
const station = new Station(scene);
const ISS_KEY = 'c_400_51.6';

// ------------------------------------------------------------------ population layers
const layers = {}; // id|band -> {obj, kind, ...}
function bandKey(row, b) {
  return row.id + '|' + b;
}

function buildLayer(row, b) {
  const band = row.bands[b],
    seed = 100 + ROWS.indexOf(row) * 10 + b,
    color = row.color;
  let obj = null,
    info = {};
  switch (row.kind) {
    case 'iso': {
      obj = isotropicCloud({ color, seed, size: 1.7 + 0.35 * b });
      const fn = (r) => bandIntensity(row.Z, band.lo, band.hi, st.phi, r, row.src);
      const rw = radialWeights(fn);
      obj.material.uniforms.uW.value = rw.w;
      info.flux1AU = 4 * Math.PI * fn(1.0);
      world.add(obj);
      break;
    }
    case 'sw':
      obj = solarWind({ color, seed });
      world.add(obj);
      info.note = 'n ∝ r⁻², 400 km/s';
      break;
    case 'jov':
      obj = jovianElectrons({ color, seed, speed: 0.6 + 0.6 * b });
      info.flux1AU = 4 * Math.PI * bandIntensity(0, band.lo, band.hi, st.phi, 1.0, 'jov');
      world.add(obj);
      break;
    case 'sep':
      obj = sepEvent({ color, seed, beta: band.beta });
      world.add(obj);
      break;
    case 'flare':
      obj = flarePhotons({ color, seed, duration: band.dur, size: 1.6 + 0.4 * b });
      world.add(obj);
      break;
    case 'sn':
      obj = solarNeutrons({ color, seed });
      world.add(obj);
      break;
    case 'trapped':
      obj = earth.trappedLayer(row.sp, [band.lo, band.hi], st.solar, { color, seed });
      info.jmax = obj.userData.jmax;
      break;
    case 'albedo':
      obj = earth.albedoLayer(st.phi, { color, seed });
      break;
    case 'cutoff':
      obj = earth.cutoffLayer(band.R, { color, seed });
      break;
  }
  obj.layers.enable(GLOW);
  layers[bandKey(row, b)] = {
    obj,
    row,
    b,
    info,
    born: performance.now(),
    base: obj.material.uniforms.uOpacity.value,
  };
}
function dropLayer(key) {
  const L = layers[key];
  if (!L) return;
  L.obj.parent && L.obj.parent.remove(L.obj);
  L.obj.geometry.dispose();
  L.obj.material.dispose();
  delete layers[key];
}
function setLayer(row, b, on) {
  const key = bandKey(row, b);
  if (on) {
    st.on.add(key);
    if (!layers[key]) buildLayer(row, b);
  } else {
    st.on.delete(key);
    dropLayer(key);
  }
}
function clearLayers() {
  for (const key of [...st.on]) {
    dropLayer(key);
    st.on.delete(key);
  }
}
/** Show exactly the layers in spec ({rowId: [bands]}): layers already on stay, without a rebuild. */
function setLayers(spec) {
  const want = new Set();
  for (const [id, bands] of Object.entries(spec)) for (const b of bands) want.add(`${id}|${b}`);
  const rowOf = (key) => ROWS.find((r) => r.id === key.split('|')[0]);
  for (const key of [...st.on]) if (!want.has(key)) setLayer(rowOf(key), +key.split('|')[1], false);
  for (const key of want) if (!st.on.has(key)) setLayer(rowOf(key), +key.split('|')[1], true);
}
/** Union of two layer specs. */
function mergeSpec(a, b) {
  const out = {};
  for (const [id, bands] of [...Object.entries(a), ...Object.entries(b)])
    out[id] = [...new Set([...(out[id] || []), ...bands])].sort();
  return out;
}

// ------------------------------------------------------------------ emphasis
// A featured population swells and shimmers while the others dim, then everything eases back.
// The tour, the population cards and the idle highlights use it.
let emph = null; // { ids: Set of row ids, t0, until, dim }
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** strength scales the featured glow (1 = the tour); dim is what the others keep. */
function emphasize(ids, { ms = 0, dim = 0.14, strength = 1 } = {}) {
  const now = performance.now();
  emph =
    ids && ids.length ? { ids: new Set(ids), t0: now, until: ms ? now + ms : Infinity, dim, strength } : null;
}
function rebuild(filter) {
  // rebuild layers whose content depends on phi / AP8 epoch
  for (const key of [...st.on]) {
    const [id, b] = key.split('|');
    const row = ROWS.find((r) => r.id === id);
    if (filter(row)) {
      dropLayer(key);
      buildLayer(row, +b);
    }
  }
}
const rowOn = (row) => row.bands.some((_, b) => st.on.has(bandKey(row, b)));

// ------------------------------------------------------------------ focus and camera flights
const origin = [0, 0, 0];
let flight = null;
const NAV = [
  { key: 'sun', name: 'Sun' },
  ...PLANETS.flatMap((p) => (p.key === 'earth' ? [p, MOON] : [p])).map((p) => ({ key: p.key, name: p.name })),
];
const isProbe = (key) => !!PROBE_BY_KEY[key];
const bodyPos = (key) =>
  key === 'sun'
    ? [0, 0, 0]
    : key === 'free'
      ? [...st.free]
      : key === 'moon'
        ? moonPos(st.ms)
        : isProbe(key)
          ? probePos(key, st.ms) || helio('earth', st.ms)
          : helio(key, st.ms);
const bodyRadiusAU = (key) =>
  key === 'sun'
    ? R_SUN_AU
    : key === 'earth'
      ? R_E_AU
      : key === 'free'
        ? 1e-6
        : isProbe(key)
          ? 1e-7
          : bodies[key].r_AU;
const defaultDist = (key) =>
  key === 'earth'
    ? 30 * R_E_AU
    : key === 'sun'
      ? 3.2
      : key === 'moon'
        ? 0.0012
        : isProbe(key)
          ? 0.35
          : Math.max(90 * bodyRadiusAU(key), 0.004);
/** Unit vector a fraction k of the way from a to b along the great circle between them. */
function slerpDir(a, b, k) {
  const ang = a.angleTo(b);
  if (ang < 1e-6) return a.clone();
  const axis = new THREE.Vector3().crossVectors(a, b);
  if (axis.lengthSq() < 1e-12)
    axis.crossVectors(a, Math.abs(a.z) < 0.9 ? camera.up : new THREE.Vector3(1, 0, 0));
  return a.clone().applyAxisAngle(axis.normalize(), ang * k);
}
const dirFrom = (az, el) =>
  new THREE.Vector3(
    Math.cos(el * D2R) * Math.cos(az * D2R),
    Math.cos(el * D2R) * Math.sin(az * D2R),
    Math.sin(el * D2R),
  );
/**
 * A probe is seen from its sunlit side, a little off the Sun line and above the ecliptic, so the
 * dish (which faces Earth, close to the Sun's direction this far out) shows its lit face.
 */
function probeViewDir(pos) {
  const s = new THREE.Vector3(-pos[0], -pos[1], -pos[2]).normalize(),
    up = new THREE.Vector3(0, 0, 1),
    side = new THREE.Vector3().crossVectors(s, up).normalize();
  return s.multiplyScalar(0.72).addScaledVector(side, 0.6).addScaledVector(up, 0.35).normalize();
}
function flyTo(key, { dist, az, el, instant = false, dur = 1.8, onDone = null } = {}) {
  if (st.follow) {
    st.follow = null;
    prevU = null;
    probe.setFollowing(false);
  }
  st.pin = null;
  st.focus = key;
  controls.enablePan = key === 'free';
  const d1 = dist || defaultDist(key);
  const dir1 =
    az !== undefined
      ? dirFrom(az, el ?? 20)
      : isProbe(key) && probePos(key, st.ms)
        ? probeViewDir(probePos(key, st.ms))
        : camera.position.clone().normalize();
  if (instant) {
    const o = bodyPos(key);
    origin[0] = o[0];
    origin[1] = o[1];
    origin[2] = o[2];
    camera.position.copy(dir1.multiplyScalar(d1));
    flight = null;
  } else
    flight = {
      t: 0,
      o0: [...origin],
      d0: camera.position.length(),
      d1,
      dir0: camera.position.clone().normalize(),
      dir1,
      dur,
      onDone,
    };
  if (key !== 'free') probe.setLocation(key);
  syncNav();
}
/** Detach the camera from the focused body where it is now; the probe stays where it was. */
function freeView() {
  if (st.focus === 'free' && !st.follow) return;
  st.free = [...origin];
  flyTo('free', { dist: camera.position.length(), instant: true, keepDir: true });
}

// ------------------------------------------------------------------ labels (clickable)
const labelBox = $('labels'),
  labelEls = {};
function label(key, text) {
  if (!labelEls[key]) {
    const d = document.createElement('div');
    d.className = 'lbl';
    d.textContent = text;
    d.onclick = () => flyTo(key);
    d.dataset.tip = `<b>${text}</b><br><span class="m">Click to fly there</span>`;
    labelBox.appendChild(d);
    labelEls[key] = d;
  }
  return labelEls[key];
}
const tmpV = new THREE.Vector3();
function project(rel) {
  tmpV.set(rel[0], rel[1], rel[2]).project(camera);
  return {
    x: (tmpV.x * 0.5 + 0.5) * canvas.clientWidth,
    y: (-tmpV.y * 0.5 + 0.5) * canvas.clientHeight,
    ok: tmpV.z < 1 && Math.abs(tmpV.x) < 1.1 && Math.abs(tmpV.y) < 1.1,
  };
}
// Screen areas the interface covers. A scene label that would land under one is hidden rather
// than left poking out at a panel's edge. Rects are re-read a few times a second, not per label.
const HUD_IDS = [
  'nav',
  'bar',
  'wx',
  'wxpop',
  'scale',
  'legend',
  'left',
  'probe',
  'dstrip',
  'evctl',
  'mtabs',
  'card',
  'hint',
  'probemenu',
  'datepop',
];
let hudRects = [],
  hudAt = -1e9;
function hudCovers(x, y, w, h) {
  const now = performance.now();
  if (now - hudAt > 250) {
    hudAt = now;
    hudRects = [];
    for (const id of HUD_IDS) {
      const e = $(id);
      if (!e) continue;
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
      hudRects.push(r);
    }
  }
  const pad = 4;
  return hudRects.some(
    (r) => x < r.right + pad && x + w > r.left - pad && y < r.bottom + pad && y + h > r.top - pad,
  );
}
const labelRects = [];
const labelHits = (x, y, w) => labelRects.some((r) => Math.abs(r.y - y) < 15 && x < r.x + r.w && r.x < x + w);
function placeLabel(key, text, rel, dx = 8) {
  const el = label(key, text),
    p = project(rel),
    x = p.x + dx,
    y = p.y - 9;
  const w = el._w || 7.5 * text.length + 8;
  let vis = st.ctx.has('labels') && p.ok;
  // The first label placed in a frame keeps its spot; a later one that would overlap it is hidden.
  if (vis && (hudCovers(x, y, w, 18) || labelHits(x, y, w))) vis = false;
  if (vis) labelRects.push({ x, y, w });
  el.style.display = vis ? 'block' : 'none';
  el.classList.toggle('focus', key === st.focus);
  if (vis) {
    el.style.transform = `translate(${x}px, ${y}px)`;
    if (!el._w) el._w = el.offsetWidth;
  }
}

// ------------------------------------------------------------------ probe
const probe = new Probe($('probe'), () => st);
probe.locate = locate;
probe.onAct = (act) => {
  if (act === 'now') goLive();
  if (act === 'cruise') {
    st.playing = true;
    setRate(86400);
  }
};
probe.orbit = st.orbit;
probe.onOrbitSelect = (k) => selectOrbit(k, { quiet: true });
probe.onOrbitHover = (k) => {
  chipHover = k;
};
probe.onFollow = (k) => {
  if (st.follow) stopFollow();
  else follow(k);
};
probe.onSlow = (k) => setRate(followRate(k));
// Shielding for the strip: the station's as-built distribution on the ISS orbit, otherwise 10 g/cm2 Al
const stripWall = (key) => (key === 'c_400_51.6' ? SR.ISS_INTERIOR.id : 10);
const dose = new DosePanel($('dose'));
probe.onResult = (raw, where, flags, evi) => {
  dose.defaultWall(probe.loc === 'earth' ? stripWall(probe.orbit) : 10);
  dose.update(raw, where, flags, evi);
  doseStrip(raw, evi);
};
// Measured doses shown beside the model for the same orbit. Values and sources: data/provenance.json.
const MEASURED = {
  'c_400_51.6': {
    range: '0.20–0.36',
    tip: '<b>Measured: 0.20 to 0.36 mGy/day</b><br>Passive dosimeters at 11 places in the Columbus module (Berger et al. 2016, DOSIS).',
  },
};
function doseStrip(raw, evi) {
  const el = $('dstrip');
  if (probe.loc !== 'earth') {
    el.hidden = true;
    return;
  }
  const o = ORBIT_BY_KEY[st.orbit],
    c = ORBIT_CLASSES[o.cls],
    wall = stripWall(o.key),
    d = orbitDose(raw, wall),
    m = MEASURED[o.key],
    f = (v) => (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2));
  el.hidden = false;
  el.style.setProperty('--oc', c.css);
  el.innerHTML =
    `<span class="on" data-tip="<b>${esc(o.label)}</b><br>${esc(c.name)}"><i></i><b>${esc(o.name)}</b><span class="cls">${o.cls}</span></span>` +
    `<span class="dval" data-tip="<b>Model: absorbed dose, ${esc(wallText(wall))}</b><br>Orbit average${evi && evi.on ? ' at the event peak' : ''}, in water. Dose equivalent to blood-forming organs a further 5 g/cm² deep: ${f(d.mSv)} mSv/day. Expected accuracy: a factor of 2 to 3.">` +
    `<b>${f(d.mGy)}</b> mGy/day <span class="m">model</span></span>` +
    (m
      ? `<span class="dval meas" data-tip="${esc(m.tip)}"><b>${m.range}</b> <span class="m">measured</span></span>`
      : '') +
    `<button class="btn sm" id="dstrip-more">Dose details</button>`;
  $('dstrip-more').onclick = () => {
    closeCard();
    dose.open();
  };
}
dose.onStartEvent = () => $('go').click();
probe.onDose = () => {
  closeCard();
  dose.toggle();
};
probe.onUnpin = () => clearPin();

// ------------------------------------------------------------------ 3D hover and click picking
let pointer = null,
  down = null,
  hovered = null,
  pickables = [];
canvas.addEventListener('pointermove', (e) => {
  pointer = { x: e.clientX, y: e.clientY, still: 0 };
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.drag = true;
});
canvas.addEventListener('pointerleave', () => {
  pointer = null;
  hovered = null;
  hideTip();
  canvas.classList.remove('pick');
});
canvas.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, drag: false };
  if (e.pointerType !== 'mouse') pointer = { x: e.clientX, y: e.clientY, still: 0 };
  $('datepop').classList.remove('open');
  dismissHint();
});
canvas.addEventListener('wheel', dismissHint, { passive: true });
canvas.addEventListener('dblclick', () => {
  // move closer to the focus (or fly to the body under the cursor)
  if (hovered && hovered.ring) {
    follow(hovered.key);
    return;
  }
  if (hovered && hovered.key !== st.focus) {
    flyTo(hovered.key);
    return;
  }
  const d = camera.position.length();
  flyTo(st.focus, { dist: Math.max(d * 0.35, bodyRadiusAU(st.focus) * 1.3) });
});
let hintTimer = null;
function dismissHint() {
  $('hint').classList.add('gone');
  clearTimeout(hintTimer);
}
canvas.addEventListener('pointerup', (e) => {
  if (down && !down.drag) {
    if (hovered) activate(hovered);
    else dropPin(e.clientX, e.clientY);
  }
  down = null;
});
function activate(h) {
  if (h.ring) {
    selectOrbit(h.key);
    return;
  }
  flyTo(h.key);
}
function hoverText(h, pos) {
  if (h.ring) return ringText(h.key);
  const p = pos[h.key],
    r = Math.hypot(...p),
    e = pos.earth,
    dE = Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]);
  const lines = [`<b>${h.name}</b>`];
  if (h.key !== 'sun')
    lines.push(
      `<span class="k">${r.toFixed(2)} AU</span> from the Sun · light ${((r * 499.0) / 60).toFixed(1)} min`,
    );
  if (h.key !== 'earth' && h.key !== 'sun')
    lines.push(`<span class="k">${dE.toFixed(2)} AU</span> from Earth`);
  if (h.key === 'jupiter') {
    const c = SR.jovConn(st.ms, 1, null);
    lines.push(`Jovian-electron connection to Earth today: ×${c.toFixed(2)} (1 = average)`);
  }
  if (h.key === 'earth') lines.push('Magnetosphere, belts, albedo, cosmic-ray cutoff');
  if (h.key === 'sun') lines.push('Source of the wind, flares and SEPs');
  lines.push(`<span class="m">${h.key === st.focus ? 'In focus' : 'Click to fly here'}</span>`);
  return lines.join('<br>');
}

// ------------------------------------------------------------------ spacecraft orbits: select, label, follow
// Rings are the targets (they hold still); the moving dots are only markers. Click a ring to put the
// probe on it, double-click (or "Follow") to ride along.
let prevU = null,
  chipHover = null,
  ringHover = null,
  prevSE = 1;
const ringProj = {}; // per ring: projected pick points {x, y, d, ok}
const sat3 = new THREE.Vector3(),
  q3 = new THREE.Quaternion();
function satEcl(key, ms, scale) {
  // spacecraft offset from Earth's center, ecliptic axes
  const v = kep(ORBIT_BY_KEY[key], meanAnom(ORBIT_BY_KEY[key], ms)),
    c = Math.cos(OBLIQ),
    s = Math.sin(OBLIQ);
  return [v[0] * scale, (v[1] * c - v[2] * s) * scale, (v[1] * s + v[2] * c) * scale];
}
const followRate = (key) => {
  const P = period(ORBIT_BY_KEY[key]);
  let r = 1;
  for (const R of RATES) if (P / R >= 60) r = R;
  return r;
};
const perTxt = (P) => (P < 7200 ? (P / 60).toFixed(0) + ' min' : (P / 3600).toFixed(1) + ' h');
function ringText(key) {
  const o = ORBIT_BY_KEY[key],
    nz = probe.norm(o, st.solar),
    sel = key === st.orbit;
  return (
    `<b>${esc(o.label)}</b><br>${o.info}<br>` +
    `Period ${perTxt(period(o))} · orbit average <span class="k">p&gt;10 MeV ${fmt(nz.ip)}</span>, <span class="k">e⁻&gt;0.5 MeV ${fmt(nz.ie)}</span> cm⁻² s⁻¹<br>` +
    `<span class="m">${sel ? (st.follow === key ? 'Following. Esc stops.' : 'The probe is on this orbit. Double-click or press F to follow it.') : 'Click: put the probe on this orbit · Double-click: follow it'}</span>`
  );
}
function selectOrbit(key, { quiet = false } = {}) {
  if (!ORBIT_BY_KEY[key]) return;
  st.orbit = key;
  if (st.pin) {
    st.pin = null;
    probe.setLocation('earth');
  }
  probe.setOrbit(key);
  if (st.focus !== 'earth' && !st.follow) flyTo('earth');
  if (st.follow && st.follow !== key) follow(key);
  if (!quiet) {
    probe.open();
    flash($('probe'));
  }
}
function follow(key, { instant = false } = {}) {
  const o = ORBIT_BY_KEY[key];
  if (!o) return;
  if (st.orbit !== key) {
    st.orbit = key;
    probe.setOrbit(key);
  }
  if (st.focus !== 'earth') {
    st.focus = 'earth';
    probe.setLocation('earth');
  }
  st.follow = key;
  prevU = null;
  if (st.rate > followRate(key)) setRate(followRate(key));
  const p0 = satEcl(key, st.ms, 1),
    p1 = satEcl(key, st.ms + 1000, 1),
    r = Math.hypot(...p0);
  const u = new THREE.Vector3(...p0).normalize(),
    v = new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize();
  const dir1 = u.multiplyScalar(0.62).addScaledVector(v, -0.78).normalize(); // behind and above the spacecraft
  const d1 = Math.max(0.3, 0.16 * r) * R_E_AU;
  if (instant) {
    flight = null;
    camera.position.copy(dir1.multiplyScalar(d1));
  } else
    flight = {
      t: 0,
      o0: [...origin],
      d0: camera.position.length(),
      d1,
      dir0: camera.position.clone().normalize(),
      dir1,
    };
  probe.setFollowing(true);
  probe.open();
  syncNav();
}
function stopFollow() {
  if (!st.follow) return;
  flyTo('earth', { dist: 12 * R_E_AU });
}
function ringLabel(key) {
  const id = 'orb:' + key;
  if (!labelEls[id]) {
    const d = document.createElement('div');
    d.className = 'lbl olbl';
    d.style.setProperty('--oc', ORBIT_CLASSES[ORBIT_BY_KEY[key].cls].css);
    d.innerHTML = `${esc(ORBIT_BY_KEY[key].name)}<span class="cls">${ORBIT_BY_KEY[key].cls}</span>`;
    d.onclick = () => selectOrbit(key);
    d.ondblclick = () => follow(key);
    d.onpointerenter = () => {
      chipHover = key;
      d.dataset.tip = ringText(key);
    };
    d.onpointerleave = () => {
      chipHover = null;
    };
    labelBox.appendChild(d);
    labelEls[id] = d;
  }
  return labelEls[id];
}
// Project every ring's pick points once per frame (used for hover, labels and Earth occlusion)
function projectRings(earthScr) {
  const W = canvas.clientWidth,
    H = canvas.clientHeight,
    camP = camera.position;
  for (const s of earth.sats) {
    s.line.updateMatrixWorld(true);
    const out = (ringProj[s.o.key] = []);
    for (const pt of s.pick) {
      sat3.copy(pt).applyMatrix4(s.line.matrixWorld);
      const d = sat3.distanceTo(camP);
      sat3.project(camera);
      const x = (sat3.x * 0.5 + 0.5) * W,
        y = (-sat3.y * 0.5 + 0.5) * H;
      const hid = earthScr && Math.hypot(x - earthScr.x, y - earthScr.y) < earthScr.r && d > earthScr.d;
      out.push({ x, y, ok: sat3.z < 1 && !hid });
    }
  }
}
function pickRing(px, py) {
  let best = null,
    bd = 1e9;
  for (const [key, pts] of Object.entries(ringProj)) {
    const lim = key === ringHover ? 14 : 9;
    for (let k = 0; k < pts.length; k++) {
      const a = pts[k],
        b = pts[(k + 1) % pts.length];
      if (!a.ok || !b.ok) continue;
      const dx = b.x - a.x,
        dy = b.y - a.y,
        L2 = dx * dx + dy * dy,
        t = L2 > 0 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / L2)) : 0;
      const d = Math.hypot(px - a.x - t * dx, py - a.y - t * dy);
      if (d < lim && d < bd) {
        bd = d;
        best = key;
      }
    }
  }
  return best;
}

// ------------------------------------------------------------------ click empty space: pin a point, show the dose there
// Near Earth the point lies on the plane through Earth's center facing the camera and is fixed to the
// rotating Earth (same place over the ground); further out it lies on the ecliptic plane.
const pinRay = new THREE.Raycaster(),
  pinNdc = new THREE.Vector2(),
  pinPlane = new THREE.Plane(),
  pinHit = new THREE.Vector3();
function dropPin(px, py) {
  if (flight) return;
  pinNdc.set((px / canvas.clientWidth) * 2 - 1, -(py / canvas.clientHeight) * 2 + 1);
  pinRay.setFromCamera(pinNdc, camera);
  const camDist = camera.position.length();
  let pin = null;
  if (st.focus === 'earth' && camDist < 150 * R_E_AU * prevSE) {
    earth.root.updateMatrixWorld(true);
    const c = earth.root.getWorldPosition(new THREE.Vector3());
    pinPlane.setFromNormalAndCoplanarPoint(camera.position.clone().sub(c).normalize(), c);
    if (!pinRay.ray.intersectPlane(pinPlane, pinHit)) return;
    const g = earth.geo.worldToLocal(pinHit.clone()),
      rg = g.length();
    if (rg < 1.02) {
      showTipAt(
        '<b>That is the ground</b><br><span class="m">The atmosphere is not modeled. Click in space around Earth to pin a point.</span>',
        px,
        py,
      );
      return;
    }
    pin = { kind: 'near', g: [g.x, g.y, g.z] };
  } else {
    pinPlane.set(new THREE.Vector3(0, 0, 1), origin[2]); // ecliptic: world z = -origin z
    if (!pinRay.ray.intersectPlane(pinPlane, pinHit)) return;
    const p = [pinHit.x + origin[0], pinHit.y + origin[1], pinHit.z + origin[2]],
      r = Math.hypot(...p);
    if (r < 0.05 || r > 60) return;
    pin = { kind: 'helio', p };
  }
  st.pin = pin;
  probe.setPin(pin);
  probe.open();
  placePin();
  if (!dose.isOpen) {
    closeCard();
    dose.open();
  }
  hideTip();
  dismissHint();
}
function clearPin() {
  if (!st.pin) return;
  st.pin = null;
  if (st.focus !== 'free') probe.setLocation(st.focus);
  if (st.focus === 'earth') probe.setOrbit(st.orbit);
}
const pinV = new THREE.Vector3();
function placePin() {
  const mk = $('pinmk');
  if (!st.pin) {
    mk.style.display = 'none';
    return;
  }
  if (st.pin.kind === 'near') {
    pinV.set(...st.pin.g);
    earth.geo.localToWorld(pinV);
  } else pinV.set(st.pin.p[0] - origin[0], st.pin.p[1] - origin[1], st.pin.p[2] - origin[2]);
  const pr = project([pinV.x, pinV.y, pinV.z]);
  mk.style.display = pr.ok ? 'block' : 'none';
  if (pr.ok) mk.style.transform = `translate(${pr.x}px, ${pr.y}px)`;
}

// Hovering empty space near Earth: L shell, altitude, AP8/AE8 flux and cosmic-ray cutoff at that point
// (on the plane through Earth's center facing the camera).
const ray = new THREE.Raycaster(),
  ndc = new THREE.Vector2(),
  plane = new THREE.Plane(),
  hit = new THREE.Vector3();
function spaceReadout() {
  ndc.set((pointer.x / canvas.clientWidth) * 2 - 1, -(pointer.y / canvas.clientHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const c = earth.root.position,
    n = camera.position.clone().sub(c).normalize();
  plane.setFromNormalAndCoplanarPoint(n, c);
  if (!ray.ray.intersectPlane(plane, hit)) return null;
  earth.root.updateMatrixWorld(true);
  const m = earth.magE.worldToLocal(hit.clone()),
    g = earth.geo.worldToLocal(hit.clone());
  const r = m.length(),
    rg = g.length();
  if (rg < 1.0 || r > 14) return null;
  const lam = Math.asin(m.z / r),
    cl = Math.cos(lam),
    L = r / (cl * cl),
    bb0 = Math.sqrt(1 + 3 * Math.sin(lam) ** 2) / cl ** 6;
  const sol = st.solar;
  const jp = earth.localFlux(`p_${sol}_10_100`, L, bb0) + earth.localFlux(`p_${sol}_100_400`, L, bb0);
  const je = earth.localFlux(`e_${sol}_0.5_2`, L, bb0) + earth.localFlux(`e_${sol}_2_7`, L, bb0);
  const cg = Math.sqrt(m.x * m.x + m.y * m.y) / r,
    Rc = (14.5 * cg ** 4) / (r * r),
    Ep = (Math.sqrt(Rc * Rc + 0.938 ** 2) - 0.938) * 1000;
  const alt = (rg - 1) * 6371.2;
  if (L > 15)
    return (
      `<b>This point</b> <span class="m">(on the plane through Earth facing you)</span><br>` +
      `${alt < 1e5 ? Math.round(alt).toLocaleString('en-US') + ' km' : rg.toFixed(1) + ' R_E'} out · mag. lat ${(lam / D2R).toFixed(0)}°<br>` +
      `Outside the closed dipole field (L &gt; 15): no trapped belts, and cosmic rays and solar particles arrive essentially unshielded.<br>` +
      `<span class="m">Beyond ~10 R_E sunward the real field is the magnetosheath or the open tail lobes, not a dipole.</span>`
    );
  return (
    `<b>This point</b> <span class="m">(on the plane through Earth facing you)</span><br>` +
    `<span class="k">L = ${L.toFixed(2)}</span> · ${alt < 1e5 ? Math.round(alt).toLocaleString('en-US') + ' km' : rg.toFixed(1) + ' R_E'} altitude · mag. lat ${(lam / D2R).toFixed(0)}°<br>` +
    `Trapped p &gt; 10 MeV: ${jp > 0 ? `<span class="k">${fmt(jp)}</span> cm⁻² s⁻¹` : '<span class="m">none (outside the AP8 belt)</span>'}<br>` +
    `Trapped e⁻ &gt; 0.5 MeV: ${je > 0 ? `<span class="k">${fmt(je)}</span> cm⁻² s⁻¹` : '<span class="m">none (outside the AE8 belt)</span>'}<br>` +
    `<span class="m">AP8/AE8 ${sol.toUpperCase()}, dipole B/B0 = ${bb0.toFixed(1)}</span><br>` +
    `Cosmic-ray cutoff ${Rc.toFixed(2)} GV: protons above ${Ep < 1 ? (Ep * 1000).toFixed(0) + ' keV' : Ep < 1000 ? Ep.toFixed(0) + ' MeV' : (Ep / 1000).toFixed(1) + ' GeV'} reach here`
  );
}

// ------------------------------------------------------------------ cards: spotlight, tour, welcome
const card = $('card');
let tour = null;
const seen = new Set(JSON.parse(remember.get('seen') || '[]'));
function closeCard() {
  card.classList.remove('welcome');
  card.classList.remove('open');
  card.innerHTML = '';
}
const cardObserver = new MutationObserver(() => {
  $('hint').style.visibility = card.classList.contains('open') ? 'hidden' : 'visible';
});
cardObserver.observe(card, { attributes: true, attributeFilter: ['class'] });
function flash(el) {
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}
function rowNumbers(row) {
  const band = (b) => row.bands[b];
  switch (row.kind) {
    case 'iso':
      return (
        row.bands
          .map(
            (bd, b) =>
              `${bd.label}: ${fmt(4 * Math.PI * bandIntensity(row.Z, bd.lo, bd.hi, st.phi, 1.0, row.src))}`,
          )
          .join(' · ') +
        ' cm⁻² s⁻¹ at 1 AU (φ = ' +
        st.phi +
        ' MV)'
      );
    case 'jov':
      return (
        row.bands
          .map(
            (bd) => `${bd.label}: ${fmt(4 * Math.PI * bandIntensity(0, bd.lo, bd.hi, st.phi, 1.0, 'jov'))}`,
          )
          .join(' · ') + ' cm⁻² s⁻¹ at 1 AU (13-month average)'
      );
    case 'sw':
      return '~5 protons cm⁻³ and 2×10⁸ cm⁻² s⁻¹ at 1 AU, 400 km/s; density ∝ r⁻²';
    case 'trapped':
      return (
        'Peak equatorial flux (AP8/AE8 ' +
        st.solar.toUpperCase() +
        '): ' +
        row.bands
          .map((bd, b) => {
            const L = layers[bandKey(row, b)];
            return bd.label + (L ? ': ' + fmt(L.info.jmax) : '');
          })
          .join(' · ') +
        ' cm⁻² s⁻¹'
      );
    case 'sep':
    case 'flare':
    case 'sn':
      return `Event: ${SR.EVENTS[st.event.key].label}; flare ${st.event.flare} at ${st.event.west >= 0 ? 'W' : 'E'}${Math.abs(st.event.west)}`;
    case 'albedo':
      return 'Yield from the OGO-6-anchored albedo model, scaled with the local cutoff and φ';
    case 'cutoff':
      return 'Vertical Störmer cutoff R_c = 14.5 cos⁴λ / r² GV (dipole)';
  }
  return band(0) ? '' : '';
}
function applyView(v) {
  if (!v) return;
  if (v.rate) setRate(v.rate);
  if (v.event && !st.event.on) startEvent();
  flyTo(v.focus, { dist: v.dist, az: v.az, el: v.el });
}
function spotlight(row, { auto = false } = {}) {
  if (tour) return;
  openGroup(row.section);
  card.innerHTML = `<button class="x" aria-label="Close">×</button>
    <div class="ct"><span class="sw" style="background:${row.color}"></span>${esc(row.name)}<span class="ck">${row.section}</span></div>
    <p>${row.info}</p><div class="num">${rowNumbers(row)}</div>
    ${wikiLink(row.wiki, 'Model, assumptions and sources')}
    <div class="acts"><span class="dots"></span>${auto ? '' : '<button class="btn sm" id="c-go">Take me there</button>'}
      <button class="btn sm acc" id="c-ok">${auto ? 'Got it' : 'Close'}</button></div>`;
  card.classList.add('open');
  card.querySelector('.x').onclick = closeCard;
  card.querySelector('#c-ok').onclick = closeCard;
  const go = card.querySelector('#c-go');
  if (go)
    go.onclick = () => {
      if (!rowOn(row)) {
        setLayer(row, Math.min(1, row.bands.length - 1), true);
        syncUI();
      }
      applyView(row.view);
    };
  if (auto) applyView(row.view);
  if (rowOn(row)) emphasize([row.id], { ms: 7000, strength: 0.6 });
  seen.add(row.id);
  remember.set('seen', JSON.stringify([...seen]));
}
function tourStep(i) {
  if (i < 0) return;
  if (i >= TOUR.length) {
    endTour();
    return;
  }
  // A step that shows a part of the interface is skipped when that part is absent (no live data).
  const need = TOUR[i].requires && $(TOUR[i].requires);
  if (TOUR[i].requires && (!need || !need.getClientRects().length)) {
    tourStep(i + (tour && tour.i > i ? -1 : 1));
    return;
  }
  tour = { i };
  const s = TOUR[i];
  document.querySelectorAll('.pulse').forEach((e) => e.classList.remove('pulse'));
  if (!s.keep) {
    // Every population stays as the backdrop; the step's own stand out.
    setLayers(mergeSpec(EVERYTHING, s.layers || {}));
    emphasize(Object.keys(s.layers || {}), { strength: 0.75 });
    if (s.ctx) {
      st.ctx = new Set(s.ctx);
      document.querySelectorAll('[data-ctx]').forEach((cb) => {
        cb.checked = st.ctx.has(cb.dataset.ctx);
      });
    }
    if (s.event) {
      if (!st.event.on) startEvent();
    } else stopEvent();
    if (s.live) goLive();
    else if (s.rate) setRate(s.rate);
    probe.setShield(s.shield || 0);
    if (s.focus === 'earth') probe.setOrbit('c_400_51.6');
    flyTo(s.focus, { dist: s.dist, az: s.az, el: s.el });
    st.playing = true;
  }
  if (s.keep) emphasize(null);
  if (s.highlight) {
    const el = $(s.highlight);
    flash(el);
    if (s.highlight === 'probe') probe.open();
  }
  card.innerHTML = `<button class="x" aria-label="Exit tour" data-tip="Exit the tour (Esc)">×</button>
    <div class="ct">${esc(s.title)}<span class="ck">${i + 1} / ${TOUR.length}</span></div><p>${s.text}</p>
    <div class="acts"><span class="dots">${TOUR.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span>
      ${i > 0 ? '<button class="btn sm" id="c-back">Back</button>' : ''}
      <button class="btn sm acc" id="c-next">${i === TOUR.length - 1 ? 'Start exploring' : 'Next →'}</button></div>`;
  card.classList.add('open');
  card.querySelector('.x').onclick = endTour;
  card.querySelector('#c-next').onclick = () => tourStep(i + 1);
  const bk = card.querySelector('#c-back');
  if (bk) bk.onclick = () => tourStep(i - 1);
  syncUI();
}
function endTour() {
  tour = null;
  emphasize(null);
  closeCard();
  remember.set('welcomed', '1');
  TOUR.forEach((_, k) => k);
  for (const r of ROWS) if (rowOn(r)) seen.add(r.id);
  remember.set('seen', JSON.stringify([...seen]));
  syncUI();
}
function welcome() {
  const s = TOUR[0];
  card.classList.add('welcome');
  card.innerHTML = `<button class="x" aria-label="Close">×</button><div class="ct">${esc(s.title)}</div><p>${s.text}</p>
    <div class="acts"><span class="dots"></span><button class="btn sm" id="c-own">Explore on my own</button><button class="btn sm acc" id="c-tour">Take the tour</button></div>`;
  card.classList.add('open');
  const own = () => {
    closeCard();
    remember.set('welcomed', '1');
    flash($('left'));
  };
  card.querySelector('.x').onclick = own;
  card.querySelector('#c-own').onclick = own;
  card.querySelector('#c-tour').onclick = () => {
    remember.set('welcomed', '1');
    tourStep(0);
  };
}

// ------------------------------------------------------------------ time
const time = installTime(app);
const { setRate, stepRate, startEvent, stopEvent } = time;

// ------------------------------------------------------------------ UI build and sync
const hud = installControls(app);
const { buildUI, syncNav, syncBar, syncUI, applyPreset, openGroup } = hud;

// ------------------------------------------------------------------ frame loop
// Glow: the particle populations and the Sun (render layer GLOW) are drawn a second time into a
// half-resolution target, blurred by a bloom pass, and added over the normal frame. The normal
// frame is untouched, so planets, colors and depth look exactly as without it.
const GLOW = 1;
// Bloom strength, threshold and source opacity (URL gS, gT, gK override them for tuning). A small
// screen packs the same particles into fewer pixels, so it gets a gentler glow.
const SMALL = matchMedia('(max-width: 760px)').matches;
const GLOW_TUNE = {
  s: +(params.get('gS') || (SMALL ? 1.0 : 1.4)),
  t: +(params.get('gT') || 0.05),
  k: +(params.get('gK') || (SMALL ? 0.3 : 0.5)),
};
let composer = null,
  bloom = null,
  glowQuad = null;
function makeComposer(w, h) {
  // 8-bit, so dense additive particles clamp at white as they do on screen before the blur.
  const rt = new THREE.WebGLRenderTarget(w / 2, h / 2);
  composer = new EffectComposer(renderer, rt);
  composer.renderToScreen = false;
  composer.setPixelRatio(1);
  composer.setSize(w / 2, h / 2);
  const pass = new RenderPass(scene, camera);
  pass.clearColor = new THREE.Color(0, 0, 0);
  pass.clearAlpha = 1;
  composer.addPass(pass);
  bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), GLOW_TUNE.s, 0.5, GLOW_TUNE.t);
  composer.addPass(bloom);
  glowQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { tGlow: { value: null }, uK: { value: 0.6 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader:
        'uniform sampler2D tGlow; uniform float uK; varying vec2 vUv; void main(){ vec3 c = texture2D(tGlow, vUv).rgb; gl_FragColor = vec4(c * uK, 1.0); }',
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    }),
  );
  glowQuad.frustumCulled = false;
}
const glowScene = new THREE.Scene(),
  glowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
// A device that cannot keep up with the glow loses it: frames are timed for a few seconds after
// it first runs, and a slow average turns it off (the Display checkbox shows the state).
let glowProbe = { n: 0, t: 0 };
function draw() {
  renderer.render(scene, camera);
  if (!st.glow) return;
  if (glowProbe) {
    const now = performance.now();
    if (glowProbe.last) {
      glowProbe.t += now - glowProbe.last;
      glowProbe.n++;
    }
    glowProbe.last = now;
    if (glowProbe.n === 180) {
      if (glowProbe.t / glowProbe.n > 30 && !document.hidden) {
        st.glow = false;
        $('glow').checked = false;
      }
      glowProbe = null;
    }
  }
  if (!composer) {
    makeComposer(canvas.clientWidth, canvas.clientHeight);
    glowScene.add(glowQuad);
  }
  // The glow source is faint (a third of each population's opacity, points halved for the
  // half-size target), except a population in emphasis, which glows at full strength.
  const saved = [];
  for (const L of Object.values(layers)) {
    const u = L.obj.material.uniforms;
    if (!u.uSizeK) continue;
    saved.push([u, u.uOpacity.value, u.uSizeK.value]);
    u.uOpacity.value *= GLOW_TUNE.k * (1 + 0.2 * (L.glow || 0));
    u.uSizeK.value *= 0.5;
  }
  const mask = camera.layers.mask;
  camera.layers.set(GLOW);
  composer.render();
  camera.layers.mask = mask;
  for (const [u, o, k] of saved) {
    u.uOpacity.value = o;
    u.uSizeK.value = k;
  }
  // the blur alone (the pass's composite of its mips), not the particles it was made from
  glowQuad.material.uniforms.tGlow.value = bloom.renderTargetsHorizontal[0].texture;
  const ac = renderer.autoClear;
  renderer.autoClear = false;
  renderer.render(glowScene, glowCam);
  renderer.autoClear = ac;
}
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (
    canvas.width !== Math.floor(w * renderer.getPixelRatio()) ||
    canvas.height !== Math.floor(h * renderer.getPixelRatio())
  ) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) {
      composer.setSize(w / 2, h / 2);
      bloom.resolution.set(w / 2, h / 2);
    }
  }
}
let last = performance.now(),
  lastOrbitRebuild = st.ms,
  tick = 0;
const smooth = (k) => k * k * (3 - 2 * k);
// ------------------------------------------------------------------ highlights and the opening
// Now and then, while nobody is touching anything, one population in view steps forward with its
// name. Any input stops it; the tour, an open card and reduced motion keep it off.
let lastInput = performance.now(),
  nextHighlight = performance.now() + 12000,
  hlRow = null,
  intro = null; // { welcome } while the opening flight runs
const capEl = $('spotcap');
function endHighlight() {
  if (hlRow && emph && emph.ids.has(hlRow.id) && emph.ids.size === 1) emphasize(null);
  hlRow = null;
  capEl.classList.remove('on');
}
function noteInput() {
  lastInput = performance.now();
  if (hlRow) endHighlight();
  if (intro) endIntro(true);
}
for (const ev of ['pointerdown', 'wheel', 'keydown', 'touchstart'])
  addEventListener(ev, noteInput, { passive: true, capture: true });
function idleHighlight(now, camDist, sE) {
  if (hlRow && !emph) endHighlight();
  if (!st.highlights || reducedMotion || tour || flight || intro || hlRow || document.hidden) return;
  if (card.classList.contains('open') || now < nextHighlight || now - lastInput < 9000) return;
  nextHighlight = now + 22000 + Math.random() * 14000;
  const nearEarth = st.focus === 'earth' && camDist < 80 * R_E_AU * sE;
  // Only populations with a shape of their own: helium and heavy ions look like the proton cloud.
  const ids = [...new Set([...st.on].map((k) => k.split('|')[0]))].filter((id) => {
    const r = ROWS.find((q) => q.id === id);
    if (id === 'gcr_he' || id === 'gcr_hz' || id === 'gcre') return false;
    if (r.section === 'Earth') return nearEarth;
    if (r.section === 'Solar event') return st.event.on;
    return !nearEarth; // near Earth the heliosphere populations are a thin haze
  });
  if (!ids.length) return;
  const pick = ids[Math.floor(Math.random() * ids.length)];
  const row = ROWS.find((r) => r.id === pick);
  const b = Math.min(...[...st.on].filter((k) => k.startsWith(row.id + '|')).map((k) => +k.split('|')[1]));
  hlRow = row;
  emphasize([row.id], { ms: 6500, dim: 0.7, strength: 0.5 });
  const first = row.info.split(/(?<=\.)\s/)[0];
  capEl.innerHTML =
    `<span class="sw" style="background:${row.color}"></span><b>${esc(row.name)}</b>` +
    `<span class="band">${esc(row.bands[b].label)}</span><span class="txt">${esc(first)}</span>`;
  capEl.style.setProperty('--c', row.color);
  capEl.classList.add('on');
  capEl.onclick = () => spotlight(row);
  setTimeout(() => {
    if (hlRow === row) endHighlight();
  }, 6200);
}
/** The opening: from above the inner solar system, down into Earth's radiation belts. */
function startIntro(welcomeAfter) {
  intro = { welcome: welcomeAfter };
  flyTo('sun', { dist: 3.2, az: 238, el: 38, instant: true });
  setTimeout(() => {
    if (!intro) return;
    flyTo('earth', {
      dist: 30 * R_E_AU,
      az: 215,
      el: 22,
      dur: 8,
      onDone: () => endIntro(false),
    });
  }, 2200);
}
function endIntro(interrupted) {
  if (!intro) return;
  const w = intro.welcome;
  intro = null;
  if (interrupted && flight) {
    flight = null;
    controls.enabled = true;
  }
  if (w) welcome();
}
const scale = installScale(app);
function frame(now) {
  labelRects.length = 0;
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
  last = now;
  tick++;
  // The frame context: what this frame computed, for the modules' update(F) steps (loop order: architecture 3.3).
  const F = { now, dt, tick };
  time.update(F);
  if (Math.abs(st.ms - lastOrbitRebuild) > 30 * 86400e3) {
    buildOrbits();
    lastOrbitRebuild = st.ms;
  }
  resize();

  if (st.focus === 'free' && controls.target.lengthSq() > 0) {
    for (let i = 0; i < 3; i++) st.free[i] += controls.target.getComponent(i);
    camera.position.sub(controls.target);
    controls.target.set(0, 0, 0);
  }
  const pos = { sun: [0, 0, 0], free: st.free };
  for (const p of PLANETS) pos[p.key] = helio(p.key, st.ms);
  pos.moon = moonPos(st.ms);
  for (const p of PROBES) pos[p.key] = probePos(p.key, st.ms) || pos.earth;
  let tgt = pos[st.focus];
  let satOff = null;
  if (st.follow) {
    satOff = satEcl(st.follow, st.ms, R_E_AU * prevSE);
    tgt = [tgt[0] + satOff[0], tgt[1] + satOff[1], tgt[2] + satOff[2]];
  }
  if (flight) {
    flight.t = Math.min(1, flight.t + dt / (flight.dur || 1.8));
    const k = smooth(flight.t);
    // Zooming in, the target arrives early so it is in view while the camera closes in; zooming
    // out, the camera pulls back first and then moves.
    const ko =
      flight.d1 < flight.d0
        ? smooth(Math.min(1, flight.t / 0.6))
        : smooth(Math.max(0, (flight.t - 0.4) / 0.6));
    for (let i = 0; i < 3; i++) origin[i] = flight.o0[i] + (tgt[i] - flight.o0[i]) * ko;
    const d = Math.exp(Math.log(flight.d0) + (Math.log(flight.d1) - Math.log(flight.d0)) * k);
    camera.position.copy(slerpDir(flight.dir0, flight.dir1, k).multiplyScalar(d));
    controls.enabled = false;
    if (flight.t >= 1) {
      const done = flight.onDone;
      flight = null;
      controls.enabled = true;
      if (done) done();
    }
  } else {
    origin[0] = tgt[0];
    origin[1] = tgt[1];
    origin[2] = tgt[2];
  }
  if (satOff) {
    // chase camera: rotate the view with the spacecraft around Earth
    const u = new THREE.Vector3(...satOff).normalize();
    if (prevU && !flight) camera.position.applyQuaternion(q3.setFromUnitVectors(prevU, u));
    prevU = u;
  }
  world.position.set(-origin[0], -origin[1], -origin[2]);
  sunLight.position.set(-origin[0], -origin[1], -origin[2]);
  const camDist = camera.position.length();
  controls.minDistance = st.follow ? 3e-7 : bodyRadiusAU(st.focus) * 1.15;
  const camW = [camera.position.x + origin[0], camera.position.y + origin[1], camera.position.z + origin[2]];
  const dist = (p) => Math.hypot(p[0] - camW[0], p[1] - camW[1], p[2] - camW[2]);
  const mag = (key, R) => (st.magnify ? Math.max(1, (0.006 * dist(pos[key])) / R) : 1);

  const sSun = st.magnify ? Math.max(1, (0.0035 * dist([0, 0, 0])) / R_SUN_AU) : 1;
  sun.scale.setScalar(sSun);
  sunGlow.scale.setScalar(R_SUN_AU * sSun * 9);
  sunMat.uniforms.uT.value = st.flow;
  const dispR = { sun: R_SUN_AU * sSun };
  for (const [key, B] of Object.entries(bodies)) {
    const p = pos[key],
      m = B.magK ? (st.magnify ? Math.max(1, (B.magK * dist(p)) / B.r_AU) : 1) : mag(key, B.r_AU);
    B.group.position.set(p[0], p[1], p[2]);
    B.group.scale.setScalar(B.r_AU * m);
    dispR[key] = B.r_AU * m;
  }
  const eP = pos.earth,
    sunDir = [-eP[0], -eP[1], -eP[2]];
  const sE = st.magnify ? Math.max(1, (0.006 * dist(eP)) / R_E_AU) : 1;
  dispR.earth = R_E_AU * sE;
  earth.update(st.ms, sunDir, eP, origin, sE * R_E_AU, st.playing ? st.rate * 0.6 : 0);
  prevSE = sE;
  const near = sE < 40;
  earth.context.field.visible = st.ctx.has('field') && near;
  earth.context.mp.visible = st.ctx.has('mp') && near;
  earth.context.orbits.visible = st.ctx.has('sats') && near;
  // Planet orbits and the Parker spiral fade out as the camera closes in on a body: seen from inside
  // the ecliptic, at planetary distances, they are long straight lines across the whole view.
  const helioFade = Math.min(1, Math.max(0, (Math.log10(camDist) + 2.3) / 1.0));
  orbitLines.visible = st.ctx.has('orbits') && helioFade > 0.02;
  orbitLines.children.forEach((l) => {
    l.material.opacity = 0.55 * helioFade;
  });
  spiral.visible = st.ctx.has('spiral') && helioFade > 0.02;
  spiral.rotation.z = ((OMEGA_SUN * st.ms) / 1000) % (2 * Math.PI);
  spiral.children.forEach((l) => {
    l.material.opacity = 0.3 * helioFade;
  });
  // The Moon disappears into a magnified Earth when zoomed far out; its orbit shows near Earth only.
  const eDisp = R_E_AU * sE,
    mGeo = Math.hypot(pos.moon[0] - eP[0], pos.moon[1] - eP[1], pos.moon[2] - eP[2]);
  bodies.moon.group.visible = eDisp + dispR.moon < 0.8 * mGeo;
  if (moonOrbitMs === null || Math.abs(st.ms - moonOrbitMs) > 86400e3) buildMoonOrbit();
  moonOrbit.position.set(eP[0], eP[1], eP[2]);
  moonOrbit.visible = st.ctx.has('orbits') && bodies.moon.group.visible && dist(eP) < 0.08;
  // Probes: past and future track split at the current sample, marker, schematic craft when focused
  const showProbes = st.ctx.has('probes');
  probeGroup.visible = showProbes;
  const far = Math.min(1, Math.max(0, (Math.log10(camDist) - 0.3) / 0.7));
  tsRing.visible = hpRing.visible = showProbes && far > 0.02;
  tsRing.material.opacity = 0.22 * far;
  hpRing.material.opacity = 0.3 * far;
  const td = (st.ms - Date.UTC(2000, 0, 1, 12)) / 86400e3;
  for (const o of Object.values(probeObjs)) {
    const q = probePos(o.p.key, st.ms),
      on = showProbes && !!q;
    o.marker.visible = o.past.visible = on;
    o.future.visible = showProbes;
    if (!showProbes) continue;
    let i = o.p.t.findIndex((x) => x > td);
    if (i < 0) i = o.p.t.length;
    o.past.geometry.setDrawRange(0, i);
    o.future.geometry.setDrawRange(Math.max(0, i - 1), o.p.t.length);
    if (q) o.marker.position.set(q[0], q[1], q[2]);
  }
  const fp = isProbe(st.focus) && pos[st.focus] !== pos.earth ? pos[st.focus] : null;
  probeCraft.update(!!fp && showProbes && camDist < 3, {
    pos: fp ? [fp[0] - origin[0], fp[1] - origin[1], fp[2] - origin[2]] : [0, 0, 0],
    toEarth: fp ? [eP[0] - fp[0], eP[1] - fp[1], eP[2] - fp[2]] : [0, 0, 1],
    px: 40,
    pxSize: fp ? (2 * Math.tan((camera.fov * D2R) / 2) * dist(fp)) / canvas.clientHeight : 1,
  });
  stars.visible = st.ctx.has('stars');
  const holeR = (earth.mp ? earth.mp.r0 * 1.15 : 11) * sE * R_E_AU;

  // Earth-system tracers: dimmer overall, and fading as the system shrinks on screen (zoomed out, the
  // magnified belts would otherwise pile up into an opaque white blob over the SEP and flare particles)
  const eRpx =
    (((6.6 * R_E_AU * sE) / Math.max(dist(eP), 1e-12) / Math.tan((camera.fov * D2R) / 2)) *
      canvas.clientHeight) /
    2;
  const earthFade = 0.8 * Math.min(1, Math.max(0.05, Math.pow(eRpx / 250, 1.5)));
  const tau = st.event.on ? (st.ms - st.event.t0) / 1000 : 0;
  const lonSrc = st.event.lonSrc || 0,
    src = new THREE.Vector3(Math.cos(lonSrc), Math.sin(lonSrc), 0);
  if (emph && now >= emph.until) emph = null;
  idleHighlight(now, camDist, sE);
  const eAge = emph ? (now - emph.t0) / 1000 : 0,
    eOut = emph && emph.until < Infinity ? Math.min(1, (emph.until - now) / 900) : 1;
  // Particles are sized in pixels; on a large canvas they grow with it (about as the square root
  // of its height against a 900 px reference), so a 4K screen at scale 1 is not a sprinkle of dust.
  const pixK =
    Math.min(window.devicePixelRatio || 1, 2) *
    Math.min(1.8, Math.max(0.85, Math.sqrt(canvas.clientHeight / 900)));
  for (const L of Object.values(layers)) {
    const u = L.obj.material.uniforms;
    u.uPix.value = pixK;
    u.uOrigin.value.set(origin[0], origin[1], origin[2]);
    u.uFlow.value = st.flow;
    u.uTau.value = tau;
    u.uHole.value.set(eP[0], eP[1], eP[2], holeR);
    // emphasis: a burst on arrival that settles to a steady glow; the others dim
    const feat = emph && emph.ids.has(L.row.id);
    const gT = feat ? (0.6 + 0.4 * Math.exp(-eAge / 1.1)) * eOut * emph.strength : 0,
      dT = emph && !feat ? 1 - (1 - emph.dim) * eOut : 1;
    L.glow = (L.glow || 0) + (gT - (L.glow || 0)) * Math.min(1, dt * 6);
    L.dimK = (L.dimK ?? 1) + (dT - (L.dimK ?? 1)) * Math.min(1, dt * 3);
    if (u.uGlow) {
      u.uGlow.value = L.glow;
      u.uSizeK.value = 0.75 + 0.25 * L.dimK;
      u.uTime.value = reducedMotion ? 0 : now / 1000;
    }
    u.uOpacity.value =
      L.base *
      smooth(Math.min(1, (now - L.born) / 900)) *
      (L.row.section === 'Earth' ? earthFade : 1) *
      L.dimK;
    if (u.uR) u.uR.value = 1.4 * camDist;
    if (u.uJup) u.uJup.value.set(...pos.jupiter);
    if (u.uOn) u.uOn.value = st.event.on ? 1 : 0;
    if (u.uLonSrc) u.uLonSrc.value = lonSrc;
    if (u.uSrc) u.uSrc.value.copy(src);
  }

  // labels, picking targets
  pickables = [];
  const H = canvas.clientHeight,
    tanH = Math.tan((camera.fov * D2R) / 2);
  const addPick = (key, name, rel, R, extra = {}) => {
    const p = project(rel);
    if (!p.ok) return;
    const d = Math.hypot(...rel.map((v, i) => v - camera.position.getComponent(i)));
    pickables.push(Object.assign({ key, name, x: p.x, y: p.y, r: ((R / (d * tanH)) * H) / 2 }, extra));
  };
  placeLabel('sun', 'Sun', [-origin[0], -origin[1], -origin[2]]);
  addPick('sun', 'Sun', [-origin[0], -origin[1], -origin[2]], dispR.sun);
  for (const p of PLANETS) {
    const q = pos[p.key],
      rel = [q[0] - origin[0], q[1] - origin[1], q[2] - origin[2]];
    placeLabel(p.key, p.name, rel);
    addPick(p.key, p.name, rel, dispR[p.key]);
  }
  {
    const q = pos.moon,
      rel = [q[0] - origin[0], q[1] - origin[1], q[2] - origin[2]],
      vis = bodies.moon.group.visible && dist(eP) < 0.08;
    if (vis) {
      placeLabel('moon', 'Moon', rel);
      addPick('moon', 'Moon', rel, dispR.moon);
    } else if (labelEls.moon) labelEls.moon.style.display = 'none';
  }
  for (const o of Object.values(probeObjs)) {
    const q = probePos(o.p.key, st.ms);
    if (!q || !st.ctx.has('probes')) {
      if (labelEls[o.p.key]) labelEls[o.p.key].style.display = 'none';
      continue;
    }
    const rel = [q[0] - origin[0], q[1] - origin[1], q[2] - origin[2]];
    placeLabel(o.p.key, o.p.name, rel, st.focus === o.p.key ? 26 : 8); // clear of the drawn craft
    labelEls[o.p.key].classList.add('probe');
    addPick(o.p.key, o.p.name, rel, 0);
  }
  // Crossing labels after every probe's name, so a name never loses its place to a crossing.
  for (const o of Object.values(probeObjs)) {
    if (!probePos(o.p.key, st.ms) || !st.ctx.has('probes')) {
      o.cross.forEach((_, k) => {
        const el = labelEls[`${o.p.key}-x${k}`];
        if (el) el.style.display = 'none';
      });
      continue;
    }
    o.cross.forEach((c, k) => {
      const key = `${o.p.key}-x${k}`,
        txt = `${c.kind === 'heliopause' ? 'Heliopause' : 'Termination shock'} ${c.date.slice(0, 4)} · ${c.r_AU} AU`;
      const crel = [c.pos[0] - origin[0], c.pos[1] - origin[1], c.pos[2] - origin[2]];
      const show = (st.focus === o.p.key || camDist > 30) && Date.parse(c.date) <= st.ms;
      if (show) {
        placeLabel(key, txt, crel);
        labelEls[key].classList.add('xing');
        labelEls[key].onclick = null;
      } else if (labelEls[key]) labelEls[key].style.display = 'none';
    });
  }
  // spacecraft orbits: styling, dot size (a few px at any zoom), ring projection, labels and the live marker
  const orbOn = earth.context.orbits.visible;
  earth.styleOrbits(st.orbit, ringHover || chipHover);
  earth.root.updateMatrixWorld(true);
  const eScr = pickables.find((c) => c.key === 'earth');
  const earthScr = eScr
    ? { x: eScr.x, y: eScr.y, r: eScr.r, d: earth.root.getWorldPosition(sat3).distanceTo(camera.position) }
    : null;
  for (const s of earth.sats) {
    s.m.getWorldPosition(sat3);
    const d = sat3.distanceTo(camera.position);
    s.m.scale.setScalar(s.k * Math.min(1, (d * 0.0028) / (0.03 * R_E_AU * sE)));
  }
  if (orbOn) projectRings(earthScr);
  else for (const k in ringProj) delete ringProj[k];
  // orbit labels, selected first; a label that would overlap one already placed is left out
  const placed = [];
  const order = [...ORBIT_DEFS].sort(
    (a, b) =>
      (b.key === st.orbit) - (a.key === st.orbit) ||
      (b.key === (ringHover || chipHover)) - (a.key === (ringHover || chipHover)),
  );
  for (const o of order) {
    const el = ringLabel(o.key),
      pts = ringProj[o.key],
      show = orbOn && st.ctx.has('labels') && (!st.follow || o.key === (ringHover || chipHover));
    let bp = null;
    if (show) for (const q of pts) if (q.ok && (!bp || q.x > bp.x)) bp = q;
    if (bp) {
      const w = 12 + 7 * (o.name.length + 4);
      if (
        placed.some((r) => Math.abs(r.y - bp.y) < 16 && bp.x < r.x + r.w && r.x < bp.x + w) ||
        hudCovers(bp.x + 6, bp.y - 9, w, 18) ||
        labelHits(bp.x + 6, bp.y - 9, w)
      )
        bp = null;
      else {
        placed.push({ x: bp.x, y: bp.y, w });
        labelRects.push({ x: bp.x + 6, y: bp.y - 9, w });
      }
    }
    el.style.display = bp ? 'block' : 'none';
    el.classList.toggle('hov', o.key === (ringHover || chipHover));
    el.classList.toggle('sel', o.key === st.orbit);
    if (bp) el.style.transform = `translate(${bp.x + 6}px, ${bp.y - 9}px)`;
  }
  const mk = $('scmark'),
    selSat = earth.sats.find((s) => s.o.key === st.orbit);
  let mkOn = false,
    issOn = false;
  if (orbOn && selSat) {
    selSat.m.getWorldPosition(sat3);
    const d = sat3.distanceTo(camera.position),
      pr = project([sat3.x, sat3.y, sat3.z]);
    // the station model, when following the ISS orbit or close to it
    // Drawn at up to 170 px, but never wider than 40 % of Earth's on-screen radius, so it does not
    // dwarf the planet when zoomed out; below 28 px the orbit marker takes over.
    const issPx = Math.min(170, earthScr ? 0.4 * earthScr.r : 170);
    issOn = st.orbit === ISS_KEY && (st.follow === ISS_KEY || d < 0.6 * R_E_AU * sE) && issPx >= 28;
    if (issOn) {
      const p0 = satEcl(ISS_KEY, st.ms, 1),
        p1 = satEcl(ISS_KEY, st.ms + 1000, 1);
      station.update(true, {
        pos: sat3,
        radial: tmpV.set(...p0),
        velocity: new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]),
        sun: new THREE.Vector3(-eP[0], -eP[1], -eP[2]),
        pxSize: (2 * d * Math.tan((camera.fov * D2R) / 2)) / canvas.clientHeight,
        targetPx: issPx,
      });
    }
    const hid = earthScr && Math.hypot(pr.x - earthScr.x, pr.y - earthScr.y) < earthScr.r && d > earthScr.d;
    if (pr.ok && !hid) {
      mkOn = true;
      mk.style.transform = `translate(${pr.x}px, ${pr.y}px)`;
      mk.firstChild.textContent = station.shown
        ? 'ISS · not to scale'
        : st.follow
          ? ORBIT_BY_KEY[st.orbit].name
          : '';
    }
  }
  if (!issOn) station.update(false, {});
  for (const s of earth.sats) s.m.visible = !(station.shown && s.o.key === ISS_KEY);
  mk.classList.toggle('model', station.shown);
  mk.style.display = mkOn ? 'block' : 'none';
  Object.assign(F, {
    pos,
    tgt,
    satOff,
    camDist,
    camW,
    dist,
    sE,
    sSun,
    dispR,
    eP,
    holeR,
    earthFade,
    tau,
    lonSrc,
    pixK,
    earthScr,
    orbOn,
    pickables,
  });
  placePin();
  if (!pointer || (down && down.drag)) ringHover = null;
  if (pointer && !(down && down.drag) && !flight) {
    let best = null,
      bd = 1e9;
    for (const c of pickables) {
      const d = Math.hypot(c.x - pointer.x, c.y - pointer.y),
        lim = Math.max(c.r + 6, 16);
      if (d < lim && d - c.r < bd) {
        bd = d - c.r;
        best = c;
      }
    }
    // orbit rings beat the focused Earth itself (its globe is not a useful click target while in focus)
    const ring =
      orbOn && (!best || (best.key === 'earth' && st.focus === 'earth'))
        ? pickRing(pointer.x, pointer.y)
        : null;
    ringHover = ring;
    if (ring) best = { ring: true, key: ring };
    hovered = best;
    canvas.classList.toggle('pick', !!best);
    const here = !best && st.focus === 'earth' && sE < 1.5 && camDist < 120 * R_E_AU ? spaceReadout() : null;
    if (best) showTipAt(best.ring ? ringText(best.key) : hoverText(best, pos), pointer.x, pointer.y);
    else if (here && pointer.still > 6) showTipAt(here, pointer.x, pointer.y);
    else if (tick % 2 === 0) hideTip();
    pointer.still = (pointer.still || 0) + 1;
  }

  // HUD
  scale.update(F);
  hud.update(F);
  if (params.get('debug') && tick % 30 === 0)
    document.body.dataset.rings = JSON.stringify(
      Object.fromEntries(
        Object.entries(ringProj).map(([k, v]) => [
          k,
          v.filter((q, i) => i % 15 === 0 && q.ok).map((q) => [Math.round(q.x), Math.round(q.y)]),
        ]),
      ),
    );
  probe.tick();
  controls.update();
  draw();
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === 'Escape') {
    if ($('help').classList.contains('open')) $('help').classList.remove('open');
    else if ($('wxpop').classList.contains('open')) {
      $('wxpop').classList.remove('open');
      $('wx').setAttribute('aria-expanded', false);
    } else if (tour) endTour();
    else if (card.classList.contains('open')) closeCard();
    else if (st.pin) clearPin();
    else if (dose.isOpen) dose.close();
    else if (st.follow) stopFollow();
    else if (st.focus !== 'free') freeView();
    $('datepop').classList.remove('open');
    return;
  }
  if (tour && e.key === 'ArrowRight') {
    tourStep(tour.i + 1);
    return;
  }
  if (tour && e.key === 'ArrowLeft') {
    tourStep(tour.i - 1);
    return;
  }
  if (e.code === 'Space') {
    st.playing = !st.playing;
    if (!st.playing) setLive(false);
    syncBar();
    e.preventDefault();
  } else if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('hide-panels');
  else if (e.key === 't' || e.key === 'T') tourStep(0);
  else if (e.key === 'd' || e.key === 'D') {
    closeCard();
    dose.toggle();
  } else if (e.key === 'f' || e.key === 'F') {
    if (st.follow) stopFollow();
    else follow(st.orbit);
  } else if (e.key === '?') $('help').classList.toggle('open');
  else if (e.key === ',') stepRate(-1);
  else if (e.key === '.') stepRate(1);
  else if (/^[0-9]$/.test(e.key)) flyTo(NAV[+e.key].key);
});

if (params.get('debug'))
  window.addEventListener('error', (e) => {
    document.body.dataset.err = (e.message || '') + ' @' + (e.lineno || '') + ':' + (e.colno || '');
  });

// ------------------------------------------------------------------ small screens
// Below 760 px the two side panels become bottom sheets, opened from a tab bar and shown one at
// a time. A card or the dose panel closes them, so the 3D view is never fully covered.
const smallScreen = window.matchMedia('(max-width: 760px)');
function setSheet(name) {
  document.body.dataset.sheet = name;
  $('m-layers').setAttribute('aria-pressed', String(name === 'left'));
  $('m-probe').setAttribute('aria-pressed', String(name === 'probe'));
  $('m-dose').setAttribute('aria-pressed', String(dose.isOpen));
}
$('m-layers').onclick = () => setSheet(document.body.dataset.sheet === 'left' ? '' : 'left');
$('m-probe').onclick = () => setSheet(document.body.dataset.sheet === 'probe' ? '' : 'probe');
$('m-dose').onclick = () => {
  closeCard();
  dose.toggle();
  setSheet('');
};
for (const id of ['card', 'dose'])
  new MutationObserver(() => {
    document.body.classList.toggle(id + '-open', $(id).classList.contains('open'));
    if (smallScreen.matches && $(id).classList.contains('open')) setSheet('');
    else setSheet(document.body.dataset.sheet || '');
  }).observe($(id), { attributes: true, attributeFilter: ['class'] });
smallScreen.addEventListener('change', () => setSheet(''));
setSheet('');

// ------------------------------------------------------------------ probe menu
function probeMenu(open) {
  const m = $('probemenu');
  m.classList.toggle('open', open);
  document.querySelector('#nav .probes')?.setAttribute('aria-expanded', open);
  if (!open) return;
  const e = helio('earth', st.ms);
  m.innerHTML = PROBES.map((p) => {
    const q = probePos(p.key, st.ms);
    const d = q ? Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) : null;
    return `<button data-k="${p.key}"${q ? '' : ' disabled'} aria-current="${st.focus === p.key}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}<span class="m">${q ? `${Math.hypot(...q).toFixed(1)} AU · ${((d / AU_PER_LIGHT_DAY) * 24).toFixed(1)} light-h` : 'not launched'}</span></button>`;
  }).join('');
}
$('probemenu').onclick = (e) => {
  const b = e.target.closest('button[data-k]');
  if (!b) return;
  probeMenu(false);
  flyTo(b.dataset.k);
};

// ------------------------------------------------------------------ live conditions
const { goLive, setLive } = installLive(app);

// ------------------------------------------------------------------ boot
buildUI();
const focus0 = st.focus; // the preset flies to its own focus; an address that names one wins
applyPreset(params.get('preset') || 'Everything', false);
st.focus = focus0;
// ?focus= names a body, a probe, or an orbit (by key or name: iss, geo, molniya); anything else is Earth.
const focusOrbit = (() => {
  const q = (params.get('focus') || '').toLowerCase().replace(/[\s_-]/g, '');
  return ORBIT_DEFS.find(
    (o) => o.key.toLowerCase() === q || o.name.toLowerCase().replace(/[\s_-]/g, '') === q,
  );
})();
if (focusOrbit || !(st.focus === 'earth' || st.focus === 'sun' || bodies[st.focus] || isProbe(st.focus)))
  st.focus = 'earth';
if (focusOrbit) follow(focusOrbit.key, { instant: true });
else if (params.get('focus') || params.get('dist') || params.get('az')) {
  const d = params.get('dist') ? +params.get('dist') : undefined;
  flyTo(st.focus, {
    dist: d,
    az: params.get('az') ? +params.get('az') : isProbe(st.focus) ? undefined : 215,
    el: params.get('el') ? +params.get('el') : 22,
    instant: true,
  });
} else if (!params.get('preset')) {
  if (st.scripted || reducedMotion) flyTo(st.focus, { dist: 30 * R_E_AU, az: 215, el: 22, instant: true });
  else startIntro(!remember.get('welcomed'));
}
if (params.get('event')) {
  st.event.key = params.get('event');
  startEvent();
  if (params.get('tau')) st.event.t0 = st.ms - +params.get('tau') * 1000;
}
if (params.get('flow')) st.flow = +params.get('flow');
if (params.get('rate')) setRate(+params.get('rate'));
if (params.get('pause')) {
  st.playing = false;
  syncBar();
}
if (st.scripted && !params.get('hint')) $('hint').classList.add('gone');
else hintTimer = setTimeout(dismissHint, 14000);
if (params.get('tour')) tourStep(+params.get('tour'));
else if (params.get('welcome') || (!st.scripted && !remember.get('welcomed') && !intro)) welcome();
if (params.get('follow')) follow(params.get('follow'), { instant: true });
if (params.get('group'))
  params
    .get('group')
    .split(',')
    .forEach((g) => openGroup(g));
if (params.get('dose'))
  setTimeout(() => {
    closeCard();
    dose.open();
  }, 300);
if (params.get('pin'))
  setTimeout(() => {
    const [x, y] = params.get('pin').split(',').map(Number);
    dropPin(x, y);
  }, 400);
if (params.get('spot'))
  spotlight(
    ROWS.find((r) => r.id === params.get('spot')),
    { auto: false },
  );
if (params.get('help')) $('help').classList.add('open');
if (params.get('hover')) {
  const [x, y] = params.get('hover').split(',').map(Number);
  pointer = { x, y, still: 100 };
}
requestAnimationFrame(frame);
// Handles for scripted screenshots and debugging; present only when the address asks for them.
if (params.get('debug')) window.radiationSpace = { state: st, flyTo, ringProjection: ringProj };
// A state snapshot for regression tooling, offered only to a harness that asked for it (testhook.js).
offerHook(st, () => ({
  tour: tour && tour.i,
  card: card.classList.contains('open') ? card.querySelector('.ct')?.textContent || '' : null,
  intro: !!intro,
  flight: !!flight,
}));
