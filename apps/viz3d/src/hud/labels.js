/**
 * Labels in the 3D view: clickable names for the Sun, the planets, the Moon and the probes, and the
 * probes' boundary crossings, placed so that the first label placed in a frame keeps its spot and
 * none lands under the interface. Frame step 1 (a new frame's label rectangles) and step 14 (the
 * labels and the picking targets, F.pickables).
 */
import * as THREE from 'three';
import { PLANETS } from '../astro.js';
import { probePos } from '../scene/probes3d.js';

const D2R = Math.PI / 180;

/**
 * Install the labels on the app: publishes labelBox, labelEls, label, project, hudCovers,
 * labelRects, labelHits, placeLabel and tmpV (a scratch vector the station placement shares).
 */
export function installLabels(app) {
  const { st, $ } = app;
  const { camera, canvas } = app.three;
  const labelBox = $('labels'),
    labelEls = {};
  function label(key, text) {
    if (!labelEls[key]) {
      const d = document.createElement('div');
      d.className = 'lbl';
      d.textContent = text;
      d.onclick = () => app.flyTo(key);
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
    'toolbar',
    'timeline',
    'evchip',
    'nowcard',
    'legrow',
    'left',
    'places',
    'drawer',
    'tabbar',
    'card',
    'coach',
    'probemenu',
    // the popovers (closed ones fail the visibility and opacity check below)
    'speedmenu',
    'evpop',
    'timepanel',
    'legpop',
    'sharepop',
    'moremenu',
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
  const labelHits = (x, y, w) =>
    labelRects.some((r) => Math.abs(r.y - y) < 15 && x < r.x + r.w && r.x < x + w);
  function placeLabel(key, text, rel, dx = 8) {
    const el = label(key, text),
      p = project(rel),
      x = p.x + dx,
      y = p.y - 9;
    const w = el._w || 7.5 * text.length + 8;
    let vis = st.ctx.has('labels') && p.ok && !(st.focus === key && app.bodies[key]);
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
  /** Frame step 1: a new frame places its labels afresh. */
  function beginFrame() {
    labelRects.length = 0;
  }
  /** Frame step 14: the labels of the Sun, the planets, the Moon, the probes and their crossings; the picking targets. */
  function update(F) {
    const { pos, camDist, dist, dispR, eP } = F;
    // labels, picking targets
    const pickables = [];
    const H = canvas.clientHeight,
      tanH = Math.tan((camera.fov * D2R) / 2);
    const addPick = (key, name, rel, R, extra = {}) => {
      const p = project(rel);
      if (!p.ok) return;
      const d = Math.hypot(...rel.map((v, i) => v - camera.position.getComponent(i)));
      pickables.push(Object.assign({ key, name, x: p.x, y: p.y, r: ((R / (d * tanH)) * H) / 2 }, extra));
    };
    placeLabel('sun', 'Sun', [-app.origin[0], -app.origin[1], -app.origin[2]]);
    addPick('sun', 'Sun', [-app.origin[0], -app.origin[1], -app.origin[2]], dispR.sun);
    for (const p of PLANETS) {
      const q = pos[p.key],
        rel = [q[0] - app.origin[0], q[1] - app.origin[1], q[2] - app.origin[2]];
      placeLabel(p.key, p.name, rel);
      addPick(p.key, p.name, rel, dispR[p.key]);
    }
    {
      const q = pos.moon,
        rel = [q[0] - app.origin[0], q[1] - app.origin[1], q[2] - app.origin[2]],
        vis = app.bodies.moon.group.visible && dist(eP) < 0.08;
      if (vis) {
        placeLabel('moon', 'Moon', rel);
        addPick('moon', 'Moon', rel, dispR.moon);
      } else if (labelEls.moon) labelEls.moon.style.display = 'none';
    }
    for (const o of Object.values(app.probeObjs)) {
      const q = probePos(o.p.key, st.ms);
      if (!q || !st.ctx.has('probes')) {
        if (labelEls[o.p.key]) labelEls[o.p.key].style.display = 'none';
        continue;
      }
      const rel = [q[0] - app.origin[0], q[1] - app.origin[1], q[2] - app.origin[2]];
      placeLabel(o.p.key, o.p.name, rel, st.focus === o.p.key ? 26 : 8); // clear of the drawn craft
      labelEls[o.p.key].classList.add('probe');
      addPick(o.p.key, o.p.name, rel, 0);
    }
    // Crossing labels after every probe's name, so a name never loses its place to a crossing.
    for (const o of Object.values(app.probeObjs)) {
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
        const crel = [c.pos[0] - app.origin[0], c.pos[1] - app.origin[1], c.pos[2] - app.origin[2]];
        const show = (st.focus === o.p.key || camDist > 30) && Date.parse(c.date) <= st.ms;
        if (show) {
          placeLabel(key, txt, crel);
          labelEls[key].classList.add('xing');
          labelEls[key].onclick = null;
        } else if (labelEls[key]) labelEls[key].style.display = 'none';
      });
    }
    placeMagnetopause(camDist);
    Object.assign(F, { pickables });
  }

  // The magnetopause's nose, with its standoff distance and, live, that the measured solar wind
  // sets it (live-ux 11): "Magnetopause 9.1 Rₑ · live". Defaults and hand-set inputs get no
  // suffix. Not a place to fly to: the label explains itself instead.
  const mpV = new THREE.Vector3();
  function placeMagnetopause(camDist) {
    const mp = app.earth.mp;
    const group = app.earth.context.mp;
    const show = !!(mp && group && group.visible && st.focus === 'earth' && camDist < 0.02);
    if (!show) {
      if (labelEls.mp) labelEls.mp.style.display = 'none';
      return;
    }
    // 'live' or 'recorded' (live/conditions.js) when a measurement sets it, empty otherwise
    const how = st.userCond ? '' : $('dpv')?.dataset.live || '';
    const text = `Magnetopause ${mp.r0.toFixed(1)} Rₑ${how === 'live' || how === 'recorded' ? ` · ${how}` : ''}`;
    const el = label('mp', text);
    if (el.textContent !== text) {
      el.textContent = text;
      el._w = 0;
    }
    if (!el.classList.contains('mpl')) {
      el.classList.add('mpl');
      el.onclick = null;
      el.dataset.tip =
        '<b>Magnetopause</b><br>Where the solar wind holds Earth’s field back, at its nose toward the Sun (Shue et al. 1997). ' +
        '<span class="m">Live, it follows the solar wind measured at L1, and in a replay the wind recorded then; Adjust inputs in the Now card sets it by hand.</span>';
    }
    app.earth.gse.updateMatrixWorld(true);
    mpV.set(mp.r0, 0, 0);
    app.earth.gse.localToWorld(mpV);
    placeLabel('mp', text, [mpV.x, mpV.y, mpV.z]);
  }
  const api = { labelBox, labelEls, label, project, hudCovers, labelRects, labelHits, placeLabel, tmpV };
  Object.assign(app, api);
  return { ...api, beginFrame, update };
}
