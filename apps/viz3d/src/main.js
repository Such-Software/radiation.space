import * as THREE from 'three';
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
import { PROBES, PROBE_BY_KEY, probeState, trackPoints, TS_MODEL_AU, HP_MODEL_AU } from './spacecraft.js';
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
import { Station } from './station.js';
import * as SR from '../../../model/index.js';
import { offerHook } from './testhook.js';
import { moonPos, probePos } from './scene/probes3d.js';
import { createStore } from './state/store.js';
import { createApp, expose } from './app.js';
import { RATES, installTime } from './time.js';
import { installControls } from './hud/controls.js';
import { installScale } from './hud/scale.js';
import { installPanels } from './hud/panels.js';
import { installSheets } from './hud/sheets.js';
import { decode, encode, toShareState } from './state/url.js';
import { installHistory } from './state/history.js';
import { runBoot, applyShare } from './boot.js';
import { shareUrl } from '../../shared/share.js';
import { installLive } from './live/conditions.js';
import { installRenderer, GLOW } from './scene/renderer.js';
import { installWorld } from './scene/world.js';
import { installEmphasis } from './scene/emphasis.js';
import { installPopulations } from './scene/populations.js';
import { installFlight } from './scene/flight.js';
import { installLabels } from './hud/labels.js';
import { installEarthSats } from './scene/earthsats.js';

const $ = (id) => document.getElementById(id);
const D2R = Math.PI / 180;

// ------------------------------------------------------------------ state
// The address, decoded once (state/url.js): the initial state, the boot actions and the developer
// parameters. Nothing else reads the query.
const link = decode(new URLSearchParams(location.search));
const store = createStore(link.state);
const st = store.state;
// The context the extracted modules share (app.js): the store, the state, and the entry points
// each module publishes.
const app = createApp({ store });
// What the extracted modules call in main.js, until it moves too (app.js).
Object.assign(app, {
  endHighlight,
  spotlight,
  tourStep,
  endTour,
  closeCard,
  clearPin,
  startIntro,
  dismissHint,
  welcome,
  dropPin,
  flash,
  idleHighlight,
});
expose(app, {
  link: () => link,
  canvas: () => canvas,
  seen: () => seen,
  tour: () => tour,
  intro: () => intro,
  hintTimer: { get: () => hintTimer, set: (v) => (hintTimer = v) },
  pointer: { get: () => pointer, set: (v) => (pointer = v) },
  spotId: () => spotId,
});

// ------------------------------------------------------------------ renderer, scene, camera
const { canvas, renderer, scene, camera, controls, sunLight, draw, resize } = installRenderer(app);

// ------------------------------------------------------------------ Sun, planets, orbits, stars, probes
const world3d = installWorld(app);
const { world, bodies, earth, station, ISS_KEY, probeObjs } = world3d;

// ------------------------------------------------------------------ population layers and emphasis
const { emphasize, reducedMotion } = installEmphasis(app);
const populations = installPopulations(app);
const { layers, bandKey, setLayer, clearLayers, setLayers, mergeSpec, rebuild, rowOn } = populations;

// ------------------------------------------------------------------ focus and camera flights
const flight3d = installFlight(app);
const { origin, NAV, isProbe, bodyRadiusAU, flyTo, freeView, follow, stopFollow, camView } = flight3d;

// ------------------------------------------------------------------ labels, spacecraft orbits
const labels = installLabels(app);
const { labelBox, labelEls, project, hudCovers, labelRects, labelHits, placeLabel } = labels;
const earthsats = installEarthSats(app);
const { ringProj, satEcl, followRate, ringText, selectOrbit, pickRing } = earthsats;

// ------------------------------------------------------------------ probe
const panels = installPanels(app);
const { probe, dose } = panels;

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

// ------------------------------------------------------------------ click empty space: pin a point, show the dose there
// Near Earth the point lies on the plane through Earth's center facing the camera and is fixed to the
// rotating Earth (same place over the ground); further out it lies on the ecliptic plane.
const pinRay = new THREE.Raycaster(),
  pinNdc = new THREE.Vector2(),
  pinPlane = new THREE.Plane(),
  pinHit = new THREE.Vector3();
function dropPin(px, py) {
  if (app.flight) return;
  pinNdc.set((px / canvas.clientWidth) * 2 - 1, -(py / canvas.clientHeight) * 2 + 1);
  pinRay.setFromCamera(pinNdc, camera);
  const camDist = camera.position.length();
  let pin = null;
  if (st.focus === 'earth' && camDist < 150 * R_E_AU * app.prevSE) {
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
  app.store.touch('pin');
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
  app.store.touch('pin');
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
let tour = null,
  spotId = null; // the population whose card is open
const seen = new Set(JSON.parse(remember.get('seen') || '[]'));
function closeCard() {
  if (spotId) app.store.touch('spot');
  spotId = null;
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
  spotId = row.id;
  app.store.touch('spot');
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
  spotId = null;
  app.store.touch('tour');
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
  app.store.touch('tour');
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
  spotId = null;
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
const { syncNav, syncBar, syncUI, openGroup } = hud;

// ------------------------------------------------------------------ frame loop
let last = performance.now(),
  tick = 0;
// ------------------------------------------------------------------ highlights and the opening
// Now and then, while nobody is touching anything, one population in view steps forward with its
// name. Any input stops it; the tour, an open card and reduced motion keep it off.
let lastInput = performance.now(),
  nextHighlight = performance.now() + 12000,
  hlRow = null,
  intro = null; // { welcome } while the opening flight runs
const capEl = $('spotcap');
function endHighlight() {
  if (hlRow && app.emph && app.emph.ids.has(hlRow.id) && app.emph.ids.size === 1) emphasize(null);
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
  if (hlRow && !app.emph) endHighlight();
  if (!st.highlights || reducedMotion || tour || app.flight || intro || hlRow || document.hidden) return;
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
  if (interrupted && app.flight) {
    app.flight = null;
    controls.enabled = true;
  }
  if (w) welcome();
}
const scale = installScale(app);
function frame(now) {
  labels.beginFrame();
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
  last = now;
  tick++;
  // The frame context: what this frame computed, for the modules' update(F) steps (loop order: architecture 3.3).
  const F = { now, dt, tick };
  time.update(F);
  world3d.rebuildOrbits(F);
  resize();

  flight3d.pan(F);
  world3d.positions(F);
  const { pos } = F;
  flight3d.track(F);
  flight3d.chase(F);
  const { tgt, satOff } = F;
  world3d.place(F);
  const { camDist, camW, dist, sSun, dispR, eP, sE } = F;
  world3d.earthStep(F);
  world3d.context(F);
  world3d.probes(F);
  world3d.sky(F);
  const { holeR } = F;

  populations.update(F);
  const { earthFade, tau, lonSrc, pixK } = F;

  labels.update(F);
  pickables = F.pickables;
  earthsats.update(F);
  const { orbOn, earthScr } = F;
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
  if (!pointer || (down && down.drag)) app.ringHover = null;
  if (pointer && !(down && down.drag) && !app.flight) {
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
    app.ringHover = ring;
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
  if (link.dev.debug && tick % 30 === 0)
    document.body.dataset.rings = JSON.stringify(
      Object.fromEntries(
        Object.entries(ringProj).map(([k, v]) => [
          k,
          v.filter((q, i) => i % 15 === 0 && q.ok).map((q) => [Math.round(q.x), Math.round(q.y)]),
        ]),
      ),
    );
  panels.update(F);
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
    app.store.touch('playing');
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

if (link.dev.debug)
  window.addEventListener('error', (e) => {
    document.body.dataset.err = (e.message || '') + ' @' + (e.lineno || '') + ':' + (e.colno || '');
  });

// ------------------------------------------------------------------ small screens and the probe menu
installSheets(app);

// ------------------------------------------------------------------ live conditions
const { goLive, setLive } = installLive(app);

// ------------------------------------------------------------------ boot
const smallScreen = matchMedia('(max-width: 760px)');
/** The panel a link reopens: the shortcuts, the dose panel, or a sheet on a small screen. */
function openPanel() {
  if ($('help').classList.contains('open')) return 'help';
  if (dose.isOpen) return 'dose';
  const sheet = smallScreen.matches ? document.body.dataset.sheet : '';
  return sheet === 'left' ? 'layers' : sheet === 'probe' ? 'spectra' : null;
}
/** The share state of the view now (state/url.js): the state, the settled camera, the panel, the tour and card. */
const shareState = () =>
  toShareState(st, { cam: camView(), panel: openPanel(), tour: tour ? tour.i : null, spot: spotId });
Object.assign(app, { shareState, applyShare: (share, opts) => applyShare(app, share, opts) });
// The address bar follows the view from here on (state/history.js); a legacy address is rewritten
// once as the v2 link of what it opened, after its boot actions settle.
const hist = installHistory(app);
const ready = runBoot(app, link).then(() => {
  hist.rewrite();
  hist.start();
});
requestAnimationFrame(frame);
// The public surface, for a native shell and for tools: open an address, the link to this view,
// the share state. Debug handles are added only when the address asks for them.
/* global __VERSION__, __REVISION__ */
window.radiationSpace = {
  version: typeof __VERSION__ === 'string' ? __VERSION__ : 'dev',
  revision: typeof __REVISION__ === 'string' ? __REVISION__ : 'dev',
  ready,
  navigate: hist.navigate,
  shareUrl: () => shareUrl(encode(shareState())),
  snapshot: () => JSON.parse(JSON.stringify(shareState())),
  ...(link.dev.debug ? { state: st, flyTo, ringProjection: ringProj } : {}),
};
// A state snapshot for regression tooling, offered only to a harness that asked for it (testhook.js).
offerHook(st, () => ({
  tour: tour && tour.i,
  card: card.classList.contains('open') ? card.querySelector('.ct')?.textContent || '' : null,
  intro: !!intro,
  flight: !!app.flight,
}));
