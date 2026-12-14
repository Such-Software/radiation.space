/**
 * Spacecraft orbits around Earth: the rings are the targets (they hold still), the moving dots only
 * markers. A click on a ring puts the probe on that orbit, a double-click follows it. Projection and
 * picking of the rings, their labels, the selected orbit's marker and the ISS model (frame step 15).
 */
import * as THREE from 'three';
import { ORBIT_CLASSES, ORBIT_DEFS, ORBIT_BY_KEY, kep, meanAnom, period } from '../orbits.js';
import { OBLIQ, R_E_AU } from '../astro.js';
import { RATES } from '../time.js';
import { fmt, esc } from '../ui.js';
import { expose } from '../app.js';

const D2R = Math.PI / 180;

/**
 * Install the orbits on the app: publishes ringProj, satEcl, followRate, ringText, selectOrbit,
 * pickRing, and the hovered ring and chip and Earth's magnification (ringHover, chipHover, prevSE).
 */
export function installEarthSats(app) {
  const { st, $ } = app;
  const { camera, canvas } = app.three;
  // Rings are the targets (they hold still); the moving dots are only markers. Click a ring to put the
  // probe on it, double-click (or "Follow") to ride along.
  let chipHover = null,
    ringHover = null,
    prevSE = 1;
  const ringProj = {}; // per ring: projected pick points {x, y, d, ok}
  const sat3 = new THREE.Vector3();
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
      nz = app.probe.norm(o, st.solar),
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
    app.store.touch('orbit');
    if (st.pin) {
      st.pin = null;
      app.probe.setLocation('earth');
    }
    app.probe.setOrbit(key);
    if (st.focus !== 'earth' && !st.follow) app.flyTo('earth');
    if (st.follow && st.follow !== key) app.follow(key);
    if (!quiet) {
      app.drawer.open();
      app.flash($('drawer'));
    }
  }
  function ringLabel(key) {
    const id = 'orb:' + key;
    if (!app.labelEls[id]) {
      const d = document.createElement('div');
      d.className = 'lbl olbl';
      d.style.setProperty('--oc', ORBIT_CLASSES[ORBIT_BY_KEY[key].cls].css);
      d.innerHTML = `${esc(ORBIT_BY_KEY[key].name)}<span class="cls">${ORBIT_BY_KEY[key].cls}</span>`;
      d.onclick = () => selectOrbit(key);
      d.ondblclick = () => app.follow(key);
      d.onpointerenter = () => {
        chipHover = key;
        d.dataset.tip = ringText(key);
      };
      d.onpointerleave = () => {
        chipHover = null;
      };
      app.labelBox.appendChild(d);
      app.labelEls[id] = d;
    }
    return app.labelEls[id];
  }
  // Project every ring's pick points once per frame (used for hover, labels and Earth occlusion)
  function projectRings(earthScr) {
    const W = canvas.clientWidth,
      H = canvas.clientHeight,
      camP = camera.position;
    for (const s of app.earth.sats) {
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
  /** Frame step 15: ring styling and projection, ring labels, the ISS model and the orbit marker. */
  function update(F) {
    const { camDist, sE, eP, pickables } = F;
    // spacecraft orbits: styling, dot size (a few px at any zoom), ring projection, labels and the live marker
    const orbOn = app.earth.context.orbits.visible;
    app.earth.styleOrbits(st.orbit, ringHover || chipHover);
    app.earth.root.updateMatrixWorld(true);
    const eScr = pickables.find((c) => c.key === 'earth');
    const earthScr = eScr
      ? {
          x: eScr.x,
          y: eScr.y,
          r: eScr.r,
          d: app.earth.root.getWorldPosition(sat3).distanceTo(camera.position),
        }
      : null;
    for (const s of app.earth.sats) {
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
          app.hudCovers(bp.x + 6, bp.y - 9, w, 18) ||
          app.labelHits(bp.x + 6, bp.y - 9, w)
        )
          bp = null;
        else {
          placed.push({ x: bp.x, y: bp.y, w });
          app.labelRects.push({ x: bp.x + 6, y: bp.y - 9, w });
        }
      }
      el.style.display = bp ? 'block' : 'none';
      el.classList.toggle('hov', o.key === (ringHover || chipHover));
      el.classList.toggle('sel', o.key === st.orbit);
      if (bp) el.style.transform = `translate(${bp.x + 6}px, ${bp.y - 9}px)`;
    }
    const mk = $('scmark'),
      selSat = app.earth.sats.find((s) => s.o.key === st.orbit);
    let mkOn = false,
      issOn = false;
    if (orbOn && selSat) {
      selSat.m.getWorldPosition(sat3);
      const d = sat3.distanceTo(camera.position),
        pr = app.project([sat3.x, sat3.y, sat3.z]);
      // the station model, when following the ISS orbit or close to it
      // Keep the orbit overview small. Inside the ISS chase distance let the
      // viewer zoom in to inspect the modules and arrays, even in portrait.
      const short = Math.min(canvas.clientWidth, canvas.clientHeight);
      const overview = Math.min(170, earthScr ? 0.12 * earthScr.r : 170);
      const chase = (0.3 * R_E_AU * sE) / d;
      const issPx =
        st.follow === app.ISS_KEY
          ? Math.max(Math.min(overview, short * 0.36), Math.min(0.66 * short, short * 0.27 * chase))
          : overview;
      issOn = st.orbit === app.ISS_KEY && (st.follow === app.ISS_KEY || d < 0.6 * R_E_AU * sE) && issPx >= 28;
      const hid = earthScr && Math.hypot(pr.x - earthScr.x, pr.y - earthScr.y) < earthScr.r && d > earthScr.d;
      if (issOn) {
        const p0 = satEcl(app.ISS_KEY, st.ms, 1),
          p1 = satEcl(app.ISS_KEY, st.ms + 1000, 1);
        app.station.update(true, {
          pos: sat3,
          radial: app.tmpV.set(...p0),
          velocity: new THREE.Vector3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]),
          sun: new THREE.Vector3(-eP[0], -eP[1], -eP[2]),
          pxSize: (2 * d * Math.tan((camera.fov * D2R) / 2)) / canvas.clientHeight,
          targetPx: issPx,
          foreground: st.follow === app.ISS_KEY && !app.flight && !hid && chase > 0.6,
        });
      }
      if (pr.ok && !hid) {
        mkOn = true;
        const clearance = app.station.shown ? issPx * 0.54 : 0;
        mk.style.transform = `translate(${pr.x}px, ${pr.y + clearance}px)`;
        mk.firstChild.textContent = app.station.shown
          ? 'ISS · not to scale'
          : st.follow
            ? ORBIT_BY_KEY[st.orbit].name
            : '';
      }
    }
    if (!issOn) app.station.update(false, {});
    for (const s of app.earth.sats) s.m.visible = !(app.station.shown && s.o.key === app.ISS_KEY);
    mk.classList.toggle('model', app.station.shown);
    mk.style.display = mkOn ? 'block' : 'none';
    Object.assign(F, { orbOn, earthScr });
  }
  const api = { ringProj, satEcl, followRate, ringText, selectOrbit, pickRing };
  Object.assign(app, api);
  expose(app, {
    chipHover: { get: () => chipHover, set: (v) => (chipHover = v) },
    ringHover: { get: () => ringHover, set: (v) => (ringHover = v) },
    prevSE: { get: () => prevSE, set: (v) => (prevSE = v) },
  });
  return { ...api, update };
}
