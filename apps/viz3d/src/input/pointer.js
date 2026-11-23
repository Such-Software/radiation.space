/**
 * The pointer on the 3D view: hover tips and picking (bodies, labels' targets, orbit rings), a
 * click to fly or to choose an orbit, a double-click to approach or follow, a click in empty space
 * to pin a point and show the dose there, and the readout of the field and belts at a point near
 * Earth: on hover with a mouse, on a long press on a touch screen (live-ux 12.8), where it stays a
 * few seconds after the finger lifts and the lift drops no pin. Frame steps 16 (the pin's marker)
 * and 17 (hover picking and tips).
 */
import * as THREE from 'three';
import { R_E_AU } from '../astro.js';
import { showTipAt, hideTip, fmt } from '../ui.js';
import { expose } from '../app.js';
import * as SR from '../../../../model/index.js';

const D2R = Math.PI / 180;
/** A touch held this long without moving is a long press (ms). */
export const LONG_PRESS_MS = 500;
/** How long a long press's readout stays after the finger lifts (ms). */
const READOUT_HOLD_MS = 4000;

/**
 * Install the pointer on the app: publishes dropPin, clearPin, placePin, and the pointer (boot.js
 * sets it for a developer's hover=x,y).
 */
export function installPointer(app) {
  const { st, $ } = app;
  const { camera, canvas } = app.three;
  let pointer = null,
    down = null,
    hovered = null,
    press = null, // the long-press timer while a finger rests
    held = 0; // until when a long press's readout stays (performance.now ms)
  canvas.addEventListener('pointermove', (e) => {
    pointer = { x: e.clientX, y: e.clientY, still: 0 };
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down.drag = true;
  });
  canvas.addEventListener('pointerleave', () => {
    pointer = null;
    hovered = null;
    if (performance.now() > held) hideTip();
    canvas.classList.remove('pick');
  });
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, drag: false, touch: e.pointerType !== 'mouse', long: false };
    if (e.pointerType !== 'mouse') pointer = { x: e.clientX, y: e.clientY, still: 0 };
    held = 0;
    clearTimeout(press);
    if (down.touch && e.isPrimary)
      press = setTimeout(() => {
        // a finger resting in empty space near Earth: the readout a mouse gets on hover
        if (!down || down.drag || hovered || app.flight) return;
        const here = nearEarth() ? spaceReadout() : null;
        if (!here) return;
        down.long = true;
        showTipAt(here, down.x, down.y - 40);
      }, LONG_PRESS_MS);
  });
  // a long press is not a request for the page's menu
  canvas.addEventListener('contextmenu', (e) => {
    if (down && down.touch) e.preventDefault();
  });
  canvas.addEventListener('dblclick', () => {
    // move closer to the focus (or fly to the body under the cursor)
    if (hovered && hovered.ring) {
      app.follow(hovered.key);
      return;
    }
    if (hovered && hovered.key !== st.focus) {
      app.flyTo(hovered.key);
      return;
    }
    const d = camera.position.length();
    app.flyTo(st.focus, { dist: Math.max(d * 0.35, app.bodyRadiusAU(st.focus) * 1.3) });
  });
  canvas.addEventListener('pointerup', (e) => {
    clearTimeout(press);
    if (down && down.long) {
      held = performance.now() + READOUT_HOLD_MS;
      const until = held;
      setTimeout(() => held === until && hideTip(), READOUT_HOLD_MS);
    } else if (down && !down.drag) {
      if (hovered) activate(hovered);
      else dropPin(e.clientX, e.clientY);
    }
    down = null;
  });
  canvas.addEventListener('pointercancel', () => {
    clearTimeout(press);
    down = null;
  });
  function activate(h) {
    if (h.ring) {
      app.selectOrbit(h.key);
      return;
    }
    app.bodyTapped?.();
    app.flyTo(h.key);
  }
  let near = { sE: Infinity, camDist: Infinity }; // the last frame's scale and camera distance
  const nearEarth = () => st.focus === 'earth' && near.sE < 1.5 && near.camDist < 120 * R_E_AU;
  function hoverText(h, pos) {
    if (h.ring) return app.ringText(h.key);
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
      app.earth.root.updateMatrixWorld(true);
      const c = app.earth.root.getWorldPosition(new THREE.Vector3());
      pinPlane.setFromNormalAndCoplanarPoint(camera.position.clone().sub(c).normalize(), c);
      if (!pinRay.ray.intersectPlane(pinPlane, pinHit)) return;
      const g = app.earth.geo.worldToLocal(pinHit.clone()),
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
      pinPlane.set(new THREE.Vector3(0, 0, 1), app.origin[2]); // ecliptic: world z = -origin z
      if (!pinRay.ray.intersectPlane(pinPlane, pinHit)) return;
      const p = [pinHit.x + app.origin[0], pinHit.y + app.origin[1], pinHit.z + app.origin[2]],
        r = Math.hypot(...p);
      if (r < 0.05 || r > 60) return;
      pin = { kind: 'helio', p };
    }
    st.pin = pin;
    app.store.touch('pin');
    app.probe.setPin(pin);
    placePin();
    // the numbers about the point: the Dose tab (live-ux 5.5)
    app.closeCard();
    app.drawer.open('dose');
    hideTip();
  }
  function clearPin() {
    if (!st.pin) return;
    st.pin = null;
    app.store.touch('pin');
    if (st.focus !== 'free') app.probe.setLocation(st.focus);
    if (st.focus === 'earth') app.probe.setOrbit(st.orbit);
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
      app.earth.geo.localToWorld(pinV);
    } else pinV.set(st.pin.p[0] - app.origin[0], st.pin.p[1] - app.origin[1], st.pin.p[2] - app.origin[2]);
    const pr = app.project([pinV.x, pinV.y, pinV.z]);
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
    const c = app.earth.root.position,
      n = camera.position.clone().sub(c).normalize();
    plane.setFromNormalAndCoplanarPoint(n, c);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    app.earth.root.updateMatrixWorld(true);
    const m = app.earth.magE.worldToLocal(hit.clone()),
      g = app.earth.geo.worldToLocal(hit.clone());
    const r = m.length(),
      rg = g.length();
    if (rg < 1.0 || r > 14) return null;
    const lam = Math.asin(m.z / r),
      cl = Math.cos(lam),
      L = r / (cl * cl),
      bb0 = Math.sqrt(1 + 3 * Math.sin(lam) ** 2) / cl ** 6;
    const sol = st.solar;
    const jp =
      app.earth.localFlux(`p_${sol}_10_100`, L, bb0) + app.earth.localFlux(`p_${sol}_100_400`, L, bb0);
    const je = app.earth.localFlux(`e_${sol}_0.5_2`, L, bb0) + app.earth.localFlux(`e_${sol}_2_7`, L, bb0);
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
  /** Frame step 16: the pinned point's marker. */
  function pin() {
    placePin();
  }
  /** Frame step 17: what is under the pointer, its tip, and the readout in empty space near Earth. */
  function hover(F) {
    const { tick, pos, camDist, sE, orbOn, pickables } = F;
    near = { sE, camDist };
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
          ? app.pickRing(pointer.x, pointer.y)
          : null;
      app.ringHover = ring;
      if (ring) best = { ring: true, key: ring };
      hovered = best;
      canvas.classList.toggle('pick', !!best);
      // with a finger the readout waits for a long press (pointerdown above)
      const touching = down ? down.touch : performance.now() < held;
      const here =
        !best && !touching && st.focus === 'earth' && sE < 1.5 && camDist < 120 * R_E_AU
          ? spaceReadout()
          : null;
      if (best && !(down && down.long))
        showTipAt(best.ring ? app.ringText(best.key) : hoverText(best, pos), pointer.x, pointer.y);
      else if (here && pointer.still > 6) showTipAt(here, pointer.x, pointer.y);
      else if (tick % 2 === 0 && !(down && down.long) && performance.now() > held) hideTip();
      pointer.still = (pointer.still || 0) + 1;
    }
  }
  const api = { dropPin, clearPin, placePin };
  Object.assign(app, api);
  expose(app, {
    pointer: { get: () => pointer, set: (v) => (pointer = v) },
  });
  return { ...api, pin, hover };
}
