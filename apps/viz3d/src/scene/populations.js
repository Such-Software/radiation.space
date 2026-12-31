/**
 * The particle populations: one tracer cloud per row and band of the layer matrix (layers.js),
 * built, dropped and rebuilt as the controls and the conditions change, and their per-frame
 * uniforms: origin, clock, Earth's hole, fade-in, the Earth system's fade, and emphasis (frame
 * step 13, with the idle highlights' turn).
 */
import * as THREE from 'three';
import { ROWS } from '../layers.js';
import { R_E_AU } from '../astro.js';
import { TRACER_SCALE } from './tier.js';
import {
  isotropicCloud,
  radialWeights,
  bandIntensity,
  solarWind,
  jovianElectrons,
  sepEvent,
  flarePhotons,
  solarNeutrons,
} from '../helio.js';
import { installWeatherField } from './weather-field.js';
import { GLOW } from './renderer.js';
import { PHONE } from '../now/media.js';

const D2R = Math.PI / 180;
export const smooth = (k) => k * k * (3 - 2 * k);

/**
 * Install the populations on the app: publishes layers, bandKey, setLayer, clearLayers, setLayers,
 * mergeSpec, rebuild and rowOn; update(F) is frame step 13.
 */
export function installPopulations(app) {
  const { st } = app;
  const { camera, canvas } = app.three;
  const weather = installWeatherField(app);
  const phone = matchMedia(PHONE);
  // The tracer shader subtracts the floating origin itself, before the numbers lose precision. The
  // world group is already shifted by it, so these clouds hang on the scene, not on the world.
  const heliosphere = app.three.scene;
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
    // tracer counts by the device tier (scene/tier.js): the builders' own counts, or half of them
    const k = TRACER_SCALE[app.tier] || 1;
    const n = (count) => Math.round(count * k);
    switch (row.kind) {
      case 'iso': {
        obj = isotropicCloud({ count: n(40000), color, seed, size: 1.7 + 0.35 * b });
        const fn = (r) => bandIntensity(row.Z, band.lo, band.hi, st.phi, r, row.src);
        const rw = radialWeights(fn);
        obj.material.uniforms.uW.value = rw.w;
        info.flux1AU = 4 * Math.PI * fn(1.0);
        heliosphere.add(obj);
        break;
      }
      case 'sw':
        obj = solarWind({ count: n(60000), color, seed });
        heliosphere.add(obj);
        info.note = '400 km/s, thins with distance';
        break;
      case 'jov':
        obj = jovianElectrons({ count: n(24000), color, seed, speed: 0.6 + 0.6 * b });
        info.flux1AU = 4 * Math.PI * bandIntensity(0, band.lo, band.hi, st.phi, 1.0, 'jov');
        heliosphere.add(obj);
        break;
      case 'sep':
        obj = sepEvent({ count: n(26000), color, seed, beta: band.beta });
        heliosphere.add(obj);
        break;
      case 'flare':
        obj = flarePhotons({ count: n(20000), color, seed, duration: band.dur, size: 1.6 + 0.4 * b });
        heliosphere.add(obj);
        break;
      case 'sn':
        obj = solarNeutrons({ count: n(20000), color, seed });
        heliosphere.add(obj);
        break;
      case 'trapped':
        obj = app.earth.trappedLayer(row.sp, [band.lo, band.hi], st.solar, { count: n(26000), color, seed });
        info.jmax = obj.userData.jmax;
        break;
      case 'albedo':
        obj = app.earth.albedoLayer(st.phi, { count: n(18000), color, seed });
        break;
      case 'cutoff':
        obj = app.earth.cutoffLayer(band.R, { count: n(26000), color, seed });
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
    app.store.touch('on');
  }
  function clearLayers() {
    for (const key of [...st.on]) {
      dropLayer(key);
      st.on.delete(key);
    }
    app.store.touch('on');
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
  /** Frame step 13: the populations' uniforms, the idle highlight's turn, and emphasis easing. */
  function update(F) {
    const { now, dt, pos, camDist, dist, sE, eP, holeR } = F;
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
    if (app.emph && now >= app.emph.until) app.emph = null;
    const field = weather(F);
    // A transient hover wins until the pointer leaves. Then resume the open
    // population card or the selected solar wind chart.
    const card = app.spotId && ROWS.find((row) => row.id === app.spotId);
    let held = field === 'wind' ? 'sw' : null;
    if (card && !app.tour && !app.storm.active && rowOn(card)) held = card.id;
    if (!field) app.idleHighlight(now, camDist, sE);
    const eAge = app.emph ? (now - app.emph.t0) / 1000 : 0,
      eOut = app.emph && app.emph.until < Infinity ? Math.min(1, (app.emph.until - now) / 900) : 1;
    // Particles are sized in pixels and grow with the canvas, in proportion to its height against a
    // 740 px reference, so the belts look as full on a large monitor as in a small window.
    // A phone packs them closer already, so there they grow about as the square root.
    const pixK =
      Math.min(window.devicePixelRatio || 1, 2) *
      (phone.matches
        ? Math.min(1.8, Math.max(0.85, 1.18 * Math.sqrt(canvas.clientHeight / 900)))
        : Math.min(2.4, Math.max(0.85, canvas.clientHeight / 740)));
    // Solar-event particles pour out of one spot, so they keep the square root everywhere.
    const eventK =
      Math.min(window.devicePixelRatio || 1, 2) *
      Math.min(1.8, Math.max(0.85, Math.sqrt(canvas.clientHeight / 900)));
    // The proton bands overlap in the inner belt: shown together, each is drawn fainter.
    const protonK = Math.pow(Math.max(1, [0, 1, 2].filter((b) => st.on.has(`tp|${b}`)).length), -0.35);
    for (const L of Object.values(layers)) {
      const u = L.obj.material.uniforms;
      u.uPix.value = L.row.event ? eventK : pixK;
      u.uOrigin.value.set(app.origin[0], app.origin[1], app.origin[2]);
      u.uFlow.value = st.flow;
      u.uTau.value = tau;
      u.uHole.value.set(eP[0], eP[1], eP[2], holeR);
      // emphasis: a burst on arrival that settles to a steady glow; the others dim
      const feat = app.emph ? app.emph.ids.has(L.row.id) : L.row.id === held;
      const gT = feat ? (0.6 + 0.4 * Math.exp(-eAge / 1.1)) * eOut * (app.emph?.strength ?? 0.6) : 0,
        dT = app.emph && !feat ? 1 - (1 - app.emph.dim) * eOut : held && !feat && !app.emph ? 0.2 : 1;
      L.glow = (L.glow || 0) + (gT - (L.glow || 0)) * Math.min(1, dt * 6);
      L.dimK = (L.dimK ?? 1) + (dT - (L.dimK ?? 1)) * Math.min(1, dt * 3);
      if (u.uGlow) {
        u.uGlow.value = L.glow;
        u.uSizeK.value = 0.75 + 0.25 * L.dimK;
        u.uTime.value = app.reducedMotion ? 0 : now / 1000;
      }
      u.uOpacity.value =
        L.base *
        (app.storm.active && !L.row.event ? 0.05 : 1) *
        smooth(Math.min(1, (now - L.born) / 900)) *
        (L.row.section === 'Earth' ? earthFade : 1) *
        (L.row.id === 'tp' ? protonK : 1) *
        L.dimK;
      if (u.uR) u.uR.value = 1.4 * camDist;
      if (u.uJup) u.uJup.value.set(...pos.jupiter);
      if (u.uOn) u.uOn.value = st.event.on ? 1 : 0;
      if (u.uLonSrc) u.uLonSrc.value = lonSrc;
      if (u.uSrc) u.uSrc.value.copy(src);
    }
    Object.assign(F, { earthFade, tau, lonSrc, pixK });
  }
  const api = { layers, bandKey, setLayer, clearLayers, setLayers, mergeSpec, rebuild, rowOn };
  Object.assign(app, api);
  return { ...api, update };
}
